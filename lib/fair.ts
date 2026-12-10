import type { PrismaClient } from "../generated/prisma/client";
import { recordDelivery } from "./deliveries";
import { field, getInventory, integer, type FormState } from "./inventory";
import { checkoutRevision, readQuantities, remainingQuantity, validateAllergens } from "./orders";
import { applicableAgreement, paymentDeadline, positionPrice } from "./reseller";

export type FairState = FormState & { orderId?: number; lines?: {
  productId: number; name: string; delivered: number; reserved: number; open: number; unitPriceCents: number;
}[] };

export async function bookFairSale(db: PrismaClient, data: FormData, clock = () => new Date()): Promise<FairState> {
  const requestId = field(data, "requestId");
  const customerId = integer(field(data, "customerId"));
  const errors: Record<string, string> = {};
  const quantities = readQuantities(data, errors);
  const handedOver = new Map<number, number>();
  for (const id of quantities.keys()) {
    const key = `handed-over-${id}`;
    const quantity = integer(field(data, key) || "0");
    if (quantity === undefined || quantity > quantities.get(id)! || data.getAll(key).length > 1) {
      errors[key] = "Die übergebene Menge muss zwischen null und der bestellten Menge liegen.";
    } else if (quantity > 0) {
      handedOver.set(id, quantity);
    }
  }
  for (const key of data.keys()) {
    if (key.startsWith("handed-over-") && field(data, key) && field(data, key) !== "0"
      && !quantities.has(Number(key.slice("handed-over-".length)))) {
      errors[key] = "Bitte gib auch die bestellte Menge ein.";
    }
  }
  if (!handedOver.size) errors.products ??= "Bitte gib für mindestens ein Produkt eine Übergabemenge ein.";
  if (!customerId) errors.customerId = "Bitte wähle einen Kundeneintrag.";
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(requestId)) errors.form = "Bitte lade die Erfassung neu.";
  if (!customerId || Object.keys(errors).length) return { errors };

  return db.$transaction(async (tx) => {
    // Serialize the entire sale with other orders and deliveries before checking stock.
    await tx.$executeRaw`UPDATE Customer SET id = id WHERE id = ${customerId}`;
    const customer = await tx.customer.findUnique({ where: { id: customerId } });
    if (!customer) return { errors: { customerId: "Dieser Kundeneintrag wurde nicht gefunden." } };

    const include = { positions: { include: { product: { select: { name: true } } } } } as const;
    let order = await tx.order.findUnique({ where: { requestId }, include });
    if (order && (order.channel !== "FAIR" || order.customerId !== customerId)) {
      return { errors: { form: "Bitte lade die Erfassung neu." } };
    }

    const now = clock();
    if (!order) {
      const inventory = await getInventory(tx, [...quantities.keys()], now);
      if (inventory.length !== quantities.size) return { errors: { products: "Ein ausgewähltes Produkt wurde nicht gefunden." } };
      for (const product of inventory) {
        if (data.get(`offer-${product.id}`) !== checkoutRevision(product)) {
          errors.form = "Preis oder Allergenangaben wurden aktualisiert. Prüfe die Angaben erneut.";
        }
        const allergenError = validateAllergens(product, data);
        if (allergenError) errors[`allergen-${product.id}`] = allergenError;
        if ((handedOver.get(product.id) ?? 0) > product.availableStock) {
          errors[`handed-over-${product.id}`] = `Derzeit sind ${product.availableStock} Stück frei verfügbar.`;
        }
      }
      if (Object.keys(errors).length) return { errors };

      const agreement = await applicableAgreement(tx, customer, quantities, now);
      const products = new Map(inventory.map((product) => [product.id, product]));
      order = await tx.order.create({
        data: {
          requestId, customerId, channel: "FAIR", status: "CONFIRMED", orderedAt: now, confirmedAt: now,
          resellerAgreementId: agreement?.id, resellerPaymentDays: agreement?.paymentDays,
          paymentDueAt: paymentDeadline(now, customer.type, agreement?.paymentDays ?? null),
          positions: { create: inventory.map((product) => {
            const quantity = quantities.get(product.id)!;
            return {
              productId: product.id, quantity, openQuantity: remainingQuantity(quantity, product.availableStock),
              confirmedAllergenInfo: product.allergenInfo || null, ...positionPrice(product.priceCents, agreement),
            };
          }) },
        },
        include,
      });
      await recordDelivery(tx, order.id, requestId, order.positions.flatMap((position) => {
        const quantity = handedOver.get(position.productId);
        return quantity ? [{
          position, quantity, batches: products.get(position.productId)!.batches.filter((batch) => !batch.expired),
        }] : [];
      }));
      order = await tx.order.findUniqueOrThrow({ where: { id: order.id }, include });
    }

    const inventory = await getInventory(tx, order.positions.map(({ productId }) => productId), now);
    const reservations = new Map(inventory.flatMap((product) => [...product.reservations]));
    return {
      orderId: order.id,
      lines: order.positions.map((position) => {
        const reserved = reservations.get(position.id) ?? 0;
        return {
          productId: position.productId, name: position.product.name, delivered: position.deliveredQuantity, reserved,
          open: position.quantity - position.deliveredQuantity - reserved, unitPriceCents: position.unitPriceCents,
        };
      }),
    };
  });
}
