import type { PrismaClient } from "../generated/prisma/client";
import { getCompletedPurchases } from "./customer-behavior";
import { clearanceQuantity } from "./inventory";
import { loyaltyOverview } from "./loyalty";
import { clearancePrice } from "./reseller";

export function clearanceSuggestion(
  batch: Parameters<typeof clearanceQuantity>[0] & { daysRemaining: number },
  availableStock: number,
  priceCents: number,
) {
  if (!clearanceQuantity(batch, availableStock) || batch.daysRemaining < 0 || batch.daysRemaining >= 30) return;
  const discount = batch.daysRemaining <= 6 ? 30 : batch.daysRemaining <= 14 ? 20 : 10;
  const price = clearancePrice(priceCents, discount * 100);
  if (price !== undefined) return { discount, price };
}

export async function getSalesRecommendations(
  db: Pick<PrismaClient, "order" | "customer">,
  productId: number,
  now: Date,
) {
  const [{ orders }, loyalty] = await Promise.all([
    getCompletedPurchases(db, 365, "PRIVATE", now, productId),
    loyaltyOverview(db, now),
  ]);
  const active = new Set(loyalty.filter((entry) => entry.active).map(({ customer }) => customer.id));
  const buyers = new Map<number, { id: number; name: string; recent: Date; loyal: boolean }>();
  for (const { customer, confirmedAt } of orders) {
    const previous = buyers.get(customer.id);
    if (!previous || confirmedAt > previous.recent) {
      buyers.set(customer.id, { id: customer.id, name: customer.name, recent: confirmedAt, loyal: active.has(customer.id) });
    }
  }

  return [...buyers.values()].sort((a, b) => Number(b.loyal) - Number(a.loyal) ||
    b.recent.getTime() - a.recent.getTime() || a.name.localeCompare(b.name, "de") || a.id - b.id);
}
