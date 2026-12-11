import type { PrismaClient } from "../generated/prisma/client";
import { berlinCalendarDate, berlinMidnight } from "./inventory";

export const historyDays = 90;
export const coverageDays = 14;

const dayMs = 86_400_000;
export async function getMinimumStockSuggestions(db: Pick<PrismaClient, "orderPosition">, now: Date) {
  const end = berlinCalendarDate(now);
  const start = new Date(end.getTime() - historyDays * dayMs);
  const quantities = await db.orderPosition.groupBy({
    by: ["productId"],
    where: {
      priceType: { not: "CLEARANCE" },
      order: {
        status: "CONFIRMED",
        confirmedAt: { gte: berlinMidnight(start), lt: berlinMidnight(end) },
        loyaltyExclusion: null,
      },
    },
    _sum: { quantity: true },
  });
  const byProduct = new Map(quantities.map(({ productId, _sum }) => {
    const ordered = _sum.quantity ?? 0;
    return [productId, { ordered, suggested: Math.ceil(ordered * coverageDays / historyDays) }];
  }));
  return { start, through: new Date(end.getTime() - dayMs), byProduct };
}
