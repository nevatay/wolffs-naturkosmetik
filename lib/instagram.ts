import { createHash } from "node:crypto";
import type { PrismaClient } from "../generated/prisma/client";
import { hasLoyalty } from "./loyalty";
import { field, getInventory, integer, type FormState } from "./inventory";
import { allergenRevision, readQuantities, remainingQuantity, validateAllergens } from "./orders";
import { applicableAgreement, paymentDeadline, positionPrice } from "./reseller";

const hour = 60 * 60 * 1000;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const validToken = (token: string) => /^[\w-]{43}$/.test(token);
const orderDetails = {
  positions: { include: { product: { select: { id: true, name: true, allergenInfo: true, allergenStatus: true } } } },
  loyaltyExclusion: { select: { reason: true } },
} as const;

export async function saveCustomer(db: PrismaClient, data: FormData): Promise<FormState> {
  const name = field(data, "name");
  const email = field(data, "email").toLowerCase();
  const type = field(data, "type");
  const contactHandle = field(data, "contactHandle").replace(/^@/, "") || null;
  const rawId = field(data, "customerId");
  const id = integer(rawId);
  const errors: Record<string, string> = {};
  if (!name || name.length > 200) errors.name = "Bitte gib einen Namen mit höchstens 200 Zeichen ein.";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Bitte gib eine gültige E-Mail-Adresse ein.";
  if (type !== "PRIVATE" && type !== "RESELLER") errors.type = "Bitte wähle einen Kundentyp.";
  if (contactHandle && !/^[a-z0-9._]{1,30}$/i.test(contactHandle)) errors.contactHandle = "Bitte prüfe den Instagram-Nutzernamen.";
  if (rawId && !id) errors.form = "Dieser Kundeneintrag wurde nicht gefunden.";
  if (Object.keys(errors).length || (type !== "PRIVATE" && type !== "RESELLER")) return { errors };

  const values = { name, email, type, contactHandle } as const;
  try {
    if (id) {
      const saved = await db.customer.updateMany({
        where: { id, ...(type === "RESELLER" ? { websiteGuest: false } : {}) }, data: values,
      });
      if (!saved.count) {
        return { errors: { form: "Dieser Kundeneintrag wurde nicht gefunden oder ist ein Website-Gast." } };
      }
    } else await db.customer.create({ data: values });
    return { message: "Kundendaten gespeichert." };
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error) {
      if (error.code === "P2002") return { errors: { email: "Diese E-Mail-Adresse gehört bereits zu einem Kundeneintrag." } };
      if (error.code === "P2025") return { errors: { form: "Dieser Kundeneintrag wurde nicht gefunden." } };
    }
    throw error;
  }
}

export type InstagramState = FormState & { token?: string; expiresAt?: string };

export async function createInstagramOrder(db: PrismaClient, data: FormData, clock = () => new Date()): Promise<InstagramState> {
  return createConfirmationOrder(db, data, "INSTAGRAM", clock);
}

export async function createConfirmationOrder(
  db: PrismaClient, data: FormData, channel: "INSTAGRAM" | "EMAIL", clock = () => new Date(),
): Promise<InstagramState> {
  const customerId = integer(field(data, "customerId"));
  const errors: Record<string, string> = {};
  const tokenField = channel === "EMAIL" ? "emailToken" : "instagramToken";
  const token = field(data, tokenField);
  if (!validToken(token) || (channel === "INSTAGRAM" && data.getAll(tokenField).length !== 1)) {
    errors.form = "Bitte lade die Erfassung neu.";
  }
  const quantities = readQuantities(data, errors);
  if (!customerId) errors.customerId = "Bitte wähle eine Kundin oder einen Kunden.";
  if (!customerId || Object.keys(errors).length) return { errors };

  return db.$transaction(async (tx): Promise<InstagramState> => {
    // Serialize agreement and product changes with the price snapshot.
    await tx.$executeRaw`UPDATE Customer SET id = id WHERE id = ${customerId}`;
    const customer = await tx.customer.findUnique({ where: { id: customerId }, select: { id: true, type: true } });
    if (!customer) return { errors: { customerId: "Dieser Kundeneintrag wurde nicht gefunden." } };
    const requestId = hash(`${channel.toLowerCase()}:${token}`);
    const previous = await tx.order.findUnique({
      where: { requestId },
      include: { positions: { select: { productId: true, quantity: true } } },
    });
    if (previous) {
      if (previous.customerId !== customerId || previous.channel !== channel || !previous.confirmationExpiresAt) {
        return { errors: { form: "Bitte lade die Erfassung neu." } };
      }
      if (channel === "INSTAGRAM" && (previous.positions.length !== quantities.size ||
          previous.positions.some(({ productId, quantity }) => quantities.get(productId) !== quantity))) {
        return { errors: { form: "Für diese Erfassung wurde bereits ein Link erstellt. Lade die Seite für eine neue Anfrage neu." } };
      }
      if (channel === "INSTAGRAM" && linkExpired(previous.confirmationExpiresAt, clock())) {
        return { errors: { form: "Der ursprüngliche Bestätigungslink ist abgelaufen. Lade die Seite für eine neue Anfrage neu." } };
      }
      return { token, expiresAt: previous.confirmationExpiresAt.toISOString() };
    }
    const products = await tx.product.findMany({
      where: { id: { in: [...quantities.keys()] } }, select: { id: true, priceCents: true },
    });
    if (products.length !== quantities.size) return { errors: { products: "Ein ausgewähltes Produkt wurde nicht gefunden." } };

    const orderedAt = clock();
    const expiresAt = new Date(orderedAt.getTime() + 24 * hour);
    const agreement = await applicableAgreement(tx, customer, quantities, orderedAt);
    const loyalty = customer.type === "PRIVATE" && await hasLoyalty(tx, customerId, orderedAt);
    await tx.order.create({
      data: {
        requestId, customerId, orderedAt, channel, status: "PENDING",
        confirmationHash: hash(token), confirmationExpiresAt: expiresAt,
        instagramCustomerType: customer.type,
        resellerAgreementId: agreement?.id, resellerPaymentDays: agreement?.paymentDays,
        positions: { create: products.map(({ id, priceCents }) => {
          const quantity = quantities.get(id)!;
          return { productId: id, quantity, openQuantity: quantity, ...positionPrice(priceCents, agreement, loyalty) };
        }) },
      },
    });
    return { token, expiresAt: expiresAt.toISOString() };
  });
}

export async function findConfirmationOrder(db: PrismaClient, token: string) {
  if (!validToken(token)) return null;
  return db.order.findUnique({ where: { confirmationHash: hash(token) }, include: orderDetails });
}

class ConfirmationError extends Error {
  constructor(readonly errors: Record<string, string>) {
    super("Bestätigung fehlgeschlagen");
  }
}

export function linkExpired(expiresAt: Date | null, now: Date) {
  return !expiresAt || expiresAt <= now;
}

export async function confirmLinkedOrder(
  db: PrismaClient, token: string, data: FormData, clock = () => new Date(),
): Promise<FormState> {
  const invalid = { form: "Dieser Bestätigungslink ist ungültig oder abgelaufen." };
  if (!validToken(token)) return { errors: invalid };
  const confirmationHash = hash(token);
  try {
    return await db.$transaction(async (tx) => {
      // Acquire SQLite's write lock before reading shared stock or evaluating the deadline.
      await tx.order.updateMany({ where: { confirmationHash, status: "PENDING" }, data: { status: "PENDING" } });
      const order = await tx.order.findUnique({ where: { confirmationHash }, include: orderDetails });
      const confirmedAt = clock();
      if (!order || linkExpired(order.confirmationExpiresAt, confirmedAt)) return { errors: invalid };
      if (order.loyaltyExclusion?.reason === "CANCELLED") {
        return { errors: { form: "Diese Bestellung wurde storniert." } };
      }
      if (order.status === "CONFIRMED") return { message: "Bestellung bestätigt." };
      if (!order.instagramCustomerType) throw new Error("Kundentyp der Anfrage fehlt.");

      const errors: Record<string, string> = {};
      for (const { product } of order.positions) {
        if (data.get(`allergen-revision-${product.id}`) !== allergenRevision(product)) {
          errors.form = "Die Allergenangaben wurden aktualisiert. Prüfe sie und bestätige die Bestellung erneut.";
        }
        const error = validateAllergens(product, data);
        if (error) errors[`allergen-${product.id}`] = error;
      }
      if (Object.keys(errors).length) throw new ConfirmationError(errors);

      const products = await getInventory(tx, order.positions.map(({ productId }) => productId), confirmedAt);
      const stock = new Map(products.map((product) => [product.id, product]));
      await tx.order.update({
        where: { id: order.id },
        data: {
          status: "CONFIRMED", confirmedAt,
          paymentDueAt: paymentDeadline(confirmedAt, order.instagramCustomerType, order.resellerPaymentDays),
          positions: { update: order.positions.map(({ id, product, quantity, priceType }) => ({
            where: { id },
            data: {
              openQuantity: remainingQuantity(quantity, stock.get(product.id)!.availableStock +
                (priceType === "LOYALTY" ? stock.get(product.id)!.previewStock : 0)),
              confirmedAllergenInfo: product.allergenInfo || null,
            },
          })) },
        },
      });
      return { message: "Bestellung bestätigt." };
    });
  } catch (error) {
    if (error instanceof ConfirmationError) return { errors: error.errors };
    throw error;
  }
}
