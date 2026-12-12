import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import type { PrismaClient } from "../generated/prisma/client";
import { berlinCalendarDate, berlinMidnight } from "../lib/inventory";
import { bookFairSale } from "../lib/fair";
import { confirmLinkedOrder, createConfirmationOrder } from "../lib/instagram";
import { bookPayment, createInvoice } from "../lib/invoices";
import { excludeLoyaltyOrder, loyaltyOverview } from "../lib/loyalty";
import { getMinimumStockSuggestions } from "../lib/minimum-stock";
import { allergenRevision, checkoutRevision } from "../lib/orders";
import { checkTestNotifications } from "../lib/test-notifications";

function form(values: Record<string, string | number>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, String(value));
  return data;
}

export async function populateDemo(db: PrismaClient, now: Date) {
  const today = berlinCalendarDate(now).getTime();
  const day = (offset: number) => new Date(today + offset * 86_400_000);
  const at = (offset: number) => new Date(berlinMidnight(day(offset)).getTime() + 10 * 3_600_000);
  const customer = (name: string, alias: string, reseller = false) => db.customer.create({
    data: { name, email: alias + "@example.invalid", type: reseller ? "RESELLER" : "PRIVATE" },
  });
  const emma = await customer("Emma Test", "emma");
  const mia = await customer("Mia Beispiel", "mia");
  const lea = await customer("Lea Muster", "lea");
  const anna = await customer("Anna Demo", "anna");
  const shop = await customer("Grüne Ecke Demo", "handel", true);
  await db.resellerAgreement.createMany({ data: [
    { customerId: shop.id, minimumQuantity: 10, discountBps: 2000, paymentDays: 30, validFrom: day(-120), validThrough: day(-15) },
    { customerId: shop.id, minimumQuantity: 10, discountBps: 2200, paymentDays: 14, validFrom: day(-14) },
  ] });

  const product = (name: string, priceCents: number, minimumStock: number, allergenInfo = "") =>
    db.product.create({ data: { name, priceCents, minimumStock, allergenInfo,
      allergenStatus: allergenInfo ? "NOTICE" : "NONE" } });
  const cream = await product("Pflegecreme", 1000, 3);
  const soap = await product("Lavendelseife", 990, 5, "Linalool");
  const oil = await product("Rosenöl", 1490, 4);
  const balm = await product("Ringelblumenbalsam", 600, 1);
  const shampoo = await product("Kräutershampoo", 1290, 5);
  const batch = (productId: number, quantity: number, days: number, bookedAt = at(-100), previewStartsAt?: Date) =>
    db.batch.create({ data: {
      productId, producedQuantity: quantity, availableQuantity: quantity, bookedAt,
      manufacturedOn: berlinCalendarDate(bookedAt), bestBefore: day(days), previewStartsAt,
      publicStartsAt: previewStartsAt && new Date(previewStartsAt.getTime() + 86_400_000),
    } });
  await batch(cream.id, 100, 120);
  await batch(soap.id, 40, 120);
  await batch(soap.id, 2, 60);
  await batch(oil.id, 2, 90);
  await batch(shampoo.id, 50, 150);

  async function invoice(orderId: number, date: Date, amount?: string) {
    const created = await createInvoice(db, orderId, new FormData(), () => date);
    assert.ok(!created.errors, JSON.stringify(created.errors));
    if (!amount) return;
    const bill = await db.invoice.findUniqueOrThrow({ where: { orderId } });
    const paid = await bookPayment(db, bill.id, form({
      requestId: randomUUID(), method: "TRANSFER", amount,
      receivedOn: berlinCalendarDate(date).toISOString().slice(0, 10),
    }), () => date);
    assert.ok(!paid.errors, JSON.stringify(paid.errors));
  }

  // Use the ordinary booking paths so that stock, prices and payment history agree.
  async function sale(customerId: number, item: typeof cream, quantity: number, offset: number, amount?: string) {
    const date = at(offset);
    const result = await bookFairSale(db, form({
      customerId, requestId: randomUUID(), ["quantity-" + item.id]: quantity,
      ["handed-over-" + item.id]: quantity, ["offer-" + item.id]: checkoutRevision(item),
    }), () => date);
    assert.ok(result.orderId, JSON.stringify(result.errors));
    await invoice(result.orderId, date, amount);
    return result.orderId;
  }
  // 45 units across 15 completed purchases in the last 90 full calendar days.
  const purchases = [
    [emma, [3, 4, 2, 3, 4, 2]],
    [mia, [4, 2, 3, 4, 2]],
    [lea, [3, 4, 2, 3]],
  ] as const;
  for (const [person, quantities] of purchases) {
    for (const [i, quantity] of quantities.entries()) {
      await sale(person.id, cream, quantity, -80 + i * 14 + person.id, String(quantity * 10));
    }
  }
  await sale(shop.id, shampoo, 10, -20, "103,20");
  const returned = await sale(anna.id, shampoo, 1, -12, "12,90");
  await sale(anna.id, shampoo, 2, -3, "10");
  await sale(anna.id, shampoo, 1, -1);

  async function request(channel: "EMAIL" | "INSTAGRAM", offset: number, confirm: boolean) {
    const token = randomBytes(32).toString("base64url");
    const result = await createConfirmationOrder(db, form({
      customerId: anna.id, [channel === "EMAIL" ? "emailToken" : "instagramToken"]: token,
      ["quantity-" + shampoo.id]: 1,
    }), channel, () => at(offset));
    assert.equal(result.token, token);
    if (!confirm) return;
    const booked = await confirmLinkedOrder(db, token, form({
      ["allergen-revision-" + shampoo.id]: allergenRevision(shampoo),
    }), () => new Date(at(offset).getTime() + 600_000));
    assert.ok(!booked.errors, JSON.stringify(booked.errors));
  }
  await request("INSTAGRAM", -7, true);
  const cancelled = await db.order.findFirstOrThrow({ where: { channel: "INSTAGRAM" } });
  for (const [orderId, reason] of [[returned, "RETURNED"], [cancelled.id, "CANCELLED"]] as const) {
    const result = await excludeLoyaltyOrder(db, form({ orderId, reason }), at(-6));
    assert.ok(!result.errors, JSON.stringify(result.errors));
  }
  await request("EMAIL", -4, false);
  await request("INSTAGRAM", -3, false);
  await request("EMAIL", -1, true);

  const status = await loyaltyOverview(db, now);
  for (const [person, quantities] of purchases) {
    const count = quantities.length;
    const entry = status.find(row => row.customer.id === person.id);
    assert.equal(entry?.count, count);
    assert.equal(entry.active, count === 6);
  }
  const history = await getMinimumStockSuggestions(db, now);
  assert.equal(history.byProduct.get(cream.id)?.suggested, 7);

  // The watcher ignores clearance stock already present at its first run.
  const started = new Date(now.getTime() - 3_600_000);
  await checkTestNotifications(db, started);
  const booked = new Date(now.getTime() - 1_800_000);
  await batch(cream.id, 5, 10, booked);
  await batch(balm.id, 5, 90, booked, booked);
  const result = await checkTestNotifications(db, now);
  assert.equal(result.created, 3);
}
