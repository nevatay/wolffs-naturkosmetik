import type { Prisma, PrismaClient } from "../generated/prisma/client";
import { berlinCalendarDate, calendarDate, field, integer, type FormState } from "./inventory";

const day = 86_400_000;
const history = {
  loyaltyExtensions: true,
  orders: {
    where: { status: "CONFIRMED" },
    include: {
      loyaltyExclusion: true,
      deliveries: { select: { deliveredAt: true } },
      positions: { select: { quantity: true, deliveredQuantity: true } },
      invoice: { include: { payments: true } },
    },
  },
} satisfies Prisma.CustomerInclude;

type LoyaltyCustomer = Prisma.CustomerGetPayload<{ include: typeof history }>;

function evaluate(customer: LoyaltyCustomer, now: Date) {
  const events = new Map<number, number>();
  const addEvent = (time: number, change: number) => events.set(time, (events.get(time) ?? 0) + change);
  for (const order of customer.orders) {
    const { confirmedAt, invoice, deliveries, positions, loyaltyExclusion } = order;
    if (!confirmedAt || !invoice || !positions.length ||
      positions.some((line) => line.quantity !== line.deliveredQuantity)) continue;
    const paid = invoice.payments.reduce((sum, payment) => sum + payment.amountCents, BigInt(0));
    if (paid < invoice.totalCents) continue;

    const start = Math.max(confirmedAt.getTime(), invoice.issuedAt.getTime(),
      ...deliveries.map(({ deliveredAt }) => deliveredAt.getTime()),
      ...invoice.payments.map(({ bookedAt, receivedOn }) => (bookedAt ?? receivedOn).getTime()));
    const end = Math.min(confirmedAt.getTime() + 365 * day, loyaltyExclusion?.recordedAt.getTime() ?? Infinity);
    if (start >= end || start > now.getTime()) continue;
    addEvent(start, 1);
    if (end <= now.getTime()) addEvent(end, -1);
  }

  let count = 0;
  let graceEnd = null;
  for (const [time, change] of [...events].sort(([left], [right]) => left - right)) {
    const preceding = count;
    count += change;
    if (count >= 6) graceEnd = null;
    else if (preceding >= 6) graceEnd = new Date(time + 30 * day);
  }

  const today = berlinCalendarDate(now);
  const extension = customer.loyaltyExtensions
    .filter(({ recordedAt, through }) => recordedAt <= now && through >= today)
    .sort((left, right) => right.through.getTime() - left.through.getTime() || right.id - left.id)[0];
  const inGrace = graceEnd !== null && graceEnd > now;
  const active = customer.type === "PRIVATE" && (count >= 6 || inGrace || Boolean(extension));
  return { count, active, inGrace, graceEnd, extension };
}

export async function loyaltyOverview(db: Pick<PrismaClient, "customer">, now = new Date()) {
  const customers = await db.customer.findMany({
    where: { type: "PRIVATE" }, include: history, orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  return customers.map((customer) => ({ customer, ...evaluate(customer, now) }));
}

export async function hasLoyalty(db: Pick<PrismaClient, "customer">, customerId: number, now: Date) {
  const customer = await db.customer.findUnique({ where: { id: customerId, type: "PRIVATE" }, include: history });
  return customer ? evaluate(customer, now).active : false;
}

export async function extendLoyalty(db: PrismaClient, data: FormData, now = new Date()): Promise<FormState> {
  const id = integer(field(data, "customerId"));
  const reason = field(data, "reason");
  const through = calendarDate(field(data, "through"));
  const errors: Record<string, string> = {};
  if (!id) errors.form = "Bitte wähle eine Privatkundin.";
  if (!reason || reason.length > 500) errors.reason = "Bitte gib eine Begründung mit höchstens 500 Zeichen ein.";
  if (!through || through < berlinCalendarDate(now)) errors.through = "Bitte gib ein Enddatum ab heute ein.";
  if (!id || !through || Object.keys(errors).length) return { errors };

  return db.$transaction(async (tx): Promise<FormState> => {
    await tx.$executeRaw`UPDATE Customer SET id = id WHERE id = ${id}`;
    const customer = await tx.customer.findUnique({ where: { id, type: "PRIVATE" }, include: history });
    if (!customer) return { errors: { form: "Bitte wähle eine Privatkundin." } };
    const status = evaluate(customer, now);
    if (!status.active) return { errors: { form: "Nur ein aktiver Stammkundinnenstatus kann verlängert werden." } };
    if ((status.inGrace && through <= berlinCalendarDate(status.graceEnd!)) ||
        (status.extension && through <= status.extension.through)) {
      return { errors: { through: "Bitte wähle ein Datum nach dem bisherigen Ende." } };
    }
    await tx.loyaltyExtension.create({ data: { customerId: id, through, reason, recordedAt: now } });
    return { message: "Stammkundinnenstatus verlängert." };
  });
}

export async function excludeLoyaltyOrder(db: PrismaClient, data: FormData, now = new Date()): Promise<FormState> {
  const orderId = integer(field(data, "orderId"));
  const reason = field(data, "reason");
  if (!orderId || (reason !== "CANCELLED" && reason !== "RETURNED")) {
    return { errors: { form: "Bitte wähle eine Bestellung und einen Grund." } };
  }
  return db.$transaction(async (tx): Promise<FormState> => {
    await tx.$executeRaw`UPDATE "Order" SET id = id WHERE id = ${orderId}`;
    const order = await tx.order.findUnique({
      where: { id: orderId, status: "CONFIRMED", ...(reason === "RETURNED" ? { customer: { type: "PRIVATE" } } : {}) },
      include: {
        loyaltyExclusion: true,
        positions: { select: { quantity: true, deliveredQuantity: true } },
      },
    });
    if (!order) return { errors: { form: "Diese Bestellung kann hier nicht gekennzeichnet werden." } };
    if (order.loyaltyExclusion && order.loyaltyExclusion.reason !== reason) {
      return { errors: { form: "Für diese Bestellung wurde bereits ein Grund erfasst." } };
    }
    if (!order.loyaltyExclusion) {
      if (reason === "CANCELLED" && order.positions.every(({ quantity, deliveredQuantity }) => quantity === deliveredQuantity)) {
        return { errors: { form: "Diese Bestellung ist vollständig ausgeliefert. Verwende bei einer Rückgabe den Rücksendungsablauf." } };
      }
      await tx.loyaltyExclusion.create({ data: { orderId, reason, recordedAt: now } });
    }
    return { message: reason === "CANCELLED" ? "Bestellung storniert." : "Bestellung von der Treuezählung ausgeschlossen." };
  });
}
