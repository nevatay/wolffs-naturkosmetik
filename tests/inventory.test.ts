import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../generated/prisma/client";
import { bookBatch, createProduct, getInventory } from "../lib/inventory";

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
