import type { PrismaClient } from "../generated/prisma/client";
import { deliveryStatus } from "./deliveries";
import { linkExpired } from "./instagram";
import { getInventory } from "./inventory";

export async function getCustomerOrderHistory(db: PrismaClient, customerId: number, now = new Date()) {
  return db.$transaction(async (tx) => {
    const orders = await tx.order.findMany({
      where: { customerId },
      orderBy: [{ orderedAt: "desc" }, { id: "desc" }],
      select: {
        id: true, channel: true, orderedAt: true, confirmedAt: true, status: true,
        confirmationExpiresAt: true, resellerPaymentDays: true,
        loyaltyExclusion: { select: { reason: true } },
        positions: {
          orderBy: { id: "asc" },
          select: {
            id: true, productId: true, quantity: true, deliveredQuantity: true, unitPriceCents: true,
            priceType: true, product: { select: { name: true } },
          },
        },
      },
    });
    const productIds = [...new Set(orders.filter((order) => order.status === "CONFIRMED")
      .flatMap((order) => order.positions.map((line) => line.productId)))];
    const inventory = productIds.length ? await getInventory(tx, productIds, now) : [];
    const reservations = new Map(inventory.flatMap((product) => [...product.reservations]));

    return orders.map((order) => {
      const confirmed = order.status === "CONFIRMED";
      const cancelled = order.loyaltyExclusion?.reason === "CANCELLED";
      const orderStatus = cancelled ? "Storniert" : confirmed ? "Bestätigt" : linkExpired(order.confirmationExpiresAt, now)
        ? "Link abgelaufen" : "Wartet auf Bestätigung";
      return {
        ...order,
        orderStatus,
        deliveryStatus: cancelled && order.positions.every(({ deliveredQuantity }) => deliveredQuantity === 0)
          ? "Keine Lieferung" : confirmed ? deliveryStatus(order.positions) : "Noch nicht freigegeben",
        positions: order.positions.map((line) => {
          const remaining = cancelled ? 0 : line.quantity - line.deliveredQuantity;
          return {
            ...line, remaining, openDemand: confirmed ? remaining - (reservations.get(line.id) ?? 0) : null,
          };
        }),
      };
    });
  });
}
