import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../generated/prisma/client";
import { bookBatch, getInventory } from "../lib/inventory";
import { confirmInstagramOrder, createInstagramOrder, findInstagramOrder, saveCustomer } from "../lib/instagram";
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
  assert.ok(order.confirmedAt);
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

test("F-003: Kundendaten lassen sich anlegen und pflegen, E-Mail-Adressen bleiben eindeutig", async () => {
  const email = `${randomUUID()}@example.test`;
  const data = form({ name: "Testkundin", email: email.toUpperCase(), type: "PRIVATE", contactHandle: "@test.kundin" });
  assert.ok((await saveCustomer(db, data)).message);
  const customer = await db.customer.findUniqueOrThrow({ where: { email } });
  assert.equal(customer.contactHandle, "test.kundin");
  assert.ok((await saveCustomer(db, data)).errors?.email);
  data.set("customerId", String(customer.id));
  data.set("name", "Testbetrieb");
  data.set("type", "RESELLER");
  data.set("contactHandle", "");
  assert.ok((await saveCustomer(db, data)).message);
  const updated = await db.customer.findUniqueOrThrow({ where: { email } });
  assert.equal(updated.name, "Testbetrieb");
  assert.equal(updated.type, "RESELLER");
  assert.equal(updated.contactHandle, null);
});

test("BR-01 und BR-02: Instagram reserviert erst nach ausdrücklicher Bestätigung mit gültigem Hinweis", async () => {
  const item = await product("Instagram-Produkt", 5, "Duftstoff");
  const customer = await db.customer.create({ data: { name: "Testkundin", email: `${randomUUID()}@example.test` } });
  const result = await createInstagramOrder(db, form({ customerId: String(customer.id), [`quantity-${item.id}`]: "4" }));
  assert.match(result.token ?? "", /^[A-Za-z0-9_-]{43}$/);
  assert.ok(result.token);
  const token = result.token;
  const pending = await findInstagramOrder(db, token);
  assert.ok(pending);
  assert.equal(pending.channel, "INSTAGRAM");
  assert.equal(pending.status, "PENDING");
  assert.equal(pending.confirmationHash, createHash("sha256").update(token).digest("hex"));
  assert.equal(pending.confirmationExpiresAt?.getTime(), pending.orderedAt.getTime() + 24 * 60 * 60 * 1000);
  assert.equal(pending.confirmedAt, null);
  assert.equal(pending.paymentDueAt, null);
  assert.equal((await getInventory(db, [item.id]))[0].availableStock, 5);
  assert.equal((await getInventory(db, [item.id]))[0].openDemand, 0);
  assert.ok((await confirmInstagramOrder(db, "A".repeat(43), form({}))).errors?.form);

  const key = `allergen-${item.id}`;
  assert.ok((await confirmInstagramOrder(db, token, form({}))).errors?.[key]);
  const stale = form({ [key]: allergenVersion("Duftstoff") });
  await db.product.update({ where: { id: item.id }, data: { allergenInfo: "Duftstoff und Mandelöl" } });
  assert.ok((await confirmInstagramOrder(db, token, stale)).errors?.[key]);
  assert.equal((await findInstagramOrder(db, token))?.status, "PENDING");

  assert.ok((await submitWebsiteOrder(db, checkout([[item.id, 3]], { [key]: allergenVersion("Duftstoff und Mandelöl") }))).order);
  const now = new Date(pending.orderedAt.getTime() + 60_000);
  const confirmation = form({ [key]: allergenVersion("Duftstoff und Mandelöl") });
  const results = await Promise.all([
    confirmInstagramOrder(db, token, confirmation, () => now),
    confirmInstagramOrder(db, token, confirmation, () => new Date(now.getTime() + 1)),
  ]);
  assert.ok(results.every((entry) => entry.message));
  const order = await findInstagramOrder(db, token);
  assert.ok(order?.confirmedAt);
  assert.equal(order.status, "CONFIRMED");
  assert.equal(order.paymentDueAt?.getTime(), order.confirmedAt.getTime() + 48 * 60 * 60 * 1000);
  assert.equal(order.positions[0].openQuantity, 2);
  assert.equal(order.positions[0].confirmedAllergenInfo, "Duftstoff und Mandelöl");
  const [inventory] = await getInventory(db, [item.id]);
  assert.equal(inventory.availableStock, 0);
  assert.equal(inventory.reservedStock, 5);
  assert.equal(inventory.openDemand, 2);
});

test("BR-01: an der 24-Stunden-Grenze läuft der Instagram-Link ab und der Bestand bleibt frei", async () => {
  const item = await product("Verfallene Anfrage", 5);
  const customer = await db.customer.create({ data: {
    name: "Testbetrieb", email: `${randomUUID()}@example.test`, type: "RESELLER",
  } });
  const data = form({ customerId: String(customer.id), [`quantity-${item.id}`]: "2" });
  const result = await createInstagramOrder(db, data);
  assert.ok(result.token && result.expiresAt);
  assert.ok((await confirmInstagramOrder(db, result.token, form({}), () => new Date(result.expiresAt!))).errors?.form);
  assert.equal((await findInstagramOrder(db, result.token))?.status, "PENDING");
  assert.equal((await getInventory(db, [item.id]))[0].availableStock, 5);
  const other = await createInstagramOrder(db, data);
  assert.ok(other.token);
  assert.notEqual(other.token, result.token);
  assert.ok((await confirmInstagramOrder(db, other.token, form({}))).message);
  assert.equal((await findInstagramOrder(db, other.token))?.paymentDueAt, null);
});
