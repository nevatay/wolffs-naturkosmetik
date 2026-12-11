import type { Prisma, PrismaClient } from "../generated/prisma/client";
import { deliveryStock, field, getInventory, reservedQuantity, type FormState } from "./inventory";
import { readQuantities } from "./orders";

export function deliveryStatus(positions: readonly { quantity: number; deliveredQuantity: number }[]) {
  if (positions.every((line) => line.deliveredQuantity === line.quantity)) return "Vollständig geliefert";
  if (positions.some((line) => line.deliveredQuantity > 0)) return "Teilweise geliefert";
  return "Lieferung offen";
}

class DeliveryValidation extends Error {
  constructor(readonly errors: Record<string, string>) {
    super("Ungültige Lieferung");
  }
}

export async function bookDelivery(
  db: PrismaClient, orderId: number, data: FormData, clock = () => new Date(),
): Promise<FormState> {
  const requestId = field(data, "requestId");
  const errors: Record<string, string> = {};
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(requestId)) {
    return { errors: { form: "Bitte lade die Auslieferung neu." } };
  }
  const quantities = readQuantities(data, errors);
  if (errors.products) errors.products = "Bitte prüfe die Liefermengen und gib mindestens eine Stückzahl ein.";
  if (Object.keys(errors).length) return { errors };

  try {
    return await db.$transaction(async (tx) => {
      // Acquire the SQLite write lock before reading shared stock, as checkout does.
      const confirmed = await tx.order.updateMany({
        where: { id: orderId, status: "CONFIRMED" },
        data: { status: "CONFIRMED" },
      });
      if (!confirmed.count) {
        throw new DeliveryValidation({ form: "Nur bestätigte Bestellungen können ausgeliefert werden." });
      }

      const previous = await tx.delivery.findUnique({ where: { requestId } });
      if (previous) {
        if (previous.orderId !== orderId) {
          throw new DeliveryValidation({ form: "Bitte lade die Auslieferung neu." });
        }
        return { message: "Lieferung gebucht." };
      }
      const exclusion = await tx.loyaltyExclusion.findUnique({ where: { orderId } });
      if (exclusion?.reason === "CANCELLED") {
        throw new DeliveryValidation({ form: "Diese Bestellung wurde storniert. Eine weitere Lieferung ist gesperrt." });
      }

      const positions = await tx.orderPosition.findMany({
        where: { orderId, id: { in: [...quantities.keys()] } },
      });
      if (positions.length !== quantities.size) {
        throw new DeliveryValidation({ form: "Eine Position gehört nicht zu dieser Bestellung." });
      }

      const now = clock();
      const inventory = await getInventory(tx, positions.map(({ productId }) => productId), now);
      const products = new Map(inventory.map((product) => [product.id, product]));
      const plans = positions.map((position) => {
        const quantity = quantities.get(position.id)!;
        const product = products.get(position.productId)!;
        const stock = deliveryStock(product, position.priceType === "LOYALTY", position.id);
        const limit = Math.min(position.quantity - position.deliveredQuantity, stock.limit);
        if (quantity > limit) {
          errors[`quantity-${position.id}`] = limit > 0
            ? `Derzeit sind höchstens ${limit} Stück lieferbar.`
            : "Für diese Position sind derzeit keine Stück lieferbar.";
        }
        return { position, quantity, batches: stock.batches };
      });
      if (Object.keys(errors).length) throw new DeliveryValidation(errors);

      await recordDelivery(tx, orderId, requestId, plans, now);
      return { message: "Lieferung gebucht." };
    });
  } catch (error) {
    if (error instanceof DeliveryValidation) return { errors: error.errors };
    throw error;
  }
}


export async function recordDelivery(
  tx: Prisma.TransactionClient, orderId: number, requestId: string,
  plans: readonly {
    position: { id: number; quantity: number; openQuantity: number; deliveredQuantity: number };
    quantity: number;
    batches: readonly { id: number; availableQuantity: number }[];
  }[],
  deliveredAt: Date,
) {
  const delivery = await tx.delivery.create({ data: { requestId, orderId, deliveredAt } });
  for (const { position, quantity, batches } of plans) {
    let remaining = quantity;
    for (const batch of batches) {
      if (!remaining) break;
      const fromBatch = Math.min(remaining, batch.availableQuantity);
      if (!fromBatch) continue;
      await tx.batch.update({
        where: { id: batch.id },
        data: { availableQuantity: { decrement: fromBatch } },
      });
      await tx.deliveryLine.create({
        data: { deliveryId: delivery.id, positionId: position.id, batchId: batch.id, quantity: fromBatch },
      });
      remaining -= fromBatch;
    }
    if (remaining) throw new Error("Chargenbestand reicht für die Lieferung nicht aus.");

    await tx.orderPosition.update({
      where: { id: position.id },
      data: {
        deliveredQuantity: { increment: quantity },
        openQuantity: { decrement: Math.max(0, quantity - reservedQuantity(position)) },
      },
    });
  }
}
