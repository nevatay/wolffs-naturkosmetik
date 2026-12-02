import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../generated/prisma/client";
import { bookBatch, getInventory } from "../lib/inventory";
import { allergenVersion, submitWebsiteOrder } from "../lib/orders";

const directory = mkdtempSync(join(tmpdir(), "wolffs-orders-"));
const url = "file:" + join(directory, "test.db");
const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });

before(() => {
  execFileSync("node", ["node_modules/prisma/build/index.js", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: url },
  });
});

after(async () => {
  await db.$disconnect();
  rmSync(directory, { recursive: true, force: true });
});

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

function checkout(items: [number, number][], overrides: Record<string, string> = {}) {
  const requestId = randomUUID();
  return form({
    requestId, name: "Testkundin", email: `${requestId}@example.test`,
    ...Object.fromEntries(items.map(([id, quantity]) => [`quantity-${id}`, String(quantity)])),
    ...overrides,
  });
}

async function product(name: string, stock: number, allergenInfo = "") {
  const item = await db.product.create({ data: { name, priceCents: 1290, minimumStock: 2, allergenInfo } });
  if (stock) {
    const result = await bookBatch(db, form({
      productId: String(item.id), producedQuantity: String(stock),
      manufacturedOn: "2025-02-01", bestBefore: "2030-02-01",
    }));
    assert.equal(result.errors, undefined);
  }
  return item;
}

test("BR-01: erforderliche Allergenhinweise müssen in der aktuellen Fassung bestätigt sein", async () => {
  const text = "Duftstoff A\nDuftstoff B";
  const item = await product("Mit Allergenhinweis", 5, text);
  const data = checkout([[item.id, 2]]);
  const key = `allergen-${item.id}`;
  assert.ok((await submitWebsiteOrder(db, data)).errors?.[key]);
  data.set(key, allergenVersion("Früherer Hinweis"));
  assert.ok((await submitWebsiteOrder(db, data)).errors?.[key]);
  assert.equal(await db.order.count({ where: { requestId: String(data.get("requestId")) } }), 0);
  assert.equal(await db.customer.count({ where: { email: String(data.get("email")) } }), 0);
  assert.equal((await getInventory(db, [item.id]))[0].availableStock, 5);

  data.set(key, allergenVersion(text));
  const result = await submitWebsiteOrder(db, data);
  assert.ok(result.order);
  const order = await db.order.findUniqueOrThrow({ where: { id: result.order.id }, include: { positions: true } });
  assert.equal(order.positions[0].confirmedAllergenInfo, text);
});

test("BR-01: Abschicken bestätigt Website-Bestellung und startet die Zahlungsfrist von 48 Stunden", async () => {
  const item = await product("Ohne Allergenhinweis", 5);
  const data = checkout([[item.id, 2]], { email: " TEST@example.test " });
  const start = Date.now();
  const result = await submitWebsiteOrder(db, data);
  assert.ok(result.order);
  const order = await db.order.findUniqueOrThrow({
    where: { id: result.order.id }, include: { customer: true, positions: true },
  });
  assert.equal(order.channel, "WEBSITE");
  assert.equal(order.status, "CONFIRMED");
  assert.equal(order.orderedAt.getTime(), order.confirmedAt.getTime());
  assert.ok(order.confirmedAt.getTime() >= start && order.confirmedAt.getTime() <= Date.now());
  assert.equal(order.paymentDueAt?.getTime(), order.confirmedAt.getTime() + 48 * 60 * 60 * 1000);
  assert.equal(order.customer.type, "PRIVATE");
  assert.equal(order.customer.email, "test@example.test");
  assert.equal(order.positions[0].unitPriceCents, 1290);
  assert.equal(order.positions[0].priceType, "B2C");
  assert.equal(order.positions[0].confirmedAllergenInfo, null);

  await db.product.update({ where: { id: item.id }, data: { priceCents: 1790 } });
  assert.deepEqual((await submitWebsiteOrder(db, data)).order, result.order);
  assert.equal((await getInventory(db, [item.id]))[0].availableStock, 3);

  await db.customer.update({ where: { id: order.customerId }, data: { type: "RESELLER" } });
  const reseller = await submitWebsiteOrder(db, checkout([[item.id, 1]], { email: "test@example.test" }));
  assert.ok(reseller.order);
  assert.equal(reseller.order.paymentDueAt, null);
});

test("BR-02: reserviert nur verfügbare Mengen und zeigt offenen Bedarf bei Teil- und Nullbestand", async () => {
  const full = await product("Ausreichend", 7);
  const partial = await product("Knapp", 2);
  const empty = await product("Leer", 0);
  const result = await submitWebsiteOrder(db, checkout([[full.id, 3], [partial.id, 5], [empty.id, 2]]));
  assert.ok(result.order);
  const inventory = await getInventory(db, [full.id, partial.id, empty.id]);

  for (const [item, available, reserved, open] of [
    [full, 4, 3, 0], [partial, 0, 2, 3], [empty, 0, 0, 2],
  ] as const) {
    const stock = inventory.find(({ id }) => id === item.id);
    assert.ok(stock);
    assert.equal(stock.availableStock, available);
    assert.equal(stock.reservedStock, reserved);
    assert.equal(stock.openDemand, open);
    assert.equal(result.order.positions.find(({ name }) => name === item.name)?.openQuantity, open);
  }
  assert.equal(inventory.find(({ id }) => id === partial.id)?.batches[0].availableQuantity, 2);
  const batch = await bookBatch(db, form({
    productId: String(partial.id), producedQuantity: "4",
    manufacturedOn: "2025-02-01", bestBefore: "2030-02-01",
  }));
  assert.equal(batch.errors, undefined);
  assert.equal((await getInventory(db, [partial.id]))[0].availableStock, 4);
});

test("BR-02: gleichzeitige Bestellungen und Wiederholungen reservieren Stücke nur einmal", async () => {
  const item = await product("Gleichzeitige Käufe", 5);
  const first = checkout([[item.id, 4]]);
  const second = checkout([[item.id, 4]]);
  const [a, b, retry] = await Promise.all([
    submitWebsiteOrder(db, first), submitWebsiteOrder(db, second), submitWebsiteOrder(db, first),
  ]);
  assert.ok(a.order && b.order);
  assert.notEqual(a.order.id, b.order.id);
  assert.deepEqual(retry.order, a.order);
  const [stock] = await getInventory(db, [item.id]);
  assert.equal(stock.availableStock, 0);
  assert.equal(stock.reservedStock, 5);
  assert.equal(stock.openDemand, 3);
});

test("Ungültige, leere oder unbekannte Positionen werden abgewiesen", async () => {
  const item = await product("Eingabeprüfung", 2);
  assert.ok((await submitWebsiteOrder(db, checkout([]))).errors?.products);
  assert.ok((await submitWebsiteOrder(db, checkout([[item.id, -1]]))).errors?.products);
  assert.ok((await submitWebsiteOrder(db, checkout([[2_147_483_647, 1]]))).errors?.products);
  assert.equal((await getInventory(db, [item.id]))[0].availableStock, 2);
});
