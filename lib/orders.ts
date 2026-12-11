import { createHash } from "node:crypto";
import type { PrismaClient } from "../generated/prisma/client";
import { field, getInventory, integer, type FormState } from "./inventory";
import { applicableAgreement, paymentDeadline, positionPrice } from "./reseller";

export type CheckoutState = FormState & {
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

export async function submitWebsiteOrder(db: PrismaClient, data: FormData, clock = () => new Date()): Promise<CheckoutState> {
  const name = field(data, "name");
  const email = field(data, "email").toLowerCase();
  const requestId = field(data, "requestId");
  const errors: Record<string, string> = {};
  if (!name || name.length > 200) errors.name = "Bitte gib einen Namen mit höchstens 200 Zeichen ein.";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = "Bitte gib eine gültige E-Mail-Adresse ein.";
  }
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(requestId)) {
    errors.form = "Bitte lade die Bestellseite neu.";
  }

  const quantities = readQuantities(data, errors);
  if (Object.keys(errors).length) return { errors };

  try {
    return await db.$transaction(async (tx) => {
      // Start with a write so SQLite serializes stock reads across database connections.
      const customer = await tx.customer.upsert({
        where: { email },
        create: { name, email },
        update: { email },
      });
      const include = {
        positions: { include: { product: { select: { name: true } } } },
        loyaltyExclusion: { select: { reason: true } },
      } as const;
      let order = await tx.order.findUnique({ where: { requestId }, include });
      if (order && order.customerId !== customer.id) {
        throw new CheckoutValidation({ form: "Bitte lade die Bestellseite neu." });
      }
      if (order?.loyaltyExclusion?.reason === "CANCELLED") {
        throw new CheckoutValidation({ form: "Diese Bestellung wurde storniert. Lade die Bestellseite für eine neue Bestellung neu." });
      }

      const now = clock();
      const productIds = order ? order.positions.map((line) => line.productId) : [...quantities.keys()];
      const products = await getInventory(tx, productIds, now);
      const stock = new Map(products.map((product) => [product.id, product]));
      if (!order) {
        if (products.length !== quantities.size) {
          throw new CheckoutValidation({ products: "Ein ausgewähltes Produkt ist nicht mehr verfügbar." });
        }

        for (const product of products) {
          if (data.get(`offer-${product.id}`) !== checkoutRevision(product)) {
            errors.form = "Preis oder Allergenangaben wurden aktualisiert. Prüfe die Angaben und schicke die Bestellung erneut ab.";
          }
          const error = validateAllergens(product, data);
          if (error) errors[`allergen-${product.id}`] = error;
        }
        if (Object.keys(errors).length) throw new CheckoutValidation(errors);

        const confirmedAt = now;
        const agreement = await applicableAgreement(tx, customer, quantities, now);
        const resellerPaymentDays = agreement?.paymentDays ?? null;
        order = await tx.order.create({
          data: {
            requestId, customerId: customer.id, orderedAt: confirmedAt, channel: "WEBSITE",
            status: "CONFIRMED", confirmedAt,
            resellerAgreementId: agreement?.id,
            resellerPaymentDays,
            paymentDueAt: paymentDeadline(confirmedAt, customer.type, resellerPaymentDays),
            positions: {
              create: products.map((product) => {
                const quantity = quantities.get(product.id)!;
                return {
                  productId: product.id,
                  quantity,
                  ...positionPrice(product.priceCents, agreement),
                  openQuantity: remainingQuantity(quantity, product.availableStock),
                  confirmedAllergenInfo: product.allergenInfo || null,
                };
              }),
            },
          },
          include,
        });
      }

      return {
        order: {
          id: order.id,
          paymentDueAt: order.paymentDueAt?.toISOString() ?? null,
          positions: order.positions.map(({ id, productId, product, quantity, openQuantity, deliveredQuantity, unitPriceCents, confirmedAllergenInfo }) => {
            const reserved = stock.get(productId)?.reservations.get(id);
            return {
              name: product.name, quantity, deliveredQuantity, unitPriceCents, confirmedAllergenInfo,
              openQuantity: reserved === undefined ? openQuantity : quantity - deliveredQuantity - reserved,
            };
          }),
        },
      };
    });
  } catch (error) {
    if (error instanceof CheckoutValidation) return { errors: error.errors };
    throw error;
  }
}
