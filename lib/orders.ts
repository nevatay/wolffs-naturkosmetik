import { createHash } from "node:crypto";
import type { Prisma, PrismaClient } from "../generated/prisma/client";
import { field, getInventory, integer, type FormState } from "./inventory";
import { applicableAgreement, paymentDeadline, positionPrice } from "./reseller";
import { hasLoyalty } from "./loyalty";
import { getWebsiteCustomer } from "./website-access";

type WebsitePreview = {
  id: string;
  paymentHours: number;
  totalCents: string;
  lines: {
    productId: number; name: string; quantity: number; regularCents: number; unitPriceCents: number;
    discountBps: number; priceType: "B2C" | "B2B" | "LOYALTY"; openQuantity: number; allergenInfo: string;
    previewQuantity: number;
  }[];
};

export type CheckoutState = FormState & {
  preview?: WebsitePreview;
  order?: {
    id: number;
    paymentDueAt: string | null;
    positions: { name: string; quantity: number; openQuantity: number; deliveredQuantity: number; unitPriceCents: number; confirmedAllergenInfo: string | null }[];
  };
};

export function allergenVersion(text: string) {
  return createHash("sha256").update(text).digest("hex");
}

type ProductAllergens = { allergenInfo: string; allergenStatus: string };

export function allergenRevision(product: ProductAllergens) {
  return allergenVersion(JSON.stringify([product.allergenStatus, product.allergenInfo]));
}

export function checkoutRevision(product: ProductAllergens & { priceCents: number }) {
  return allergenVersion(JSON.stringify([product.priceCents, allergenRevision(product)]));
}

export function validateAllergens(product: ProductAllergens & { id: number }, data: FormData) {
  if (product.allergenStatus === "UNREVIEWED") return "Die Allergenangaben für dieses Produkt sind noch ungeprüft.";
  if (product.allergenStatus === "NOTICE" && data.get(`allergen-${product.id}`) !== allergenVersion(product.allergenInfo)) {
    return "Bitte bestätige den aktuellen Allergenhinweis.";
  }
}

export function readQuantities(data: FormData, errors: Record<string, string>) {
  const quantities = new Map<number, number>();
  for (const key of new Set(data.keys())) {
    if (!key.startsWith("quantity-")) continue;
    const value = field(data, key);
    if (!value) continue;
    const id = integer(key.slice("quantity-".length));
    const quantity = integer(value);
    if (!id || key !== `quantity-${id}` || quantity === undefined || data.getAll(key).length !== 1) {
      errors[key] = "Bitte gib eine gültige ganze Stückzahl ein.";
      errors.products = "Bitte prüfe die ausgewählten Stückzahlen.";
    } else if (quantity > 0) {
      quantities.set(id, quantity);
    }
  }
  if (!quantities.size) errors.products ??= "Bitte wähle mindestens ein Produkt aus.";
  return quantities;
}

export function remainingQuantity(quantity: number, availableStock: number) {
  return quantity - Math.min(quantity, Math.max(0, availableStock));
}

class CheckoutValidation extends Error {
  constructor(readonly errors: Record<string, string>) {
    super("Ungültige Bestellung");
  }
}

function checkoutInput(data: FormData) {
  const name = field(data, "name");
  const email = field(data, "email").toLowerCase();
  const requestId = field(data, "requestId");
  const identified = data.get("identified") === "yes";
  const errors: Record<string, string> = {};
  if (!identified) {
    if (!name || name.length > 200) errors.name = "Bitte gib einen Namen mit höchstens 200 Zeichen ein.";
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Bitte gib eine gültige E-Mail-Adresse ein.";
  }
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(requestId)) errors.form = "Bitte lade die Bestellseite neu.";
  const quantities = readQuantities(data, errors);
  if (Object.keys(errors).length) throw new CheckoutValidation(errors);
  return { name, email, requestId, identified, quantities };
}

type CheckoutInput = ReturnType<typeof checkoutInput>;
type WebsiteCustomer = Awaited<ReturnType<typeof getWebsiteCustomer>>;

async function checkoutCustomer(db: Prisma.TransactionClient, input: CheckoutInput, now: Date, token?: string) {
  const customer = await getWebsiteCustomer(db, token, now);
  if (input.identified !== Boolean(customer)) {
    throw new CheckoutValidation({ form: "Dein Zugang hat sich geändert. Lade die Bestellseite neu und prüfe deinen Warenkorb." });
  }
  return customer;
}

async function calculateOffer(
  db: Prisma.TransactionClient, input: CheckoutInput, customer: WebsiteCustomer,
  data: FormData, now: Date, token: string | undefined, checkRevision: boolean,
) {
  const products = await getInventory(db, [...input.quantities.keys()], now);
  if (products.length !== input.quantities.size) throw new CheckoutValidation({ products: "Ein ausgewähltes Produkt ist nicht mehr verfügbar." });
  const errors: Record<string, string> = {};
  for (const product of products) {
    if (checkRevision && data.get(`offer-${product.id}`) !== checkoutRevision(product)) {
      errors.form = "Preis oder Allergenangaben wurden aktualisiert. Prüfe die Angaben erneut.";
    }
    const error = validateAllergens(product, data);
    if (error) errors[`allergen-${product.id}`] = error;
  }
  if (Object.keys(errors).length) throw new CheckoutValidation(errors);

  const agreement = customer ? await applicableAgreement(db, customer, input.quantities, now) : null;
  const loyalty = customer?.type === "PRIVATE" && await hasLoyalty(db, customer.id, now);
  const paymentHours = agreement ? agreement.paymentDays * 24 : 48;
  const lines = products.map((product) => {
    const quantity = input.quantities.get(product.id)!;
    const previewQuantity = loyalty ? Math.min(quantity, product.previewStock) : 0;
    return {
      productId: product.id, name: product.name, quantity, regularCents: product.priceCents,
      ...positionPrice(product.priceCents, agreement, loyalty),
      discountBps: agreement?.discountBps ?? (loyalty ? 1000 : 0),
      openQuantity: remainingQuantity(quantity, product.availableStock + previewQuantity),
      previewQuantity,
      allergenInfo: product.allergenInfo,
    };
  });
  const totalCents = lines.reduce((sum, line) => sum + BigInt(line.quantity) * BigInt(line.unitPriceCents), BigInt(0)).toString();
  // Availability is estimated. Price, eligibility, allergens, basket, and identity must match at submission.
  const fingerprint = allergenVersion(JSON.stringify([
    input.requestId, customer ? [customer.id, token] : [input.name, input.email], agreement?.id, paymentHours,
    [...lines].sort((left, right) => left.productId - right.productId).map((line) => [
      line.productId, line.name, line.quantity, line.regularCents, line.unitPriceCents,
      line.discountBps, line.priceType, line.allergenInfo,
    ]),
  ]));
  return { lines, totalCents, paymentHours, fingerprint, agreement };
}

async function saveWebsiteQuote(db: Prisma.TransactionClient, offer: Awaited<ReturnType<typeof calculateOffer>>, now: Date) {
  await db.websiteQuote.deleteMany({ where: { expiresAt: { lte: now } } });
  const quote = await db.websiteQuote.create({
    data: { fingerprint: offer.fingerprint, expiresAt: new Date(now.getTime() + 15 * 60_000) },
  });
  return { id: quote.id, lines: offer.lines, totalCents: offer.totalCents, paymentHours: offer.paymentHours };
}

export async function previewWebsiteOrder(db: PrismaClient, data: FormData, clock = () => new Date(), token?: string): Promise<CheckoutState> {
  try {
    const input = checkoutInput(data);
    const now = clock();
    const offer = await db.$transaction(async (tx) => {
      const customer = await checkoutCustomer(tx, input, now, token);
      return calculateOffer(tx, input, customer, data, now, token, true);
    });
    return { preview: await saveWebsiteQuote(db, offer, now) };
  } catch (error) {
    if (error instanceof CheckoutValidation) return { errors: error.errors };
    throw error;
  }
}

export async function submitWebsiteOrder(db: PrismaClient, data: FormData, clock = () => new Date(), token?: string): Promise<CheckoutState> {
  try {
    const input = checkoutInput(data);
    const quoteId = field(data, "quoteId");
    if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(quoteId)) {
      throw new CheckoutValidation({ form: "Prüfe zuerst die Bestellübersicht." });
    }
    return await db.$transaction(async (tx) => {
      // Start with a write so stock, current terms and the request ID are checked under the SQLite write lock.
      await tx.websiteQuote.updateMany({ where: { id: quoteId }, data: { id: quoteId } });
      const now = clock();
      const customer = await checkoutCustomer(tx, input, now, token);
      const include = {
        positions: { include: { product: { select: { name: true } } } },
        loyaltyExclusion: { select: { reason: true } },
      } as const;
      let order = await tx.order.findUnique({ where: { requestId: input.requestId }, include });
      if (order) {
        const owner = customer ?? await tx.customer.findUnique({
          where: { email_websiteGuest: { email: input.email, websiteGuest: true } }, select: { id: true },
        });
        if (order.channel !== "WEBSITE" || order.customerId !== owner?.id) {
          throw new CheckoutValidation({ form: "Bitte lade die Bestellseite neu." });
        }
        if (order.loyaltyExclusion?.reason === "CANCELLED") {
          throw new CheckoutValidation({ form: "Diese Bestellung wurde storniert. Lade die Bestellseite für eine neue Bestellung neu." });
        }
      } else {
        const offer = await calculateOffer(tx, input, customer, data, now, token, false);
        const quote = await tx.websiteQuote.findUnique({ where: { id: quoteId } });
        if (!quote || quote.expiresAt <= now || quote.fingerprint !== offer.fingerprint) {
          return {
            preview: await saveWebsiteQuote(tx, offer, now),
            message: "Die Bestellübersicht wurde aktualisiert. Bitte prüfe sie vor dem Abschicken erneut.",
          };
        }
        const owner = customer ?? await tx.customer.upsert({
          where: { email_websiteGuest: { email: input.email, websiteGuest: true } },
          create: { name: input.name, email: input.email, websiteGuest: true },
          update: {},
        });
        order = await tx.order.create({
          data: {
            requestId: input.requestId, customerId: owner.id, orderedAt: now, channel: "WEBSITE",
            status: "CONFIRMED", confirmedAt: now,
            resellerAgreementId: offer.agreement?.id, resellerPaymentDays: offer.agreement?.paymentDays,
            paymentDueAt: paymentDeadline(now, "PRIVATE", offer.agreement?.paymentDays ?? null),
            positions: {
              create: offer.lines.map(({ productId, quantity, unitPriceCents, priceType, openQuantity, allergenInfo }) => ({
                productId, quantity, unitPriceCents, priceType, openQuantity, confirmedAllergenInfo: allergenInfo || null,
              })),
            },
          },
          include,
        });
      }
      const products = await getInventory(tx, order.positions.map(({ productId }) => productId), now);
      const reservations = new Map(products.flatMap(({ reservations }) => [...reservations]));
      return {
        order: {
          id: order.id,
          paymentDueAt: order.paymentDueAt?.toISOString() ?? null,
          positions: order.positions.map(({ id, product, quantity, deliveredQuantity, unitPriceCents, confirmedAllergenInfo }) => ({
            name: product.name, quantity, deliveredQuantity, unitPriceCents, confirmedAllergenInfo,
            openQuantity: quantity - deliveredQuantity - (reservations.get(id) ?? 0),
          })),
        },
      };
    });
  } catch (error) {
    if (error instanceof CheckoutValidation) return { errors: error.errors };
    throw error;
  }
}
