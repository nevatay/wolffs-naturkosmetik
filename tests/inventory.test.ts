import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../generated/prisma/client";
import { bookBatch, createProduct, getInventory, updateProduct } from "../lib/inventory";
import { getMinimumStockSuggestions } from "../lib/minimum-stock";
import type { SalesChannel, PriceType } from "../generated/prisma/client";

const directory = mkdtempSync(join(tmpdir(), "wolffs-test-"));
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

async function product(name: string) {
  const result = await createProduct(db, form({
    name, price: "12,90", minimumStock: "8", allergenInfo: "Duftstoff A, Duftstoff B", allergenStatus: "NOTICE",
  }));
  assert.equal(result.errors, undefined);
  return db.product.findFirstOrThrow({ where: { name } });
}

function batch(productId: number, overrides: Record<string, string> = {}) {
  return form({
    productId: String(productId), producedQuantity: "5",
    manufacturedOn: "2025-02-01", bestBefore: "2028-02-01", ...overrides,
  });
}

test("BR-02: eingebuchte Chargen erhöhen sofort nur den Bestand ihres Produkts", async () => {
  const first = await product("Testprodukt A");
  const second = await product("Testprodukt B");
  const stock = async (id: number) => (await getInventory(db)).find((item) => item.id === id)?.availableStock;
  assert.equal(await stock(first.id), 0);
  assert.equal((await bookBatch(db, batch(first.id))).errors, undefined);
  assert.equal(await stock(first.id), 5);
  assert.equal((await bookBatch(db, batch(first.id, { producedQuantity: "4" }))).errors, undefined);
  assert.equal(await stock(first.id), 9);
  assert.equal(await stock(second.id), 0);

  await db.batch.updateMany({ where: { productId: first.id }, data: { availableQuantity: 1 } });
  assert.equal(await stock(first.id), 2);
});

test("BR-03: Chargen behalten Produkt, Daten und ursprüngliche Menge", async () => {
  const item = await product("Testprodukt C");
  assert.equal(item.priceCents, 1290);
  assert.equal(item.minimumStock, 8);
  assert.equal(item.allergenInfo, "Duftstoff A, Duftstoff B");
  assert.equal((await bookBatch(db, batch(item.id))).errors, undefined);
  assert.equal((await bookBatch(db, batch(item.id, { bestBefore: "2027-01-01" }))).errors, undefined);
  const stored = (await getInventory(db)).find(({ id }) => id === item.id)?.batches;
  assert.equal(stored?.length, 2);
  assert.equal(stored?.[0].bestBefore.toISOString(), "2027-01-01T00:00:00.000Z");
  assert.equal(stored?.[1].bestBefore.toISOString(), "2028-02-01T00:00:00.000Z");
  assert.equal(stored?.[1].manufacturedOn.toISOString(), "2025-02-01T00:00:00.000Z");
  assert.equal(stored?.[1].productId, item.id);
  assert.equal(stored?.[1].producedQuantity, 5);
});

test("BR-03: ungültige Datumsangaben und fehlende Produkte werden abgewiesen", async () => {
  const item = await product("Testprodukt D");
  assert.ok((await bookBatch(db, batch(item.id, { manufacturedOn: "2025-02-30" }))).errors?.manufacturedOn);
  assert.ok((await bookBatch(db, batch(item.id, { bestBefore: "2025-01-01" }))).errors?.bestBefore);
  assert.ok((await bookBatch(db, batch(item.id, { producedQuantity: "0" }))).errors?.producedQuantity);
  assert.ok((await bookBatch(db, batch(2_147_483_647))).errors?.productId);
  assert.equal(await db.batch.count({ where: { productId: item.id } }), 0);
});

test("F-010 · BR-02: zählt bestätigte Stücke aller Kanäle je Produkt und schließt Restposten, Storno und Rücksendung aus", async () => {
  const item = await product("Testprodukt mit Bestellhistorie");
  const other = await product("Anderes Produkt in derselben Bestellung");
  const unused = await product("Testprodukt ohne Bestellhistorie");
  const customer = await db.customer.create({ data: { name: "Testkundin", email: `${randomUUID()}@example.test` } });
  const now = new Date("2026-04-01T10:00:00Z");
  const confirmedAt = new Date("2026-03-16T13:00:00Z");
  const addOrder = (channel: SalesChannel, quantity: number, priceType: PriceType, options: {
    pending?: boolean; reason?: "CANCELLED" | "RETURNED"; otherProduct?: boolean;
  } = {}) => db.order.create({ data: {
    requestId: randomUUID(), customerId: customer.id, channel, orderedAt: confirmedAt,
    status: options.pending ? "PENDING" : "CONFIRMED",
    confirmedAt: options.pending ? null : confirmedAt,
    positions: { create: [
      { productId: item.id, quantity, openQuantity: quantity, priceType, unitPriceCents: 1290 },
      ...(options.otherProduct ? [{ productId: other.id, quantity: 46, openQuantity: 46, priceType, unitPriceCents: 1290 }] : []),
    ] },
    loyaltyExclusion: options.reason ? { create: { reason: options.reason, recordedAt: now } } : undefined,
  } });
  await addOrder("WEBSITE", 5, "B2C", { otherProduct: true });
  await addOrder("INSTAGRAM", 10, "LOYALTY");
  await addOrder("EMAIL", 15, "B2C");
  await addOrder("FAIR", 15, "B2B");
  await addOrder("FAIR", 99, "CLEARANCE");
  await addOrder("INSTAGRAM", 99, "B2C", { pending: true });
  await addOrder("WEBSITE", 99, "B2C", { reason: "CANCELLED" });
  await addOrder("EMAIL", 99, "B2C", { reason: "RETURNED" });

  const { byProduct } = await getMinimumStockSuggestions(db, now);
  assert.deepEqual(byProduct.get(item.id), { ordered: 45, suggested: 7 });
  assert.deepEqual(byProduct.get(other.id), { ordered: 46, suggested: 8 });
  assert.equal(byProduct.has(unused.id), false);
  assert.equal((await db.product.findUniqueOrThrow({ where: { id: item.id } })).minimumStock, 8);

  const update = await updateProduct(db, form({
    productId: String(item.id), name: item.name, price: "12,90",
    minimumStock: "7", allergenInfo: item.allergenInfo, allergenStatus: item.allergenStatus,
  }));
  assert.equal(update.errors, undefined);
  const [inventory] = await getInventory(db, [item.id], now);
  assert.equal(inventory.minimumStock, 7);
  assert.equal(inventory.availableStock, 0);
});

test("F-010 · BR-02: 90 abgeschlossene Berliner Kalendertage mit exakten Grenzen beim Zeitwechsel", async () => {
  const customer = await db.customer.create({ data: { name: "Zeitgrenzen-Test", email: `${randomUUID()}@example.test` } });
  const windows = [
    {
      now: "2026-03-29T12:00:00Z", start: "2025-12-29", through: "2026-03-28",
      first: "2025-12-28T23:00:00.000Z", end: "2026-03-28T23:00:00.000Z",
    },
    {
      now: "2026-10-25T12:00:00Z", start: "2026-07-27", through: "2026-10-24",
      first: "2026-07-26T22:00:00.000Z", end: "2026-10-24T22:00:00.000Z",
    },
    {
      now: "2026-06-27T12:00:00Z", start: "2026-03-29", through: "2026-06-26",
      first: "2026-03-28T23:00:00.000Z", end: "2026-06-26T22:00:00.000Z",
    },
  ];
  for (const window of windows) {
    const item = await product(`Fenster ab ${window.start}`);
    const first = new Date(window.first).getTime();
    const end = new Date(window.end).getTime();
    for (const [timestamp, quantity] of [[first - 1, 100], [first, 2], [end - 1, 5], [end, 100]]) {
      const confirmedAt = new Date(timestamp);
      await db.order.create({ data: {
        requestId: randomUUID(), customerId: customer.id, orderedAt: new Date("2025-12-01T12:00:00Z"),
        confirmedAt, channel: "EMAIL", status: "CONFIRMED",
        positions: { create: { productId: item.id, quantity, openQuantity: quantity, priceType: "B2C", unitPriceCents: 1290 } },
      } });
    }
    const result = await getMinimumStockSuggestions(db, new Date(window.now));
    assert.equal(result.start.toISOString().slice(0, 10), window.start);
    assert.equal(result.through.toISOString().slice(0, 10), window.through);
    assert.deepEqual(result.byProduct.get(item.id), { ordered: 7, suggested: 2 });
  }
});
