import type { PrismaClient } from "../generated/prisma/client";
import { recordDelivery } from "./deliveries";
import { clearanceQuantity, deliveryStock, field, getInventory, integer, type FormState } from "./inventory";
import { hasLoyalty } from "./loyalty";
import { checkoutRevision, readQuantities, remainingQuantity, validateAllergens } from "./orders";
import { applicableAgreement, clearancePrice, discountBasisPoints, discountedPrice, paymentDeadline, positionPrice } from "./reseller";

export type FairState = FormState & { orderId?: number; lines?: {
  productId: number; name: string; delivered: number; reserved: number; open: number; unitPriceCents: number;
}[] };

export async function bookFairSale(
  db: PrismaClient, data: FormData, clock = () => new Date(), clearance = false,
): Promise<FairState> {
  const requestId = field(data, "requestId");
  const customerId = integer(field(data, "customerId"));
  const errors: Record<string, string> = {};
  const quantities = readQuantities(data, errors);
  const handedOver = clearance ? quantities : new Map<number, number>();
  const batchId = clearance ? integer(field(data, "batchId")) : undefined;
  const discount = clearance ? discountBasisPoints(field(data, "discount")) : undefined;
  if (clearance) {
    if (!batchId || quantities.size !== 1) errors.form = "Bitte wähle eine Restpostencharge.";
    if (discount === undefined || discount === 0 || discount === 10000) {
      errors.discount = "Bitte gib einen Rabatt von 0,01 bis 99,99 Prozent ein.";
    }
  } else {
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
  }
  if (!customerId) errors.customerId = "Bitte wähle einen Kundeneintrag.";
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(requestId)) errors.form = "Bitte lade die Erfassung neu.";
  if (!customerId || Object.keys(errors).length) return { errors };

  return db.$transaction(async (tx) => {
    // Serialize the entire sale with other orders and deliveries before checking stock.
    await tx.$executeRaw`UPDATE Customer SET id = id WHERE id = ${customerId}`;
    const customer = await tx.customer.findUnique({ where: { id: customerId } });
    if (!customer) return { errors: { customerId: "Dieser Kundeneintrag wurde nicht gefunden." } };

    const include = {
      positions: { include: { product: { select: { name: true } } } },
      loyaltyExclusion: { select: { reason: true } },
    } as const;
    let order = await tx.order.findUnique({ where: { requestId }, include });
    if (order && (order.channel !== "FAIR" || order.customerId !== customerId
      || order.positions.some((position) => (position.priceType === "CLEARANCE") !== clearance))) {
      return { errors: { form: "Bitte lade die Erfassung neu." } };
    }
    if (order?.loyaltyExclusion?.reason === "CANCELLED") {
      return { errors: { form: "Diese Bestellung wurde storniert. Lade die Erfassung für eine neue Bestellung neu." } };
    }

    if (order && clearance) {
      const delivery = await tx.delivery.findUnique({
        where: { requestId }, select: { lines: { select: { batchId: true } } },
      });
      if (delivery?.lines[0]?.batchId !== batchId) {
        return { errors: { form: "Bitte lade die Erfassung neu." } };
      }
    }

    const now = clock();
    if (!order) {
      if (clearance && customer.type !== "PRIVATE") {
        return { errors: { customerId: "Restposten sind in diesem Ablauf Privatkundinnen vorbehalten." } };
      }
      const loyalty = !clearance && customer.type === "PRIVATE" && await hasLoyalty(tx, customerId, now);
      const loyaltyOffer = field(data, "loyaltyOffer");
      if (!clearance && loyaltyOffer && loyaltyOffer !== (loyalty ? "yes" : "no")) {
        return { errors: { form: "Der Stammkundinnenstatus hat sich geändert. Prüfe den Preis und buche erneut." } };
      }
      const inventory = await getInventory(tx, [...quantities.keys()], now);
      if (inventory.length !== quantities.size) return { errors: { products: "Ein ausgewähltes Produkt wurde nicht gefunden." } };
      for (const product of inventory) {
        if (data.get(`offer-${product.id}`) !== checkoutRevision(product)) {
          errors.form = "Preis oder Allergenangaben wurden aktualisiert. Prüfe die Angaben erneut.";
        }
        const allergenError = validateAllergens(product, data);
        if (allergenError) errors[`allergen-${product.id}`] = allergenError;
        if (clearance) {
          const batch = product.batches.find((batch) => batch.id === batchId);
          if (!batch?.clearanceCandidate) {
            errors.form = "Diese Charge ist derzeit kein verkäuflicher Restposten. Bitte prüfe die Bestandsübersicht.";
          } else {
            const limit = clearanceQuantity(batch, product.availableStock);
            if (quantities.get(product.id)! > limit) errors[`quantity-${product.id}`] = `Derzeit sind höchstens ${limit} Stück aus dieser Charge frei.`;
            if (data.get("confirmMhd") !== batch.bestBefore.toISOString().slice(0, 10)) {
              errors.confirmMhd = "Bitte bestätige das angezeigte Mindesthaltbarkeitsdatum.";
            }
            if (clearancePrice(product.priceCents, discount!) === undefined) {
              errors.discount = "Der Sonderpreis muss mindestens einen Cent betragen und unter dem regulären Preis liegen.";
            }
          }
        } else {
          const limit = deliveryStock(product, loyalty).limit;
          if ((handedOver.get(product.id) ?? 0) > limit) {
            errors[`handed-over-${product.id}`] = `Derzeit sind ${limit} Stück frei verfügbar.`;
          }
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
              productId: product.id, quantity, openQuantity: remainingQuantity(quantity, product.availableStock + (loyalty ? product.previewStock : 0)),
              confirmedAllergenInfo: product.allergenInfo || null,
              ...(clearance
                ? { unitPriceCents: discountedPrice(product.priceCents, discount!), priceType: "CLEARANCE" as const }
                : positionPrice(product.priceCents, agreement, loyalty)),
            };
          }) },
        },
        include,
      });
      await recordDelivery(tx, order.id, requestId, order.positions.flatMap((position) => {
        const quantity = handedOver.get(position.productId);
        return quantity ? [{
          position, quantity, batches: clearance
            ? products.get(position.productId)!.batches.filter((batch) => batch.id === batchId)
            : deliveryStock(products.get(position.productId)!, loyalty).batches,
        }] : [];
      }), now);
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
