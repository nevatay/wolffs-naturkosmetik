import type { CustomerType, PrismaClient, SalesChannel } from "../generated/prisma/client";
import { berlinCalendarDate, berlinMidnight } from "./inventory";
import { invoiceTotal } from "./invoices";
import { salesChannelLabel } from "./sales-channel";

export type BehaviorDays = 30 | 90 | 365;
export type CustomerSort = "name" | "orders" | "recent" | "value";

export const customerTypeLabel = { PRIVATE: "Privatkundin", RESELLER: "Wiederverkäufer" };

export async function getCustomerBehavior(
  db: Pick<PrismaClient, "order">,
  days: BehaviorDays,
  customerType: CustomerType | undefined,
  now = new Date(),
) {
  const through = berlinCalendarDate(now);
  const start = new Date(through);
  start.setUTCDate(start.getUTCDate() - days + 1);
  const orders = await db.order.findMany({
    where: {
      status: "CONFIRMED",
      confirmedAt: { gte: berlinMidnight(start), lte: now },
      loyaltyExclusion: null,
      customer: customerType ? { type: customerType } : undefined,
    },
    select: {
      confirmedAt: true,
      channel: true,
      customer: { select: { id: true, name: true, type: true } },
      invoice: { select: { totalCents: true, payments: { select: { amountCents: true } } } },
      positions: { select: {
        quantity: true, deliveredQuantity: true, unitPriceCents: true,
        product: { select: { id: true, name: true } },
      } },
    },
  });

  const customers = new Map<number, {
    id: number; name: string; type: CustomerType; orders: number; recent: Date; value: bigint;
  }>();
  const products = new Map<number, { id: number; label: string; count: number }>();
  const channels = (Object.keys(salesChannelLabel) as SalesChannel[])
    .map((channel) => ({ channel, label: salesChannelLabel[channel], count: 0 }));
  let orderCount = 0;

  for (const { confirmedAt, channel, customer, invoice, positions } of orders) {
    if (!confirmedAt || !invoice || !positions.length ||
      positions.some(({ quantity, deliveredQuantity }) => quantity !== deliveredQuantity) ||
      invoice.payments.reduce((paid, payment) => paid + payment.amountCents, BigInt(0)) < invoice.totalCents) continue;

    const row = customers.get(customer.id) ?? { ...customer, orders: 0, recent: confirmedAt, value: BigInt(0) };
    row.orders++;
    row.value += invoiceTotal(positions);
    if (confirmedAt > row.recent) row.recent = confirmedAt;
    customers.set(customer.id, row);
    channels.find((entry) => entry.channel === channel)!.count++;
    orderCount++;

    for (const { product, quantity } of positions) {
      const item = products.get(product.id) ?? { id: product.id, label: product.name, count: 0 };
      item.count += quantity;
      products.set(product.id, item);
    }
  }

  const rows = [...customers.values()];
  return {
    start, through, customers: rows, orderCount,
    repeatCustomers: rows.filter(({ orders }) => orders >= 2).length,
    channels,
    products: [...products.values()].sort((a, b) => b.count - a.count ||
      a.label.localeCompare(b.label, "de") || a.id - b.id),
  };
}

type CustomerRow = Awaited<ReturnType<typeof getCustomerBehavior>>["customers"][number];

export function sortCustomers(rows: CustomerRow[], sort: CustomerSort, descending: boolean) {
  const compare = {
    name: (a: CustomerRow, b: CustomerRow) => a.name.localeCompare(b.name, "de"),
    orders: (a: CustomerRow, b: CustomerRow) => a.orders - b.orders,
    recent: (a: CustomerRow, b: CustomerRow) => a.recent.getTime() - b.recent.getTime(),
    value: (a: CustomerRow, b: CustomerRow) => Number(a.value > b.value) - Number(a.value < b.value),
  };
  return [...rows].sort((a, b) => compare[sort](a, b) * (descending ? -1 : 1) ||
    compare.name(a, b) || a.id - b.id);
}
