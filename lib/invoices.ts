import type { PrismaClient } from "../generated/prisma/client";
import { berlinCalendarDate, calendarDate, field, type FormState } from "./inventory";

export const paymentMethods = {
  TRANSFER: "Überweisung",
  CASH: "Barzahlung",
  OTHER: "Sonstige",
} as const;

const maxCents = BigInt("9223372036854775807");

const currency = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", useGrouping: true });
const centsPerEuro = BigInt(100);

export function formatEuros(cents: bigint) {
  const fraction = String(cents % centsPerEuro).padStart(2, "0");
  return currency.formatToParts(cents / centsPerEuro)
    .map((part) => part.type === "fraction" ? fraction : part.value).join("");
}

export function invoiceTotal(positions: readonly { quantity: number; unitPriceCents: number }[]) {
  return positions.reduce((total, line) => total + BigInt(line.quantity) * BigInt(line.unitPriceCents), BigInt(0));
}

export function invoiceBalance(
  invoice: { totalCents: bigint; dueAt: Date; dueByDay: boolean },
  paidCents: bigint,
  now = new Date(),
) {
  const remainingCents = invoice.totalCents - paidCents;
  const status = remainingCents === BigInt(0) ? "bezahlt" : paidCents > BigInt(0) ? "teilweise bezahlt" : "offen";
  const overdue = remainingCents > BigInt(0) && invoice.dueAt < (invoice.dueByDay ? berlinCalendarDate(now) : now);
  return { remainingCents, status, overdue };
}

export async function createInvoice(
  db: PrismaClient, orderId: number, data: FormData, clock = () => new Date(),
): Promise<FormState> {
  const issuedAt = clock();
  return db.$transaction(async (tx): Promise<FormState> => {
    // Take the SQLite write lock before reading shared order and invoice data.
    const confirmed = await tx.order.updateMany({
      where: { id: orderId, status: "CONFIRMED", confirmedAt: { not: null } },
      data: { status: "CONFIRMED" },
    });
    if (!confirmed.count) return { errors: { form: "Nur bestätigte Bestellungen können abgerechnet werden." } };

    const order = await tx.order.findUniqueOrThrow({
      where: { id: orderId }, include: { invoice: true, positions: true, loyaltyExclusion: true },
    });
    if (order.invoice) return { message: "Rechnung erstellt." };
    if (order.loyaltyExclusion?.reason === "CANCELLED") {
      return { errors: { form: "Diese Bestellung wurde storniert. Eine neue Rechnung ist gesperrt." } };
    }

    const dueByDay = order.paymentDueAt === null;
    const dueAt = order.paymentDueAt ?? calendarDate(field(data, "dueOn"));
    if (!dueAt) return { errors: { dueOn: "Bitte gib ein gültiges Fälligkeitsdatum ein." } };

    const totalCents = invoiceTotal(order.positions);
    if (totalCents > maxCents) return { errors: { form: "Der Rechnungsbetrag ist zu hoch." } };
    await tx.invoice.create({ data: { orderId, issuedAt, dueAt, dueByDay, totalCents } });
    return { message: "Rechnung erstellt." };
  });
}

function parseAmount(value: string) {
  const normalized = value.replace(",", ".");
  if (!/^\d{1,17}(?:\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ""] = normalized.split(".");
  return BigInt(whole) * centsPerEuro + BigInt(fraction.padEnd(2, "0"));
}

export async function bookPayment(
  db: PrismaClient, invoiceId: number, data: FormData, clock = () => new Date(),
): Promise<FormState> {
  const requestId = field(data, "requestId");
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(requestId)) {
    return { errors: { form: "Bitte lade die Rechnung neu." } };
  }

  return db.$transaction(async (tx): Promise<FormState> => {
    // Serialize the remaining-balance check and the write across concurrent submissions.
    const locked = await tx.invoice.updateMany({
      where: { id: invoiceId }, data: { totalCents: { increment: BigInt(0) } },
    });
    if (!locked.count) return { errors: { form: "Die Rechnung wurde nicht gefunden." } };

    const previous = await tx.payment.findUnique({ where: { requestId } });
    if (previous) {
      return previous.invoiceId === invoiceId
        ? { message: "Zahlung gebucht." }
        : { errors: { form: "Bitte lade die Rechnung neu." } };
    }

    const bookedAt = clock();
    const receivedOn = calendarDate(field(data, "receivedOn"));
    const amountCents = parseAmount(field(data, "amount"));
    const method = field(data, "method");
    const validMethod = Object.hasOwn(paymentMethods, method);
    const errors: Record<string, string> = {};
    if (!receivedOn || receivedOn > berlinCalendarDate(bookedAt)) {
      errors.receivedOn = "Bitte gib ein gültiges Eingangsdatum bis heute ein.";
    }
    if (amountCents === null || amountCents <= BigInt(0) || amountCents > maxCents) {
      errors.amount = "Bitte gib einen positiven Betrag mit bis zu zwei Nachkommastellen ein, zum Beispiel 100,50 oder 100.50.";
    }
    if (!validMethod) errors.method = "Bitte wähle eine Zahlungsart.";
    if (Object.keys(errors).length) return { errors };

    const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
    const paid = await tx.payment.aggregate({ where: { invoiceId }, _sum: { amountCents: true } });
    const remainingCents = invoice.totalCents - (paid._sum.amountCents ?? BigInt(0));
    if (amountCents! > remainingCents) {
      return { errors: { amount: `Der Betrag übersteigt den offenen Rechnungsbetrag von ${formatEuros(remainingCents)}.` } };
    }

    await tx.payment.create({
      data: { invoiceId, requestId, receivedOn: receivedOn!, bookedAt, amountCents: amountCents!, method: method as keyof typeof paymentMethods },
    });
    return { message: "Zahlung gebucht." };
  });
}
