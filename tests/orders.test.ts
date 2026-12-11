import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { promisify } from "node:util";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient, type Prisma } from "../generated/prisma/client";
import { checkTestNotifications } from "../lib/test-notifications";
import { getExpiredRequests } from "../lib/expired-requests";
import { followUpMailto, followUpMessage, instagramProfile } from "../lib/follow-up-message";
import { getCustomerBehavior, sortCustomers } from "../lib/customer-behavior";
import { clearanceSuggestion, getSalesRecommendations } from "../lib/sales-recommendations";
import { getCustomerOrderHistory } from "../lib/customer-orders";
import { bookFairSale } from "../lib/fair";
import { bookDelivery } from "../lib/deliveries";
import { bookBatch, getInventory, updateProduct } from "../lib/inventory";
import { confirmLinkedOrder as submitInstagramConfirmation, createConfirmationOrder, createInstagramOrder as submitInstagramRequest, findConfirmationOrder as findInstagramOrder, saveCustomer } from "../lib/instagram";
import { allergenRevision, allergenVersion, checkoutRevision, previewWebsiteOrder, submitWebsiteOrder as confirmWebsiteOrder } from "../lib/orders";
import { endWebsiteSession, getWebsiteCustomer, issueWebsiteLink, redeemWebsiteLink, revokeWebsiteLink } from "../lib/website-access";
import { bookPayment, createInvoice, invoiceBalance } from "../lib/invoices";
import { excludeLoyaltyOrder, extendLoyalty, hasLoyalty, loyaltyOverview } from "../lib/loyalty";
import { saveAgreement } from "../lib/reseller";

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

const offers = new Map<number, string>();

function checkout(items: [number, number][], overrides: Record<string, string> = {}) {
  const requestId = randomUUID();
  return form({
    requestId, name: "Testkundin", email: `${requestId}@example.test`,
    ...Object.fromEntries(items.flatMap(([id, quantity]) => [
      [`quantity-${id}`, String(quantity)], [`offer-${id}`, offers.get(id) ?? ""],
    ])),
    ...overrides,
  });
}

async function submitWebsiteOrder(database: PrismaClient, data: FormData, clock?: () => Date) {
  if (!data.has("quoteId")) {
    const result = await previewWebsiteOrder(database, data, clock);
    if (!result.preview) return result;
    data.set("quoteId", result.preview.id);
  }
  return confirmWebsiteOrder(database, data, clock);
}

async function product(name: string, stock: number, allergenInfo = "") {
  const item = await db.product.create({ data: {
    name, priceCents: 1290, minimumStock: 2, allergenInfo, allergenStatus: allergenInfo ? "NOTICE" : "NONE",
  } });
  offers.set(item.id, checkoutRevision(item));
  if (stock) {
    const result = await bookBatch(db, form({
      productId: String(item.id), producedQuantity: String(stock),
      manufacturedOn: "2025-02-01", bestBefore: "2030-02-01",
    }));
    assert.equal(result.errors, undefined);
  }
  return item;
}

async function instagramForm(token: string, data = new FormData()) {
  const order = await findInstagramOrder(db, token);
  for (const { product } of order?.positions ?? []) {
    data.set(`allergen-revision-${product.id}`, allergenRevision(product));
  }
  return data;
}

function createInstagramOrder(database: PrismaClient, data: FormData, clock?: () => Date) {
  const request = new FormData();
  for (const [key, value] of data) request.append(key, value);
  request.set("instagramToken", randomBytes(32).toString("base64url"));
  return submitInstagramRequest(database, request, clock);
}

async function confirmInstagramOrder(database: PrismaClient, token: string, data: FormData, clock?: () => Date) {
  return submitInstagramConfirmation(database, token, await instagramForm(token, data), clock);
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

  const repriced = await db.product.update({ where: { id: item.id }, data: { priceCents: 1790 } });
  offers.set(item.id, checkoutRevision(repriced));
  assert.deepEqual((await submitWebsiteOrder(db, data)).order, result.order);
  assert.equal((await getInventory(db, [item.id]))[0].availableStock, 3);

  const second = await submitWebsiteOrder(db, checkout([[item.id, 1]], { email: "test@example.test" }));
  assert.ok(second.order?.paymentDueAt);
  assert.equal((await db.order.findUniqueOrThrow({ where: { id: second.order.id } })).customerId, order.customerId);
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
  const customer = await db.customer.findUniqueOrThrow({ where: { email_websiteGuest: { email, websiteGuest: false } } });
  assert.equal(customer.contactHandle, "test.kundin");
  assert.ok((await saveCustomer(db, data)).errors?.email);
  data.set("customerId", String(customer.id));
  data.set("name", "Testbetrieb");
  data.set("type", "RESELLER");
  data.set("contactHandle", "");
  assert.ok((await saveCustomer(db, data)).message);
  const updated = await db.customer.findUniqueOrThrow({ where: { email_websiteGuest: { email, websiteGuest: false } } });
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
  const updated = await db.product.update({ where: { id: item.id }, data: { allergenInfo: "Duftstoff und Mandelöl" } });
  offers.set(item.id, checkoutRevision(updated));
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

test("BR-01 und BR-04: Instagram behält Kundentyp, Preisart und Zahlungsziel der Anfrage", async () => {
  const item = await product("Kundentypwechsel", 10);
  const requestedAt = new Date("2026-12-10T12:00:00Z");
  const confirmedAt = new Date("2026-12-10T13:00:00Z");
  const cases = [
    { original: "PRIVATE", updated: "RESELLER", days: 2, b2b: false },
    { original: "RESELLER", updated: "PRIVATE", days: null, b2b: false },
    { original: "RESELLER", updated: "PRIVATE", days: 14, b2b: true },
  ] as const;

  for (const { original, updated, days, b2b } of cases) {
    const customer = await db.customer.create({
      data: { name: "Testkonto", email: `${randomUUID()}@example.test`, type: original },
    });
    if (b2b) {
      assert.ok((await saveAgreement(db, form({
        customerId: String(customer.id), minimumQuantity: "1", discount: "10",
        paymentDays: "14", validFrom: "2026-12-10",
      }))).message);
    }

    const request = await createInstagramOrder(db, form({
      customerId: String(customer.id), [`quantity-${item.id}`]: "1",
    }), () => requestedAt);
    assert.ok(request.token);
    const pending = await findInstagramOrder(db, request.token);
    assert.ok(pending);
    assert.equal(pending.instagramCustomerType, original);
    assert.equal(pending.paymentDueAt, null);

    await db.customer.update({ where: { id: customer.id }, data: { type: updated } });
    assert.ok((await confirmInstagramOrder(db, request.token, form({}), () => confirmedAt)).message);
    const order = await findInstagramOrder(db, request.token);
    assert.ok(order);
    assert.equal(order.status, "CONFIRMED");
    assert.equal(order.instagramCustomerType, original);
    assert.deepEqual(order.paymentDueAt, days === null ? null : new Date(confirmedAt.getTime() + days * 86_400_000));
    assert.equal(order.positions[0].priceType, b2b ? "B2B" : "B2C");
    assert.equal(order.positions[0].unitPriceCents, b2b ? 1161 : 1290);
    assert.equal(order.resellerAgreementId, pending.resellerAgreementId);
  }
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

test("F-004 · BR-02 und BR-03: Teillieferung nach MHD, Nachproduktion und vollständiger Lieferverlauf", async () => {
  const item = await product("Lieferung mit mehreren Chargen", 3);
  assert.equal((await bookBatch(db, form({
    productId: String(item.id), producedQuantity: "2",
    manufacturedOn: "2025-02-01", bestBefore: "2029-02-01",
  }))).errors, undefined);
  const [early, late] = (await getInventory(db, [item.id]))[0].batches;
  const checkoutResult = await submitWebsiteOrder(db, checkout([[item.id, 7]]));
  assert.ok(checkoutResult.order);
  const orderId = checkoutResult.order.id;
  const position = await db.orderPosition.findFirstOrThrow({ where: { orderId } });
  const key = `quantity-${position.id}`;
  const stock = async () => {
    const [itemStock] = await getInventory(db, [item.id]);
    return [itemStock.availableStock, itemStock.reservedStock, itemStock.openDemand];
  };
  assert.deepEqual(await stock(), [0, 5, 2]);
  const firstDelivery = form({ requestId: randomUUID(), [key]: "4" });
  assert.equal((await bookDelivery(db, orderId, firstDelivery)).errors, undefined);
  assert.equal((await bookDelivery(db, orderId, firstDelivery)).errors, undefined);
  assert.deepEqual(await stock(), [0, 1, 2]);
  assert.ok((await bookDelivery(db, orderId, form({ requestId: randomUUID(), [key]: "2" }))).errors?.[key]);

  assert.equal((await bookBatch(db, form({
    productId: String(item.id), producedQuantity: "3",
    manufacturedOn: "2025-02-01", bestBefore: "2031-02-01",
  }))).errors, undefined);
  const newest = (await getInventory(db, [item.id]))[0].batches[2];
  assert.equal((await bookDelivery(db, orderId, form({ requestId: randomUUID(), [key]: "3" }))).errors, undefined);
  assert.deepEqual(await stock(), [1, 0, 0]);
  const stored = await db.order.findUniqueOrThrow({
    where: { id: orderId },
    include: { customer: true, positions: true, deliveries: { orderBy: { id: "asc" }, include: { lines: true } } },
  });
  assert.equal(stored.customer.name, "Testkundin");
  assert.equal(stored.positions[0].deliveredQuantity, 7);
  assert.equal(stored.positions[0].openQuantity, 0);
  assert.deepEqual(stored.deliveries.map(({ lines }) =>
    lines.map((line) => [line.positionId, line.batchId, line.quantity]).sort((a, b) => a[1] - b[1])
  ), [
    [[position.id, late.id, 2], [position.id, early.id, 2]],
    [[position.id, late.id, 1], [position.id, newest.id, 2]],
  ]);
  assert.deepEqual((await getInventory(db, [item.id]))[0].batches.map((batch) => batch.availableQuantity), [0, 0, 1]);
  assert.ok((await bookDelivery(db, orderId, form({ requestId: randomUUID(), [key]: "1" }))).errors?.[key]);
});

test("F-004 · BR-02: kanalübergreifende Reservierungen bleiben geschützt und ungültige Buchungen ändern keinen Bestand", async () => {
  const item = await product("Gemeinsamer Lieferbestand", 3);
  const extra = await product("Zweite Lieferposition", 1);
  const website = (await submitWebsiteOrder(db, checkout([[item.id, 3]]))).order!;
  const customerId = (await db.order.findUniqueOrThrow({ where: { id: website.id } })).customerId;
  const { token } = await createInstagramOrder(db, form({
    customerId: String(customerId), [`quantity-${item.id}`]: "2", [`quantity-${extra.id}`]: "1",
  }));
  assert.ok(token);
  const instagram = (await findInstagramOrder(db, token))!;
  const key = `quantity-${instagram.positions.find((line) => line.productId === item.id)!.id}`;
  const extraKey = `quantity-${instagram.positions.find((line) => line.productId === extra.id)!.id}`;
  const data = form({ requestId: randomUUID(), [key]: "1", [extraKey]: "1" });
  assert.ok((await bookDelivery(db, instagram.id, data)).errors?.form);
  assert.equal((await confirmInstagramOrder(db, token, new FormData())).errors, undefined);
  assert.ok((await bookDelivery(db, instagram.id, data)).errors?.[key]);
  assert.equal(await db.delivery.count({ where: { orderId: instagram.id } }), 0);
  assert.equal((await getInventory(db, [extra.id]))[0].batches[0].availableQuantity, 1);

  const websiteLine = await db.orderPosition.findFirstOrThrow({ where: { orderId: website.id } });
  assert.ok((await bookDelivery(db, instagram.id, form({
    requestId: randomUUID(), [`quantity-${websiteLine.id}`]: "1",
  }))).errors?.form);
  assert.equal((await bookDelivery(db, website.id, form({
    requestId: randomUUID(), [`quantity-${websiteLine.id}`]: "3",
  }))).errors, undefined);
  const [stock] = await getInventory(db, [item.id]);
  assert.deepEqual([stock.availableStock, stock.reservedStock, stock.openDemand], [0, 0, 2]);
});

test("F-004 · BR-02: gleichzeitige Lieferungen können freie Stücke nur einmal verwenden", async () => {
  const item = await product("Gleichzeitige Lieferungen", 0);
  const a = (await submitWebsiteOrder(db, checkout([[item.id, 2]]))).order!;
  const b = (await submitWebsiteOrder(db, checkout([[item.id, 2]]))).order!;
  assert.equal((await bookBatch(db, form({
    productId: String(item.id), producedQuantity: "2",
    manufacturedOn: "2025-02-01", bestBefore: "2030-02-01",
  }))).errors, undefined);

  const first = await db.orderPosition.findFirstOrThrow({ where: { orderId: a.id } });
  const second = await db.orderPosition.findFirstOrThrow({ where: { orderId: b.id } });
  const results = await Promise.all([first, second].map((line) => bookDelivery(db, line.orderId, form({
    requestId: randomUUID(), [`quantity-${line.id}`]: "2",
  }))));
  assert.equal(results.filter((result) => result.message).length, 1);
  assert.equal(results.filter((result) => result.errors).length, 1);
  const [stock] = await getInventory(db, [item.id]);
  assert.deepEqual([stock.availableStock, stock.reservedStock, stock.openDemand], [0, 0, 2]);
});

test("BR-02/BR-03: Nach MHD-Ablauf bleiben Reservierungen nur durch haltbare Chargen gedeckt", async () => {
  const item = await product("Liefermengen an der MHD-Grenze", 0);
  const batchData = { productId: String(item.id), manufacturedOn: "2025-02-01" };
  assert.equal((await bookBatch(db, form({
    ...batchData, producedQuantity: "4", bestBefore: "2090-01-04",
  }))).errors, undefined);
  assert.equal((await bookBatch(db, form({
    ...batchData, producedQuantity: "5", bestBefore: "2090-01-05",
  }))).errors, undefined);

  const first = (await submitWebsiteOrder(db, checkout([[item.id, 4]]))).order!;
  const second = (await submitWebsiteOrder(db, checkout([[item.id, 4]]))).order!;
  const a = await db.orderPosition.findFirstOrThrow({ where: { orderId: first.id } });
  const b = await db.orderPosition.findFirstOrThrow({ where: { orderId: second.id } });
  const midnight = new Date("2090-01-04T23:00:00Z");
  const stock = async (now = midnight) => (await getInventory(db, [item.id], now))[0];

  const before = await stock(new Date(midnight.getTime() - 1));
  assert.equal(before.batches[0].expired, false);
  assert.equal(before.availableStock, 1);
  assert.equal(before.reservedStock, 8);

  const expired = await stock();
  const [early, late] = expired.batches;
  assert.equal(early.expired, true);
  assert.equal(early.availableQuantity, 4);
  assert.equal(late.expired, false);
  assert.deepEqual([expired.availableStock, expired.reservedStock, expired.openDemand], [0, 5, 3]);
  assert.deepEqual([...expired.reservations], [[a.id, 4], [b.id, 1]]);

  const newer = `quantity-${b.id}`;
  assert.ok((await bookDelivery(db, second.id, form({
    requestId: randomUUID(), [newer]: "2",
  }), () => midnight)).errors?.[newer]);
  assert.equal((await bookDelivery(db, second.id, form({
    requestId: randomUUID(), [newer]: "1",
  }), () => midnight)).errors, undefined);
  assert.equal((await bookDelivery(db, first.id, form({
    requestId: randomUUID(), [`quantity-${a.id}`]: "4",
  }), () => midnight)).errors, undefined);

  const after = await stock();
  assert.deepEqual([after.availableStock, after.reservedStock, after.openDemand], [0, 0, 3]);
  assert.deepEqual(after.batches.map((batch) => batch.availableQuantity), [4, 0]);
  const allocations = await db.deliveryLine.findMany({ where: { positionId: { in: [a.id, b.id] } } });
  assert.equal(allocations.length, 2);
  assert.ok(allocations.every((line) => line.batchId === late.id));

  assert.equal((await bookBatch(db, form({
    ...batchData, producedQuantity: "2", bestBefore: "2090-01-06",
  }))).errors, undefined);
  const restocked = await stock();
  assert.deepEqual([restocked.availableStock, restocked.reservedStock, restocked.openDemand], [0, 2, 1]);
  assert.equal(restocked.reservations.get(b.id), 2);
});

test("BR-02: Website und Instagram reservieren keine abgelaufenen Chargen", async () => {
  const item = await product("Nur überschrittenes MHD", 0);
  assert.equal((await bookBatch(db, form({
    productId: String(item.id), producedQuantity: "10",
    manufacturedOn: "2020-01-01", bestBefore: "2020-02-01",
  }))).errors, undefined);

  const website = (await submitWebsiteOrder(db, checkout([[item.id, 2]]))).order!;
  assert.equal(website.positions[0].openQuantity, 2);
  const order = await db.order.findUniqueOrThrow({ where: { id: website.id } });
  const { token } = await createInstagramOrder(db, form({
    customerId: String(order.customerId), [`quantity-${item.id}`]: "1",
  }));
  assert.ok(token);
  assert.equal((await confirmInstagramOrder(db, token, new FormData())).errors, undefined);
  assert.equal((await findInstagramOrder(db, token))?.positions[0].openQuantity, 1);
  const [stock] = await getInventory(db, [item.id]);
  assert.deepEqual([stock.availableStock, stock.reservedStock, stock.openDemand], [0, 0, 3]);
  assert.equal(stock.batches[0].availableQuantity, 10);
});

test("BR-04: Grüne Ecke wechselt von 30 auf 14 Tage und erhält zwei Prozentpunkte mehr Rabatt", async () => {
  const customer = await db.customer.create({
    data: { name: "Grüne Ecke", email: `${randomUUID()}@example.test`, type: "RESELLER" },
  });
  const first = await product("B2B Seife", 50);
  const second = await product("B2B Creme", 50);
  const customerId = String(customer.id);
  const oldTerms = { customerId, minimumQuantity: "6", discount: "10", paymentDays: "30", validFrom: "2026-10-01" };
  const newTerms = { ...oldTerms, discount: "12", paymentDays: "14", validFrom: "2026-12-10", validThrough: "2026-12-20" };
  assert.ok((await saveAgreement(db, form(oldTerms))).message);

  const beforeChange = () => new Date("2026-12-09T22:59:59Z");
  const afterChange = () => new Date("2026-12-09T23:00:00Z");
  const items: [number, number][] = [[first.id, 3], [second.id, 3]];
  const placeOrder = async (clock: () => Date, quantities = items, id = customer.id) => {
    const result = await createInstagramOrder(db, form({
      customerId: String(id),
      ...Object.fromEntries(quantities.map(([productId, quantity]) => [`quantity-${productId}`, String(quantity)])),
    }), clock);
    assert.ok(result.token);
    assert.ok((await confirmInstagramOrder(db, result.token, form({}), clock)).message);
    const confirmed = await findInstagramOrder(db, result.token);
    return db.order.findUniqueOrThrow({ where: { id: confirmed!.id }, include: { positions: true, resellerAgreement: true } });
  };
  const assertTerms = (order: Awaited<ReturnType<typeof placeOrder>>, priceType: string, cents: number, days: number | null) => {
    assert.ok(order.positions.every((line) => line.priceType === priceType && line.unitPriceCents === cents));
    assert.equal(order.resellerPaymentDays, days);
    if (days !== null) assert.equal(order.paymentDueAt?.getTime(), order.confirmedAt!.getTime() + days * 86_400_000);
    else assert.equal(order.resellerAgreement, null);
  };

  const oldOrder = await placeOrder(beforeChange);
  assertTerms(oldOrder, "B2B", 1161, 30);
  const instagramItems = form({
    customerId, [`quantity-${first.id}`]: "3", [`quantity-${second.id}`]: "3",
  });
  const earlyRequest = await createInstagramOrder(db, instagramItems, beforeChange);
  assert.ok(earlyRequest.token);
  assert.ok((await confirmInstagramOrder(db, earlyRequest.token, form({}), beforeChange)).message);
  const earlyConfirmed = await findInstagramOrder(db, earlyRequest.token);
  assert.equal(earlyConfirmed?.paymentDueAt?.getTime(), beforeChange().getTime() + 30 * 86_400_000);
  assert.deepEqual(earlyConfirmed?.positions.map((line) => line.unitPriceCents), [1161, 1161]);

  const request = await createInstagramOrder(db, instagramItems, beforeChange);
  assert.ok(request.token);
  const pending = await findInstagramOrder(db, request.token);
  assert.equal(pending?.paymentDueAt, null);
  assert.equal(pending?.resellerPaymentDays, 30);
  assert.ok(pending?.positions.every((line) => line.priceType === "B2B" && line.unitPriceCents === 1161));

  assert.ok((await saveAgreement(db, form(newTerms))).message);
  assertTerms(await placeOrder(beforeChange), "B2B", 1161, 30);
  const belowMinimum = await placeOrder(afterChange, [[first.id, 3], [second.id, 2]]);
  assertTerms(belowMinimum, "B2C", 1290, null);
  assert.equal(belowMinimum.paymentDueAt, null);
  const newOrder = await placeOrder(afterChange);
  assertTerms(newOrder, "B2B", 1135, 14);
  assert.equal(newOrder.resellerAgreement?.discountBps, 1200);
  assertTerms(await placeOrder(() => new Date("2026-12-20T22:59:59Z")), "B2B", 1135, 14);
  assertTerms(await placeOrder(() => new Date("2026-12-20T23:00:00Z")), "B2C", 1290, null);

  const other = await db.customer.create({
    data: { name: "Anderer Testbetrieb", email: `${randomUUID()}@example.test`, type: "RESELLER" },
  });
  assertTerms(await placeOrder(afterChange, items, other.id), "B2C", 1290, null);

  assert.ok((await confirmInstagramOrder(db, request.token, form({}), afterChange)).message);
  const confirmed = await findInstagramOrder(db, request.token);
  assert.equal(confirmed?.paymentDueAt?.getTime(), afterChange().getTime() + 30 * 86_400_000);
  assert.deepEqual(confirmed?.positions.map((line) => line.unitPriceCents), [1161, 1161]);
  assert.equal(confirmed?.resellerAgreementId, oldOrder.resellerAgreementId);

  const storedOld = await db.order.findUniqueOrThrow({
    where: { id: oldOrder.id }, include: { positions: true, resellerAgreement: true },
  });
  assert.deepEqual(storedOld, oldOrder);

  const billedAt = () => new Date("2026-12-22T11:00:00Z");
  for (const [order, cents] of [[oldOrder, 6966], [newOrder, 6810], [confirmed!, 6966]] as const) {
    assert.ok((await createInvoice(db, order.id, form({ dueOn: "2027-01-31" }), billedAt)).message);
    const invoice = await db.invoice.findUniqueOrThrow({ where: { orderId: order.id } });
    assert.equal(invoice.totalCents, BigInt(cents));
    assert.deepEqual(invoice.dueAt, order.paymentDueAt);
    assert.deepEqual(invoice.issuedAt, billedAt());
    assert.equal(invoice.dueByDay, false);
  }

  assert.ok((await createInvoice(db, belowMinimum.id, form({}), billedAt)).errors?.dueOn);
  assert.ok((await createInvoice(db, belowMinimum.id, form({ dueOn: "2026-02-30" }), billedAt)).errors?.dueOn);
  assert.ok((await createInvoice(db, belowMinimum.id, form({ dueOn: "2026-12-23" }), billedAt)).message);
  const manual = await db.invoice.findUniqueOrThrow({ where: { orderId: belowMinimum.id } });
  assert.equal(manual.totalCents, BigInt(6450));
  assert.equal(manual.dueByDay, true);
  assert.equal(invoiceBalance(manual, BigInt(0), new Date("2026-12-23T22:59:59Z")).overdue, false);
  assert.equal(invoiceBalance(manual, BigInt(0), new Date("2026-12-23T23:00:00Z")).overdue, true);
  assert.deepEqual(await findInstagramOrder(db, earlyRequest.token), earlyConfirmed);
});

test("BR-04: Vereinbarungen prüfen Zeitraum, Eingaben, Kundentyp und eindeutiges Startdatum", async () => {
  const customer = await db.customer.create({
    data: { name: "Konditionstest", email: `${randomUUID()}@example.test`, type: "PRIVATE" },
  });
  const fields = {
    customerId: String(customer.id), minimumQuantity: "1", discount: "2,25",
    paymentDays: "0", validFrom: "2026-12-10", validThrough: "2026-12-10",
  };
  assert.ok((await saveAgreement(db, form(fields))).errors?.form);
  await db.customer.update({ where: { id: customer.id }, data: { type: "RESELLER" } });
  for (const [key, input] of Object.entries({
    minimumQuantity: "0", discount: "100,01", paymentDays: "-1", validFrom: "2026-02-30", validThrough: "2026-12-09",
  })) {
    assert.ok((await saveAgreement(db, form({ ...fields, [key]: input }))).errors?.[key], key);
  }
  assert.ok((await saveAgreement(db, form(fields))).message);
  assert.ok((await saveAgreement(db, form(fields))).errors?.validFrom);
  const agreements = await db.resellerAgreement.findMany({ where: { customerId: customer.id } });
  assert.equal(agreements.length, 1);
  assert.equal(agreements[0].discountBps, 225);
});

test("Produktbearbeitung erhält bestätigte Preise, Allergenhinweise und Chargen", async () => {
  const item = await product("Alte Bezeichnung", 10, "Hinweis A");
  const original = await submitWebsiteOrder(db, checkout([[item.id, 12]], {
    [`allergen-${item.id}`]: allergenVersion("Hinweis A"),
  }));
  assert.ok(original.order);
  const oldPosition = await db.orderPosition.findFirstOrThrow({ where: { orderId: original.order.id } });
  assert.equal(oldPosition.openQuantity, 2);
  const websiteOrder = await db.order.findUniqueOrThrow({ where: { id: original.order.id } });
  const request = await createInstagramOrder(db, form({
    customerId: String(websiteOrder.customerId), [`quantity-${item.id}`]: "1",
  }));
  assert.ok(request.token);
  assert.ok((await confirmInstagramOrder(db, request.token, form({
    [`allergen-${item.id}`]: allergenVersion("Hinweis A"),
  }))).message);
  const instagramOrder = await findInstagramOrder(db, request.token);
  assert.ok(instagramOrder);
  const instagramPosition = await db.orderPosition.findFirstOrThrow({ where: { orderId: instagramOrder.id } });

  const changes = {
    productId: String(item.id), name: "Neue Bezeichnung", price: "15,50", minimumStock: "4",
    allergenStatus: "NOTICE", allergenInfo: "Hinweis B",
  };
  assert.ok((await updateProduct(db, form({ ...changes, price: "-1" }))).errors?.price);
  assert.ok((await updateProduct(db, form(changes))).message);
  const [inventory] = await getInventory(db, [item.id]);
  assert.equal(inventory.name, "Neue Bezeichnung");
  assert.equal(inventory.priceCents, 1550);
  assert.equal(inventory.minimumStock, 4);
  assert.equal(inventory.allergenInfo, "Hinweis B");
  assert.equal(inventory.batches[0].producedQuantity, 10);
  assert.deepEqual(await db.orderPosition.findUnique({ where: { id: oldPosition.id } }), oldPosition);
  assert.deepEqual(await db.orderPosition.findUnique({ where: { id: instagramPosition.id } }), instagramPosition);

  const unchanged = await updateProduct(db, form({ ...changes, price: "15.50" }));
  assert.equal(unchanged.message, "Keine Änderungen vorhanden.");
  assert.deepEqual(unchanged.values, {
    name: "Neue Bezeichnung", price: "15,50", minimumStock: "4", allergenStatus: "NOTICE", allergenInfo: "Hinweis B",
  });
});

test("Website verlangt aktuelle Preise und Allergenangaben vor der verbindlichen Bestellung", async () => {
  const item = await product("Web-Prüfung", 10);
  const key = `allergen-${item.id}`;
  const offer = `offer-${item.id}`;
  const data = checkout([[item.id, 2]]);
  const fields = { productId: String(item.id), name: item.name, minimumStock: "2" };
  const update = async (allergenStatus: string, allergenInfo: string, price = "12,90") => {
    const result = await updateProduct(db, form({ ...fields, price, allergenStatus, allergenInfo, confirmAllergenRemoval: "yes" }));
    assert.ok(result.message);
    return db.product.findUniqueOrThrow({ where: { id: item.id } });
  };

  const added = await update("NOTICE", "Hinweis A");
  assert.ok((await submitWebsiteOrder(db, data)).errors?.form);
  data.set(offer, checkoutRevision(added));
  assert.ok((await submitWebsiteOrder(db, data)).errors?.[key]);
  data.set(key, allergenVersion("Hinweis A"));

  const changed = await update("NOTICE", "Hinweis B");
  assert.ok((await submitWebsiteOrder(db, data)).errors?.form);
  data.set(offer, checkoutRevision(changed));
  assert.ok((await submitWebsiteOrder(db, data)).errors?.[key]);
  data.set(key, allergenVersion("Hinweis B"));

  const repriced = await update("NOTICE", "Hinweis B", "14,50");
  assert.ok((await submitWebsiteOrder(db, data)).errors?.form);
  data.set(offer, checkoutRevision(repriced));
  const unconfirmedRemoval = await updateProduct(db, form({ ...fields, price: "14,50", allergenStatus: "NONE", allergenInfo: "" }));
  assert.ok(unconfirmedRemoval.errors?.confirmAllergenRemoval);
  assert.deepEqual(await db.product.findUnique({ where: { id: item.id } }), repriced);

  const unreviewed = await update("UNREVIEWED", "", "14,50");
  assert.ok((await submitWebsiteOrder(db, data)).errors?.form);
  data.set(offer, checkoutRevision(unreviewed));
  assert.ok((await submitWebsiteOrder(db, data)).errors?.[key]);

  const reviewed = await update("NONE", "", "14,50");
  assert.ok((await submitWebsiteOrder(db, data)).errors?.form);
  assert.equal((await getInventory(db, [item.id]))[0].reservedStock, 0);
  data.set(offer, checkoutRevision(reviewed));
  data.delete(key);
  const result = await submitWebsiteOrder(db, data);
  assert.equal(result.order?.positions[0].quantity, 2);
  assert.equal(result.order?.positions[0].unitPriceCents, 1450);
  assert.equal(result.order?.positions[0].confirmedAllergenInfo, null);
});

test("Offene Instagram-Anfragen verlangen aktuelle Allergenangaben und behalten ihren Preis", async () => {
  const item = await product("Instagram-Prüfung", 10);
  const customer = await db.customer.create({ data: { name: "Testkonto", email: `${randomUUID()}@example.test` } });
  const request = await createInstagramOrder(db, form({ customerId: String(customer.id), [`quantity-${item.id}`]: "2" }));
  assert.ok(request.token);
  const token = request.token;
  const key = `allergen-${item.id}`;
  const fields = { productId: String(item.id), name: item.name, price: "16,80", minimumStock: "2" };
  const update = async (allergenStatus: string, allergenInfo: string) => {
    assert.ok((await updateProduct(db, form({ ...fields, allergenStatus, allergenInfo, confirmAllergenRemoval: "yes" }))).message);
  };

  const before = await instagramForm(token);
  await update("NOTICE", "Hinweis A");
  assert.ok((await submitInstagramConfirmation(db, token, before)).errors?.form);
  const oldNotice = await instagramForm(token, form({ [key]: allergenVersion("Hinweis A") }));
  await update("NOTICE", "Hinweis B");
  assert.ok((await submitInstagramConfirmation(db, token, oldNotice)).errors?.form);
  assert.ok((await submitInstagramConfirmation(db, token, await instagramForm(token))).errors?.[key]);

  const reviewedNotice = await instagramForm(token, form({ [key]: allergenVersion("Hinweis B") }));
  await update("NONE", "");
  assert.ok((await submitInstagramConfirmation(db, token, reviewedNotice)).errors?.form);
  await update("UNREVIEWED", "");
  assert.ok((await submitInstagramConfirmation(db, token, await instagramForm(token))).errors?.[key]);
  assert.equal((await getInventory(db, [item.id]))[0].reservedStock, 0);
  await update("NONE", "");
  assert.ok((await submitInstagramConfirmation(db, token, await instagramForm(token))).message);
  const confirmed = await findInstagramOrder(db, token);
  assert.equal(confirmed?.positions[0].unitPriceCents, 1290);
  assert.equal(confirmed?.positions[0].confirmedAllergenInfo, null);
});

test("Website-Gäste bleiben auch bei gleicher E-Mail von B2B-Konditionen und Kundenhistorie getrennt", async () => {
  const customer = await db.customer.create({
    data: { name: "Testkonto Historie", email: `${randomUUID()}@example.test`, type: "RESELLER" },
  });
  const first = await product("Testprodukt Historie A", 5);
  const second = await product("Testprodukt Historie B", 6);
  assert.ok((await saveAgreement(db, form({
    customerId: String(customer.id), minimumQuantity: "1", discount: "10", paymentDays: "14", validFrom: "2026-12-01",
  }))).message);
  const clock = (iso: string) => () => new Date(iso);
  const websiteAt = clock("2026-12-10T00:00:00Z");
  const now = new Date("2026-12-11T00:00:00Z");
  const website = (await submitWebsiteOrder(db, checkout([[first.id, 7], [second.id, 2]], { email: customer.email }), websiteAt)).order;
  assert.ok(website);
  const guestOrder = await db.order.findUniqueOrThrow({ where: { id: website.id }, include: { customer: true } });
  assert.notEqual(guestOrder.customerId, customer.id);
  assert.equal(guestOrder.customer.email, customer.email);
  assert.equal(guestOrder.customer.websiteGuest, true);
  assert.equal(guestOrder.resellerAgreementId, null);
  assert.equal(guestOrder.paymentDueAt?.getTime(), websiteAt().getTime() + 48 * 3_600_000);
  const websiteLine = await db.orderPosition.findFirstOrThrow({ where: { orderId: website.id, productId: first.id } });
  assert.ok((await bookDelivery(db, website.id, form({
    requestId: randomUUID(), [`quantity-${websiteLine.id}`]: "3",
  }), websiteAt)).message);

  async function instagramRequest(at: string) {
    const request = await createInstagramOrder(db, form({
      customerId: String(customer.id), [`quantity-${second.id}`]: "1",
    }), clock(at));
    assert.ok(request.token);
    const order = await findInstagramOrder(db, request.token);
    assert.ok(order);
    return { order, token: request.token };
  }
  const expired = await instagramRequest("2026-12-09T23:59:59Z");
  const delivered = await instagramRequest("2026-12-10T00:00:01Z");
  const confirmedAt = clock("2026-12-10T01:00:00Z");
  assert.ok((await confirmInstagramOrder(db, delivered.token, form({}), confirmedAt)).message);
  assert.ok((await bookDelivery(db, delivered.order.id, form({
    requestId: randomUUID(), [`quantity-${delivered.order.positions[0].id}`]: "1",
  }), confirmedAt)).message);
  const pending = await instagramRequest("2026-12-10T23:00:00Z");
  const tiedOrder = (await submitWebsiteOrder(db, checkout([[second.id, 1]], { email: customer.email }),
    clock("2026-12-10T23:00:00Z"))).order;
  assert.ok(tiedOrder);

  const other = (await submitWebsiteOrder(db, checkout([[first.id, 1]]), websiteAt)).order;
  assert.ok(other);
  const history = await getCustomerOrderHistory(db, customer.id, now);
  assert.deepEqual(history.map(({ id }) => id), [pending.order.id, delivered.order.id, expired.order.id]);
  assert.deepEqual(history.map(({ channel, orderStatus, deliveryStatus }) => [channel, orderStatus, deliveryStatus]), [
    ["INSTAGRAM", "Wartet auf Bestätigung", "Noch nicht freigegeben"],
    ["INSTAGRAM", "Bestätigt", "Vollständig geliefert"],
    ["INSTAGRAM", "Link abgelaufen", "Noch nicht freigegeben"],
  ]);
  assert.equal(history[0].positions[0].openDemand, null);
  assert.equal(history[1].positions[0].remaining, 0);
  assert.deepEqual(history[1].confirmedAt, confirmedAt());
  assert.equal(history[1].resellerPaymentDays, 14);
  const guestHistory = await getCustomerOrderHistory(db, guestOrder.customerId, now);
  assert.deepEqual(guestHistory.map(({ id }) => id), [tiedOrder.id, website.id]);
  assert.equal(guestHistory[1].deliveryStatus, "Teilweise geliefert");
  assert.deepEqual(guestHistory[1].orderedAt, websiteAt());
  assert.equal(guestHistory[1].resellerPaymentDays, null);
  assert.deepEqual(guestHistory[1].positions.map((line) => ({
    name: line.product.name, quantity: line.quantity, delivered: line.deliveredQuantity,
    remaining: line.remaining, open: line.openDemand, cents: line.unitPriceCents, type: line.priceType,
  })), [
    { name: first.name, quantity: 7, delivered: 3, remaining: 4, open: 2, cents: 1290, type: "B2C" },
    { name: second.name, quantity: 2, delivered: 0, remaining: 2, open: 0, cents: 1290, type: "B2C" },
  ]);

  await db.product.update({ where: { id: first.id }, data: { priceCents: 1590 } });
  for (const type of ["PRIVATE", "RESELLER"] as const) {
    await db.customer.update({ where: { id: customer.id }, data: { type } });
    assert.deepEqual(await getCustomerOrderHistory(db, customer.id, now), history);
  }
  assert.deepEqual(await getCustomerOrderHistory(db, guestOrder.customerId, now), guestHistory);
  assert.ok((await saveCustomer(db, form({
    customerId: String(guestOrder.customerId), name: guestOrder.customer.name, email: customer.email, type: "RESELLER",
  }))).errors?.form);
  const otherOrder = await db.order.findUniqueOrThrow({ where: { id: other.id } });
  assert.deepEqual((await getCustomerOrderHistory(db, otherOrder.customerId, now)).map(({ id }) => id), [other.id]);
});

test("F-006 · BR-01: Rechnung übernimmt 48 Stunden ab verbindlicher Bestätigung über den Sommerzeitwechsel", async () => {
  const item = await product("Rechnung Sommerzeit", 10);
  const customer = await db.customer.create({
    data: { name: "Testkundin Rechnung", email: `${randomUUID()}@example.test` },
  });
  const request = await createInstagramOrder(db, form({
    customerId: String(customer.id), [`quantity-${item.id}`]: "2",
  }), () => new Date("2026-03-28T15:00:00Z"));
  assert.ok(request.token);
  const pending = await findInstagramOrder(db, request.token);
  assert.ok(pending);
  assert.ok((await createInvoice(db, pending.id, form({}))).errors?.form);
  assert.equal(await db.invoice.count({ where: { orderId: pending.id } }), 0);

  const confirmedAt = () => new Date("2026-03-28T22:00:00Z");
  assert.ok((await confirmInstagramOrder(db, request.token, form({}), confirmedAt)).message);
  const website = await submitWebsiteOrder(db, checkout([[item.id, 2]]), confirmedAt);
  assert.ok(website.order);
  const delivery = await bookDelivery(db, pending.id, form({
    requestId: randomUUID(), [`quantity-${pending.positions[0].id}`]: "1",
  }), confirmedAt);
  assert.ok(delivery.message);

  const issuedAt = () => new Date("2026-03-31T12:00:00Z");
  for (const orderId of [pending.id, website.order.id]) {
    const attempts = await Promise.all([
      createInvoice(db, orderId, form({}), issuedAt),
      createInvoice(db, orderId, form({}), issuedAt),
    ]);
    assert.ok(attempts.every((result) => result.message));
    assert.equal(await db.invoice.count({ where: { orderId } }), 1);
    const invoice = await db.invoice.findUniqueOrThrow({ where: { orderId } });
    assert.deepEqual(invoice.issuedAt, issuedAt());
    assert.equal(invoice.dueAt.toISOString(), "2026-03-30T22:00:00.000Z");
    assert.equal(invoice.totalCents, BigInt(2580));
    assert.equal(invoiceBalance(invoice, BigInt(0), invoice.dueAt).overdue, false);
    assert.equal(invoiceBalance(invoice, BigInt(0), issuedAt()).overdue, true);
  }
});

test("F-006 · Teilzahlungen, späte Zahlung und gleichzeitige Buchungen", async () => {
  const item = await product("Rechnung Teilzahlung", 3);
  const checkoutResult = await submitWebsiteOrder(db, checkout([[item.id, 2]]), () => new Date("2026-12-01T10:00:00Z"));
  assert.ok(checkoutResult.order);
  const orderId = checkoutResult.order.id;
  const now = () => new Date("2026-12-10T12:00:00Z");
  assert.ok((await createInvoice(db, orderId, form({}), now)).message);
  const invoice = await db.invoice.findUniqueOrThrow({ where: { orderId } });
  const { id: invoiceId } = invoice;
  const valid = { requestId: randomUUID(), receivedOn: "2026-12-09", amount: "5,01", method: "TRANSFER" };
  const submit = (values: Record<string, string>) => bookPayment(db, invoiceId, form({ ...valid, ...values }), now);
  const payments = () => db.payment.findMany({ where: { invoiceId }, orderBy: { id: "asc" } });

  assert.equal(invoiceBalance(invoice, BigInt(0), now()).status, "offen");
  for (const amount of ["0", "-1", "1.001", "1e1", "25,81"]) {
    assert.ok((await submit({ amount })).errors?.amount, amount);
  }
  assert.ok((await submit({ receivedOn: "2026-12-11" })).errors?.receivedOn);
  assert.ok((await submit({ receivedOn: "2026-11-31" })).errors?.receivedOn);
  assert.ok((await submit({ method: "toString" })).errors?.method);
  assert.ok((await submit({ requestId: "" })).errors?.form);
  assert.equal((await payments()).length, 0);

  assert.ok((await submit({})).message);
  assert.ok((await submit({})).message);
  const [partial] = await payments();
  assert.equal((await payments()).length, 1);
  assert.equal(partial.method, "TRANSFER");
  assert.equal(partial.receivedOn.toISOString(), "2026-12-09T00:00:00.000Z");
  assert.deepEqual(invoiceBalance(invoice, partial.amountCents, now()), {
    remainingCents: BigInt(2079), status: "teilweise bezahlt", overdue: true,
  });

  const attempts = await Promise.all([
    submit({ requestId: randomUUID(), amount: "20.79", method: "CASH" }),
    submit({ requestId: randomUUID(), amount: "20.79", method: "CASH" }),
  ]);
  assert.equal(attempts.filter((result) => result.message).length, 1);
  assert.equal(attempts.filter((result) => result.errors?.amount).length, 1);
  const booked = await payments();
  assert.equal(booked.length, 2);
  assert.equal(booked[1].method, "CASH");
  assert.deepEqual(invoiceBalance(invoice, booked[0].amountCents + booked[1].amountCents, now()), {
    remainingCents: BigInt(0), status: "bezahlt", overdue: false,
  });
  assert.equal(await db.delivery.count({ where: { orderId } }), 0);
});

test("F-006 · Eine Rechnung über 0 Euro ist ohne Zahlungsbuchung beglichen", async () => {
  const item = await product("Rechnung ohne Zahlbetrag", 1);
  await db.product.update({ where: { id: item.id }, data: { priceCents: 0 } });
  offers.set(item.id, checkoutRevision({ ...item, priceCents: 0 }));
  const result = await submitWebsiteOrder(db, checkout([[item.id, 1]]));
  assert.ok(result.order);
  assert.ok((await createInvoice(db, result.order.id, form({}))).message);
  const invoice = await db.invoice.findUniqueOrThrow({ where: { orderId: result.order.id } });
  assert.deepEqual(invoiceBalance(invoice, BigInt(0)), {
    remainingCents: BigInt(0), status: "bezahlt", overdue: false,
  });
});

test("F-006 · Dezimalkomma und Dezimalpunkt ergeben denselben Centbetrag", async () => {
  const item = await product("Rechnung Dezimalbeträge", 20);
  const result = await submitWebsiteOrder(db, checkout([[item.id, 20]]));
  assert.ok(result.order);
  assert.ok((await createInvoice(db, result.order.id, form({}))).message);
  const invoice = await db.invoice.findUniqueOrThrow({ where: { orderId: result.order.id } });
  const now = () => new Date("2026-12-10T12:00:00Z");
  const submit = (amount: string) => bookPayment(db, invoice.id, form({
    requestId: randomUUID(), receivedOn: "2026-12-10", amount, method: "TRANSFER",
  }), now);

  assert.ok((await submit("100,50")).message);
  assert.ok((await submit("100.50")).message);
  const payments = await db.payment.findMany({ where: { invoiceId: invoice.id } });
  assert.deepEqual(payments.map(({ amountCents }) => amountCents), [BigInt(10050), BigInt(10050)]);
  assert.match((await submit("57,01")).errors?.amount ?? "", /offenen Rechnungsbetrag von 57,00\s€/);
  assert.ok((await submit("57,00")).message);
});

test("F-007 · BR-01, BR-02: E-Mail reserviert erst nach fristgerechter Bestätigung des aktuellen Hinweises", async () => {
  const item = await product("E-Mail-Artikel", 4, "Hinweis für E-Mail");
  const customer = await db.customer.create({ data: { name: "E-Mail-Test", email: "f007-email@example.test" } });
  const start = new Date("2026-03-28T13:00:00Z");
  const data = form({
    customerId: String(customer.id), emailToken: randomBytes(32).toString("base64url"), [`quantity-${item.id}`]: "6",
  });
  const request = await createConfirmationOrder(db, data, "EMAIL", () => start);
  assert.ok(request.token);
  assert.equal(request.expiresAt, "2026-03-29T13:00:00.000Z");
  assert.deepEqual(await createConfirmationOrder(db, data, "EMAIL", () => start), request);
  assert.equal(await db.order.count({ where: { customerId: customer.id } }), 1);
  assert.equal((await getInventory(db, [item.id], start))[0].availableStock, 4);
  const website = await submitWebsiteOrder(db, checkout([[item.id, 1]], {
    [`allergen-${item.id}`]: allergenVersion(item.allergenInfo),
  }), () => start);
  assert.ok(website.order);
  const confirmedAt = new Date("2026-03-29T12:00:00Z");
  const confirmation = await instagramForm(request.token);
  assert.ok((await submitInstagramConfirmation(db, request.token, confirmation, () => confirmedAt)).errors);
  confirmation.set(`allergen-${item.id}`, allergenVersion(item.allergenInfo));
  assert.equal((await submitInstagramConfirmation(db, request.token, confirmation, () => confirmedAt)).message, "Bestellung bestätigt.");
  assert.equal((await submitInstagramConfirmation(db, request.token, confirmation, () => confirmedAt)).message, "Bestellung bestätigt.");
  const confirmed = await findInstagramOrder(db, request.token);
  assert.equal(confirmed?.channel, "EMAIL");
  assert.equal(confirmed?.paymentDueAt?.toISOString(), "2026-03-31T12:00:00.000Z");
  assert.equal(confirmed?.positions[0].openQuantity, 3);
  assert.equal(confirmed?.positions[0].confirmedAllergenInfo, item.allergenInfo);
  const [inventory] = await getInventory(db, [item.id], confirmedAt);
  assert.equal(inventory.availableStock, 0);
  assert.equal(inventory.reservedStock, 4);

  data.set("emailToken", randomBytes(32).toString("base64url"));
  const expired = await createConfirmationOrder(db, data, "EMAIL", () => start);
  assert.ok(expired.token);
  assert.ok((await submitInstagramConfirmation(db, expired.token, confirmation, () => new Date(expired.expiresAt!))).errors);
  assert.equal((await findInstagramOrder(db, expired.token))?.status, "PENDING");
});

function fairForm(customerId: number, item: { id: number; allergenStatus: string; allergenInfo: string; priceCents: number },
  ordered: number, handedOver: number) {
  return form({
    requestId: randomUUID(), customerId: String(customerId), [`quantity-${item.id}`]: String(ordered),
    [`handed-over-${item.id}`]: String(handedOver), [`offer-${item.id}`]: checkoutRevision(item),
  });
}

test("F-007 · BR-02, BR-03: Messe schützt Reservierungen, bucht FEFO und zeigt verbindliche Fehlmengen", async () => {
  const item = await product("Messe-Artikel", 5);
  for (const [bestBefore, producedQuantity] of [["2025-03-01", 8], ["2028-03-01", 2]] as const) {
    assert.equal((await bookBatch(db, form({
      productId: String(item.id), producedQuantity: String(producedQuantity),
      manufacturedOn: "2025-02-01", bestBefore,
    }))).errors, undefined);
  }
  const customer = await db.customer.create({ data: { name: "Messe-Test", email: "f007-fair@example.test" } });
  const clock = () => new Date("2026-12-10T12:00:00Z");
  const existing = await submitWebsiteOrder(db, checkout([[item.id, 3]]), clock);
  assert.ok(existing.order);
  const data = fairForm(customer.id, item, 6, 5);
  assert.ok((await bookFairSale(db, data, clock)).errors?.[`handed-over-${item.id}`]);
  assert.equal(await db.order.count({ where: { customerId: customer.id } }), 0);
  data.set(`handed-over-${item.id}`, "3");
  const [sale, replay] = await Promise.all([bookFairSale(db, data, clock), bookFairSale(db, data, clock)]);
  assert.ok(sale.orderId);
  assert.deepEqual(replay, sale);
  assert.deepEqual(sale.lines, [{ productId: item.id, name: item.name, delivered: 3, reserved: 1, open: 2, unitPriceCents: 1290 }]);
  const order = await db.order.findUniqueOrThrow({
    where: { id: sale.orderId },
    include: { deliveries: { include: { lines: { include: { batch: true }, orderBy: { batch: { bestBefore: "asc" } } } } } },
  });
  assert.equal(order.channel, "FAIR");
  assert.equal(order.deliveries.length, 1);
  assert.deepEqual(order.deliveries[0].lines.map((line) => [line.batch.bestBefore.toISOString().slice(0, 10), line.quantity]),
    [["2028-03-01", 2], ["2030-02-01", 1]]);
  const [inventory] = await getInventory(db, [item.id], clock());
  assert.equal(inventory.reservedStock, 4);
  assert.equal(inventory.availableStock, 0);
  assert.equal(inventory.batches[0].availableQuantity, 8);
  assert.equal(inventory.reservations.get((await db.orderPosition.findFirstOrThrow({ where: { orderId: existing.order.id } })).id), 3);
});

test("F-007 · BR-02: parallele Buchungen mit unterschiedlichen IDs können dasselbe Stück nur einmal übergeben", async () => {
  const item = await product("Letztes Messestück", 1);
  const customer = await db.customer.create({ data: { name: "Messe parallel", email: "f007-parallel@example.test" } });
  const results = await Promise.all([
    bookFairSale(db, fairForm(customer.id, item, 1, 1)),
    bookFairSale(db, fairForm(customer.id, item, 1, 1)),
  ]);
  assert.equal(results.filter((result) => result.orderId).length, 1);
  assert.equal(results.filter((result) => result.errors?.[`handed-over-${item.id}`]).length, 1);
  assert.equal(await db.delivery.count({ where: { order: { customerId: customer.id } } }), 1);
  assert.equal((await db.batch.findFirstOrThrow({ where: { productId: item.id } })).availableQuantity, 0);
});

test("F-007 · BR-01, BR-04: Messe dokumentiert Allergene und beide Kanäle behalten die vereinbarten Preise und Fristen", async () => {
  const first = await product("Messe mit Hinweis", 12, "Aktueller Hinweis");
  const second = await product("Zweiter B2B-Artikel F-007", 12);
  const customer = await db.customer.create({
    data: { name: "F-007 Wiederverkauf", email: "f007-b2b@example.test", type: "RESELLER" },
  });
  const start = () => new Date("2026-12-10T12:00:00Z");
  const agreement = await db.resellerAgreement.create({ data: {
    customerId: customer.id, minimumQuantity: 4, discountBps: 1000, paymentDays: 14, validFrom: new Date("2026-12-01"),
  } });
  const data = fairForm(customer.id, first, 2, 2);
  data.set(`quantity-${second.id}`, "2");
  data.set(`offer-${second.id}`, checkoutRevision(second));
  assert.ok((await bookFairSale(db, data, start)).errors?.[`allergen-${first.id}`]);
  data.set(`allergen-${first.id}`, allergenVersion(first.allergenInfo));
  const fair = await bookFairSale(db, data, start);
  assert.ok(fair.orderId);
  assert.ok(fair.lines?.every((line) => line.unitPriceCents === 1161));

  data.set("requestId", randomUUID());
  data.delete(`quantity-${second.id}`);
  const small = await bookFairSale(db, data, start);
  assert.equal(small.lines?.[0].unitPriceCents, 1290);
  const request = await createConfirmationOrder(db, form({
    customerId: String(customer.id), emailToken: randomBytes(32).toString("base64url"),
    [`quantity-${first.id}`]: "2", [`quantity-${second.id}`]: "2",
  }), "EMAIL", start);
  assert.ok(request.token);
  await db.resellerAgreement.create({ data: {
    customerId: customer.id, minimumQuantity: 4, discountBps: 2000, paymentDays: 7, validFrom: new Date("2026-12-11"),
  } });
  await db.product.update({ where: { id: first.id }, data: { priceCents: 1500 } });
  const confirmation = await instagramForm(request.token, form({ [`allergen-${first.id}`]: allergenVersion(first.allergenInfo) }));
  assert.ok((await submitInstagramConfirmation(db, request.token, confirmation, () => new Date("2026-12-11T08:00:00Z"))).message);
  const email = await findInstagramOrder(db, request.token);
  assert.equal(email?.resellerAgreementId, agreement.id);
  assert.ok(email?.positions.every((line) => line.unitPriceCents === 1161 && line.priceType === "B2B"));
  assert.equal(email?.paymentDueAt?.toISOString(), "2026-12-25T08:00:00.000Z");
  const saved = await db.order.findUniqueOrThrow({ where: { id: fair.orderId }, include: { positions: true } });
  assert.equal(saved.paymentDueAt?.toISOString(), "2026-12-24T12:00:00.000Z");
  assert.equal(saved.positions.find((line) => line.productId === first.id)?.confirmedAllergenInfo, first.allergenInfo);
});

function clearanceForm(customerId: number, item: Parameters<typeof fairForm>[1], batch: { id: number; bestBefore: Date }, quantity: number) {
  const data = fairForm(customerId, item, quantity, quantity);
  data.set("batchId", String(batch.id));
  data.set("confirmMhd", batch.bestBefore.toISOString().slice(0, 10));
  data.set("discount", "12,50");
  return data;
}

async function clearanceBatch(productId: number, date: string, quantity: number) {
  return db.batch.create({ data: {
    productId, bestBefore: new Date(date), manufacturedOn: new Date("2025-02-01"),
    producedQuantity: quantity, availableQuantity: quantity,
  } });
}

test("F-008 · BR-03: 29 statt 30 Tage, MHD-Tag und Berliner Tageswechsel", async () => {
  const item = await product("Restposten MHD", 0);
  const customer = await db.customer.create({ data: { name: "MHD-Test", email: "f008-mhd@example.test" } });
  const expired = await clearanceBatch(item.id, "2026-07-09", 4);
  const today = await clearanceBatch(item.id, "2026-07-10", 2);
  const day29 = await clearanceBatch(item.id, "2026-08-08", 2);
  const day30 = await clearanceBatch(item.id, "2026-08-09", 2);
  const beforeMidnight = () => new Date("2026-07-10T21:59:59Z");
  const afterMidnight = () => new Date("2026-07-10T22:00:00Z");
  const [inventory] = await getInventory(db, [item.id], beforeMidnight());
  assert.deepEqual(inventory.batches.map(({ daysRemaining, clearanceCandidate }) => [daysRemaining, clearanceCandidate]),
    [[-1, false], [0, true], [29, true], [30, false]]);
  for (const batch of [expired, day30]) {
    assert.ok((await bookFairSale(db, clearanceForm(customer.id, item, batch, 1), beforeMidnight, true)).errors?.form);
  }
  assert.ok((await bookFairSale(db, clearanceForm(customer.id, item, today, 1), beforeMidnight, true)).orderId);
  assert.ok((await bookFairSale(db, clearanceForm(customer.id, item, today, 1), afterMidnight, true)).errors?.form);
  assert.ok((await bookFairSale(db, clearanceForm(customer.id, item, day30, 1), afterMidnight, true)).orderId);
  assert.equal((await db.batch.findUniqueOrThrow({ where: { id: expired.id } })).availableQuantity, 4);
  assert.equal((await db.batch.findUniqueOrThrow({ where: { id: day29.id } })).availableQuantity, 2);
});

test("F-008 · BR-02, BR-03: bestehende Reservierung bleibt bei parallelen Restpostenverkäufen gedeckt", async () => {
  const item = await product("Restposten Reservierung", 0);
  const earlier = await clearanceBatch(item.id, "2026-12-11", 1);
  const actual = await clearanceBatch(item.id, "2026-12-12", 8);
  const customer = await db.customer.create({ data: { name: "Restposten-Test", email: "f008-stock@example.test" } });
  const clock = () => new Date("2026-12-10T12:00:00Z");
  const existing = await submitWebsiteOrder(db, checkout([[item.id, 6]]), clock);
  assert.ok(existing.order);
  const data = clearanceForm(customer.id, item, actual, 4);
  assert.match((await bookFairSale(db, data, clock, true)).errors?.[`quantity-${item.id}`] ?? "", /höchstens 3/);
  data.set(`quantity-${item.id}`, "3");
  const competing = clearanceForm(customer.id, item, actual, 3);
  const results = await Promise.all([data, competing].map((form) => bookFairSale(db, form, clock, true)));
  assert.equal(results.filter(({ orderId }) => orderId).length, 1);
  const index = results.findIndex(({ orderId }) => orderId);
  const winner = results[index];
  assert.deepEqual(await bookFairSale(db, [data, competing][index], clock, true), winner);
  assert.match((await bookFairSale(db, clearanceForm(customer.id, item, actual, 1), clock, true)).errors?.[`quantity-${item.id}`] ?? "", /höchstens 0/);
  const order = await db.order.findUniqueOrThrow({
    where: { id: winner.orderId }, include: { deliveries: { include: { lines: true } }, positions: true },
  });
  assert.equal(order.customerId, customer.id);
  assert.equal(order.deliveries.length, 1);
  assert.deepEqual(order.deliveries[0].lines.map((line) => [line.positionId, line.batchId, line.quantity]),
    [[order.positions[0].id, actual.id, 3]]);
  const [inventory] = await getInventory(db, [item.id], clock());
  assert.deepEqual(inventory.batches.map((batch) => [batch.id, batch.availableQuantity]), [[earlier.id, 1], [actual.id, 5]]);
  assert.equal(inventory.reservedStock, 6);
  assert.equal(inventory.availableStock, 0);
  const existingPosition = await db.orderPosition.findFirstOrThrow({ where: { orderId: existing.order.id } });
  assert.equal(inventory.reservations.get(existingPosition.id), 6);
  assert.equal(inventory.openDemand, 0);
});

test("F-008 · BR-01, BR-03, BR-04: MHD und Allergene bestätigen, Sonderpreis und Rechnung bleiben stabil", async () => {
  const item = await product("Restposten Preis", 0, "Testhinweis");
  const batch = await clearanceBatch(item.id, "2026-12-15", 2);
  const other = await product("Anderes Produkt", 0);
  const foreign = await clearanceBatch(other.id, "2026-12-12", 2);
  const customer = await db.customer.create({ data: { name: "Preis-Test", email: "f008-price@example.test" } });
  const reseller = await db.customer.create({ data: { name: "B2B-Test", email: "f008-b2b@example.test", type: "RESELLER" } });
  const clock = () => new Date("2026-12-10T12:00:00Z");
  assert.ok((await bookFairSale(db, clearanceForm(reseller.id, item, batch, 1), clock, true)).errors?.customerId);
  assert.ok((await bookFairSale(db, clearanceForm(customer.id, item, foreign, 1), clock, true)).errors?.form);
  assert.match((await bookFairSale(db, clearanceForm(customer.id, item, batch, 3), clock, true)).errors?.[`quantity-${item.id}`] ?? "", /höchstens 2/);
  const data = clearanceForm(customer.id, item, batch, 2);
  data.delete("confirmMhd");
  const missing = await bookFairSale(db, data, clock, true);
  assert.ok(missing.errors?.confirmMhd);
  assert.ok(missing.errors?.[`allergen-${item.id}`]);
  data.set("confirmMhd", "2026-12-15");
  data.set(`allergen-${item.id}`, allergenVersion(item.allergenInfo));
  for (const discount of ["0", "100", "-1", "99,99", "0,01", "12,501"]) {
    data.set("discount", discount);
    assert.ok((await bookFairSale(db, data, clock, true)).errors?.discount);
  }
  data.set("discount", "12,50");
  const updated = await db.product.update({ where: { id: item.id }, data: { priceCents: 1300 } });
  assert.ok((await bookFairSale(db, data, clock, true)).errors?.form);
  data.set(`offer-${item.id}`, checkoutRevision(updated));
  const result = await bookFairSale(db, data, clock, true);
  assert.ok(result.orderId);
  assert.equal(result.lines?.[0].unitPriceCents, 1138);
  await db.product.update({ where: { id: item.id }, data: { priceCents: 1500 } });
  assert.deepEqual(await bookFairSale(db, data, clock, true), result);
  const position = await db.orderPosition.findFirstOrThrow({ where: { orderId: result.orderId } });
  assert.equal(position.priceType, "CLEARANCE");
  assert.equal(position.confirmedAllergenInfo, item.allergenInfo);
  assert.equal(position.deliveredQuantity, 2);
  assert.equal(position.openQuantity, 0);
  await createInvoice(db, result.orderId, new FormData(), clock);
  const invoice = await db.invoice.findUniqueOrThrow({ where: { orderId: result.orderId } });
  assert.equal(invoice.totalCents, BigInt(2276));
  assert.equal(invoice.dueAt.toISOString(), "2026-12-12T12:00:00.000Z");
});

const loyaltyDay = 86_400_000;
const loyaltyNow = new Date("2026-06-15T10:00:00Z");
const loyaltyAt = (days: number, milliseconds = 0) => new Date(loyaltyNow.getTime() + days * loyaltyDay + milliseconds);

async function loyaltyCustomer(type: "PRIVATE" | "RESELLER" = "PRIVATE") {
  return db.customer.create({ data: { name: "Treue-Testkundin", email: `${randomUUID()}@example.test`, type } });
}

async function loyaltyOrder(customerId: number, productId: number, confirmedAt: Date, options: {
  incomplete?: boolean; partialPayment?: boolean; pending?: boolean; channel?: "WEBSITE" | "EMAIL" | "FAIR";
} = {}) {
  const { incomplete, partialPayment, pending, channel = "WEBSITE" } = options;
  return db.order.create({ data: {
    requestId: randomUUID(), customerId, orderedAt: confirmedAt, channel,
    status: pending ? "PENDING" : "CONFIRMED", confirmedAt: pending ? null : confirmedAt,
    positions: { create: {
      productId, quantity: 2, deliveredQuantity: incomplete ? 1 : 2, openQuantity: incomplete ? 1 : 0,
      priceType: "B2C", unitPriceCents: 500,
    } },
    ...(pending ? {} : { invoice: { create: {
      issuedAt: confirmedAt, dueAt: confirmedAt, dueByDay: false, totalCents: BigInt(1000),
      payments: { create: {
        amountCents: BigInt(partialPayment ? 400 : 1000), receivedOn: confirmedAt, method: "TRANSFER", requestId: randomUUID(),
      } },
    } } }),
  } });
}

async function loyaltyEntry(customerId: number, at: Date) {
  const entry = (await loyaltyOverview(db, at)).find(({ customer }) => customer.id === customerId);
  assert.ok(entry);
  return entry;
}

test("F-009 · BR-05: vier und fünf Bestellungen, Vollzahlung und Volllieferung über alle Kanäle", async () => {
  const customer = await loyaltyCustomer();
  const item = await product("Treuezählung", 10);
  for (const days of [-366, -4, -3, -2, -1]) await loyaltyOrder(customer.id, item.id, loyaltyAt(days));
  await loyaltyOrder(customer.id, item.id, loyaltyAt(-1), { incomplete: true });
  await loyaltyOrder(customer.id, item.id, loyaltyAt(-1), { pending: true });
  assert.equal((await loyaltyEntry(customer.id, loyaltyNow)).count, 4);
  await loyaltyOrder(customer.id, item.id, loyaltyAt(-1), { channel: "EMAIL" });
  assert.equal((await loyaltyEntry(customer.id, loyaltyNow)).count, 5);
  const sixth = await loyaltyOrder(customer.id, item.id, loyaltyAt(-1), { partialPayment: true, channel: "FAIR" });
  assert.equal(await hasLoyalty(db, customer.id, loyaltyNow), false);
  const invoice = await db.invoice.findUniqueOrThrow({ where: { orderId: sixth.id } });
  assert.equal((await bookPayment(db, invoice.id, form({
    requestId: randomUUID(), amount: "6,00", receivedOn: "2026-06-15", method: "TRANSFER",
  }), () => loyaltyNow)).errors, undefined);
  assert.equal(await hasLoyalty(db, customer.id, loyaltyAt(0, -1)), false);
  assert.equal(await hasLoyalty(db, customer.id, loyaltyNow), true);

  const reseller = await loyaltyCustomer("RESELLER");
  for (let index = 0; index < 6; index++) await loyaltyOrder(reseller.id, item.id, loyaltyAt(-1));
  assert.equal(await hasLoyalty(db, reseller.id, loyaltyNow), false);
});

test("F-009 · BR-05: 365-Tage-Grenze, tatsächlicher Beginn der Nachfrist und Berliner Ende einer Verlängerung", async () => {
  const customer = await loyaltyCustomer();
  const item = await product("Treuefrist", 0);
  await loyaltyOrder(customer.id, item.id, loyaltyAt(-365));
  for (let index = 0; index < 5; index++) await loyaltyOrder(customer.id, item.id, loyaltyAt(-10 + index));
  assert.equal((await loyaltyEntry(customer.id, loyaltyAt(0, -1))).count, 6);
  const grace = await loyaltyEntry(customer.id, loyaltyAt(1));
  assert.equal(grace.count, 5);
  assert.equal(grace.graceEnd?.getTime(), loyaltyAt(30).getTime());
  assert.equal((await loyaltyEntry(customer.id, loyaltyAt(30, -1))).active, true);
  assert.equal((await loyaltyEntry(customer.id, loyaltyAt(30))).active, false);
  assert.ok((await extendLoyalty(db, form({
    customerId: String(customer.id), through: "2026-08-03",
  }), loyaltyAt(1))).errors?.reason);
  assert.ok((await extendLoyalty(db, form({
    customerId: String(customer.id), through: "2026-06-20", reason: "Testausnahme",
  }), loyaltyAt(1))).errors?.through);
  assert.ok((await extendLoyalty(db, form({
    customerId: String(customer.id), through: "2026-08-03", reason: "Testausnahme",
  }), loyaltyAt(1))).message);
  assert.equal(await hasLoyalty(db, customer.id, new Date("2026-08-03T21:59:59.999Z")), true);
  assert.equal(await hasLoyalty(db, customer.id, new Date("2026-08-03T22:00:00Z")), false);
});

test("F-009 · BR-05: Storno und Rücksendung zählen ab Erfassung nicht mehr, erneute Qualifikation startet die Nachfrist neu", async () => {
  const customer = await loyaltyCustomer();
  const item = await product("Treueausschlüsse", 0);
  const orders = await Promise.all(Array.from({ length: 6 }, () => loyaltyOrder(customer.id, item.id, loyaltyAt(-20))));
  // An older version allowed a cancellation marker after full delivery.
  await db.loyaltyExclusion.create({
    data: { orderId: orders[0].id, reason: "CANCELLED", recordedAt: loyaltyAt(-4) },
  });
  const cancel = form({ orderId: String(orders[0].id), reason: "CANCELLED" });
  assert.ok((await excludeLoyaltyOrder(db, cancel, loyaltyAt(-3))).message);
  assert.equal((await loyaltyEntry(customer.id, loyaltyAt(-3))).graceEnd?.getTime(), loyaltyAt(26).getTime());
  await loyaltyOrder(customer.id, item.id, loyaltyAt(-2));
  assert.equal((await loyaltyEntry(customer.id, loyaltyAt(-2))).graceEnd, null);
  const returned = form({ orderId: String(orders[1].id), reason: "RETURNED" });
  assert.ok((await excludeLoyaltyOrder(db, returned, loyaltyNow)).message);
  const result = await loyaltyEntry(customer.id, loyaltyNow);
  assert.equal(result.count, 5);
  assert.equal(result.graceEnd?.getTime(), loyaltyAt(30).getTime());
  assert.equal(await db.loyaltyExclusion.count({ where: { order: { customerId: customer.id } } }), 2);
});

test("F-009 · Treuerabatt, Vorabzugang und Bestand über Website, E-Mail, Instagram und Messe", async () => {
  const customer = await loyaltyCustomer();
  const ordinary = await loyaltyCustomer();
  const historical = await product("Treuehistorie", 0);
  for (let index = 0; index < 6; index++) await loyaltyOrder(customer.id, historical.id, loyaltyAt(-5));

  const item = await product("Treuechargen", 3);
  assert.ok((await bookBatch(db, form({
    productId: String(item.id), producedQuantity: "4", manufacturedOn: "2026-06-01",
    bestBefore: "2026-07-01", previewStartsAt: "2026-06-15T12:00",
  }), loyaltyAt(0, -60_000))).message);
  const getStock = async (now: Date) => (await getInventory(db, [item.id], now))[0];
  const previewBatch = (await getStock(loyaltyNow)).batches.find((batch) => batch.preview)!;
  assert.equal((await getStock(loyaltyAt(0, -1))).previewStock, 0);
  assert.equal((await getStock(loyaltyNow)).previewStock, 4);
  assert.equal(previewBatch.clearanceCandidate, false);

  const website = await submitWebsiteOrder(db, checkout([[item.id, 4]], { email: customer.email }), () => loyaltyNow);
  assert.equal(website.order?.positions[0].unitPriceCents, 1290);
  assert.equal(website.order?.positions[0].openQuantity, 1);
  const websiteLine = await db.orderPosition.findFirstOrThrow({ where: { orderId: website.order!.id } });
  const deliverLine = (id: number, quantity: number) => form({ requestId: randomUUID(), [`quantity-${id}`]: String(quantity) });
  assert.ok((await bookDelivery(db, website.order!.id, deliverLine(websiteLine.id, 4), () => loyaltyNow)).errors);

  const pending = await createConfirmationOrder(db, form({
    customerId: String(customer.id), emailToken: randomBytes(32).toString("base64url"), [`quantity-${item.id}`]: "2",
  }), "EMAIL", () => loyaltyNow);
  assert.ok(pending.token);
  const order = await findInstagramOrder(db, pending.token);
  assert.equal(order?.positions[0].priceType, "LOYALTY");
  assert.equal(order?.positions[0].unitPriceCents, 1161);
  assert.equal((await getStock(loyaltyNow)).previewStock, 4);
  assert.ok((await confirmInstagramOrder(db, pending.token, new FormData(), () => loyaltyNow)).message);

  const instagram = await createInstagramOrder(db, form({
    customerId: String(customer.id), [`quantity-${item.id}`]: "1",
  }), () => loyaltyNow);
  assert.equal((await findInstagramOrder(db, instagram.token!))?.positions[0].priceType, "LOYALTY");
  const regular = await createInstagramOrder(db, form({
    customerId: String(ordinary.id), [`quantity-${item.id}`]: "1",
  }), () => loyaltyNow);
  assert.equal((await findInstagramOrder(db, regular.token!))?.positions[0].priceType, "B2C");

  const fair = await bookFairSale(db, form({
    requestId: randomUUID(), customerId: String(customer.id), loyaltyOffer: "yes",
    [`quantity-${item.id}`]: "1", [`handed-over-${item.id}`]: "1", [`offer-${item.id}`]: checkoutRevision(item),
  }), () => loyaltyNow);
  assert.equal(fair.lines?.[0].unitPriceCents, 1161);
  assert.equal((await getStock(loyaltyNow)).reservations.get(websiteLine.id), 3);
  assert.ok((await bookDelivery(db, order!.id, deliverLine(order!.positions[0].id, 2), () => loyaltyNow)).message);
  assert.equal(await db.deliveryLine.count({ where: { batchId: previewBatch.id } }), 2);
  assert.ok((await createInvoice(db, order!.id, new FormData(), () => loyaltyNow)).message);
  assert.equal((await db.invoice.findUnique({ where: { orderId: order!.id } }))?.totalCents, BigInt(2322));

  const clearanceForm = form({
    requestId: randomUUID(), customerId: String(customer.id), batchId: String(previewBatch.id),
    discount: "20", confirmMhd: "2026-07-01", [`quantity-${item.id}`]: "1",
    [`offer-${item.id}`]: checkoutRevision(item),
  });
  assert.ok((await bookFairSale(db, clearanceForm, () => loyaltyAt(1, -1), true)).errors?.form);
  assert.equal((await getStock(loyaltyAt(1, -1))).availableStock, 0);
  assert.equal((await getStock(loyaltyAt(1))).availableStock, 1);
  const clearance = await bookFairSale(db, clearanceForm, () => loyaltyAt(1), true);
  assert.equal(clearance.lines?.[0].unitPriceCents, 1032);
  const clearanceLine = await db.orderPosition.findFirstOrThrow({ where: { orderId: clearance.orderId! } });
  assert.equal(clearanceLine.priceType, "CLEARANCE");
});

test("F-009 · Vorabzugang prüft Berliner Zeitumstellung, Beginn und MHD", async () => {
  const item = await product("Vorabzugangszeiten", 0);
  const batch = (previewStartsAt: string, bestBefore = "2026-11-30") => form({
    productId: String(item.id), producedQuantity: "2", manufacturedOn: "2026-03-20", bestBefore, previewStartsAt,
  });
  const clock = new Date("2026-03-25T10:00Z");
  assert.ok((await bookBatch(db, batch("2026-03-29T02:30"), clock)).errors?.previewStartsAt);
  assert.ok((await bookBatch(db, batch("2026-10-25T02:30"), clock)).errors?.previewStartsAt);
  assert.ok((await bookBatch(db, batch("2026-03-25T09:30"), clock)).errors?.previewStartsAt);
  assert.ok((await bookBatch(db, batch("2026-03-28T12:00", "2026-03-28"), clock)).errors?.previewStartsAt);
  assert.ok((await bookBatch(db, batch("2026-03-28T12:00"), clock)).message);
  const saved = await db.batch.findFirstOrThrow({ where: { productId: item.id } });
  assert.equal(saved.previewStartsAt?.toISOString(), "2026-03-28T11:00:00.000Z");
  assert.equal(saved.publicStartsAt?.toISOString(), "2026-03-29T11:00:00.000Z");
});

test("F-011 · BR-01: Übersicht zeigt nur unbestätigte Instagram- und E-Mail-Anfragen mit tatsächlich abgelaufenem Link", async () => {
  const started = new Date("2026-07-07T10:00:00Z");
  const rollover = new Date("2026-07-08T10:00:00Z");
  const item = await product("F-011 Auswahl abgelaufener Anfragen", 6);
  const customer = await db.customer.create({ data: {
    name: "Erste Testkundin", email: `${randomUUID()}@example.test`, contactHandle: "test_handle",
  } });
  const second = await db.customer.create({ data: {
    name: "Zweite Testkundin", email: `${randomUUID()}@example.test`, contactHandle: "TEST_HANDLE",
  } });
  const fields = (customerId: number) => form({
    customerId: String(customerId), emailToken: randomBytes(32).toString("base64url"), [`quantity-${item.id}`]: "1",
  });
  const instagram = await createInstagramOrder(db, fields(customer.id), () => started);
  const email = await createConfirmationOrder(db, fields(second.id), "EMAIL", () => started);
  const confirmed = await createInstagramOrder(db, fields(customer.id), () => started);
  const pending = await createInstagramOrder(db, fields(customer.id), () => new Date(started.getTime() + 1));
  assert.ok(instagram.token && email.token && confirmed.token && pending.token);
  assert.ok((await confirmInstagramOrder(db, confirmed.token, form({}), () => started)).message);
  const incomplete = await db.order.create({ data: {
    requestId: randomUUID(), customerId: customer.id, orderedAt: started, channel: "EMAIL",
    status: "PENDING", confirmationExpiresAt: started,
  } });
  const noExpiryToken = randomBytes(32).toString("base64url");
  const noExpiry = await db.order.create({ data: {
    requestId: randomUUID(), customerId: customer.id, orderedAt: started, channel: "EMAIL",
    status: "PENDING", confirmationHash: createHash("sha256").update(noExpiryToken).digest("hex"),
  } });
  const website = await db.order.create({ data: {
    requestId: randomUUID(), customerId: customer.id, orderedAt: started, channel: "WEBSITE",
    status: "PENDING", confirmationExpiresAt: started,
    confirmationHash: createHash("sha256").update(randomBytes(32)).digest("hex"),
  } });

  const ids = await Promise.all([instagram, email, confirmed, pending].map(({ token }) => findInstagramOrder(db, token!)));
  assert.ok(ids.every(Boolean));
  const fixtureIds = new Set([incomplete.id, noExpiry.id, website.id, ...ids.map((order) => order!.id)]);
  const listed = async (now: Date) => (await getExpiredRequests(db, now)).filter(({ id }) => fixtureIds.has(id));
  assert.deepEqual(await listed(new Date(rollover.getTime() - 1)), []);
  const expired = await listed(rollover);
  assert.deepEqual(expired.map(({ id }) => id), [ids[1]!.id, ids[0]!.id]);
  assert.deepEqual(expired.map(({ customer }) => customer.email), [second.email, customer.email]);
  assert.deepEqual(expired.map(({ duplicateHandle }) => duplicateHandle), [true, true]);
  assert.ok(expired.every((entry) => !("confirmationHash" in entry)));
  assert.equal((await getInventory(db, [item.id], rollover))[0].availableStock, 5);
});

test("F-011 · BR-01: Kontaktvorbereitung und neuer Link reservieren nichts bis zur erneuten Bestätigung", async () => {
  const created = new Date("2026-07-07T10:00:00Z");
  const expiredAt = new Date("2026-07-08T10:00:00Z");
  const item = await product("F-011 Bestand nach erneutem Kontakt", 7);
  const customer = await db.customer.create({ data: {
    name: "F-011 Testkundin", email: `${randomUUID()}@example.test`,
  } });
  const data = form({ customerId: String(customer.id), [`quantity-${item.id}`]: "3" });
  const old = await createInstagramOrder(db, data, () => created);
  assert.ok(old.token);
  const oldOrder = await findInstagramOrder(db, old.token);
  assert.ok(oldOrder);
  const followUp = (await getExpiredRequests(db, expiredAt)).find(({ id }) => id === oldOrder.id);
  assert.ok(followUp);
  const message = followUpMessage(followUp.customer.name, followUp.id);
  assert.match(message.body, /Möchtest du weiterhin bestellen\?/);
  assert.ok(!followUpMailto(followUp.customer.email, message.subject, message.body).includes(old.token));
  const again = await createInstagramOrder(db, data, () => expiredAt);
  assert.ok(again.token && again.token !== old.token);
  assert.equal((await getInventory(db, [item.id], expiredAt))[0].availableStock, 7);
  assert.ok((await confirmInstagramOrder(db, old.token, form({}), () => expiredAt)).errors?.form);
  assert.equal((await getInventory(db, [item.id], expiredAt))[0].availableStock, 7);

  assert.ok((await confirmInstagramOrder(db, again.token, form({}), () => expiredAt)).message);
  assert.equal((await getInventory(db, [item.id], expiredAt))[0].availableStock, 4);
  const after = await findInstagramOrder(db, old.token);
  assert.equal(after?.status, "PENDING");
  assert.deepEqual(after?.confirmationExpiresAt, expiredAt);
  assert.equal(after?.paymentDueAt, null);
  const newOrder = await findInstagramOrder(db, again.token);
  assert.equal(newOrder?.status, "CONFIRMED");
  assert.deepEqual(newOrder?.paymentDueAt, new Date("2026-07-10T10:00:00Z"));
});

test("F-011 · Kontaktentwurf codiert Empfänger, bearbeiteten Betreff und Nachricht separat", () => {
  const draft = followUpMailto("test+detail@example.test", "Rückfrage & Preis?\r\nZweite Zeile", "Hallo zusammen,\nDanke & Grüße!");
  const url = new URL(draft);
  assert.equal(decodeURIComponent(url.pathname), "test+detail@example.test");
  assert.equal(url.searchParams.get("subject"), "Rückfrage & Preis?  Zweite Zeile");
  assert.equal(url.searchParams.get("body"), "Hallo zusammen,\r\nDanke & Grüße!");
  assert.equal(url.searchParams.size, 2);
  assert.equal(instagramProfile("test.profil"), "https://www.instagram.com/test.profil/");
  assert.equal(instagramProfile("../test"), undefined);
  assert.equal(instagramProfile(".."), undefined);
});

test("F-012 · BR-03 und BR-05: Testpostausgang reagiert auf Freigabe und Restpostenfenster und bleibt bei paralleler Prüfung eindeutig", async () => {
  const started = new Date("2026-06-15T08:00:00Z");
  const live = new Date("2026-06-15T10:00:00Z");
  const publicAt = new Date("2026-06-16T10:00:00Z");
  const clearanceAt = new Date("2026-06-17T10:00:00Z");
  const day = 86_400_000;
  const historyProduct = await product("F-012 Historie", 0);
  const old = await product("F-012 bisheriger Restposten", 0);
  const approaching = await product("F-012 neuer Restposten", 0);
  const preview = await product("F-012 Vorabcharge", 0);
  const regular = await product("F-012 reguläre Charge", 0);
  const reserved = await product("F-012 reservierte Charge", 0);
  const missedPreview = await product("F-012 verpasste Vorabcharge", 0);
  const unreviewed = await product("F-012 ungeprüfte Charge", 0);
  const expired = await product("F-012 abgelaufene Charge", 0);
  await db.product.update({ where: { id: unreviewed.id }, data: { allergenStatus: "UNREVIEWED" } });

  const active = await loyaltyCustomer();
  const grace = await loyaltyCustomer();
  const extended = await loyaltyCustomer();
  const inactive = await loyaltyCustomer();
  const reseller = await loyaltyCustomer("RESELLER");
  for (let index = 0; index < 6; index++) {
    await loyaltyOrder(active.id, historyProduct.id, new Date(started.getTime() - (10 + index) * day));
    await loyaltyOrder(grace.id, historyProduct.id, new Date(started.getTime() - (index ? 10 + index : 365) * day));
    await loyaltyOrder(reseller.id, historyProduct.id, new Date(started.getTime() - (10 + index) * day));
    if (index < 5) await loyaltyOrder(inactive.id, historyProduct.id, new Date(started.getTime() - (10 + index) * day));
  }
  await db.loyaltyExtension.create({ data: {
    customerId: extended.id, recordedAt: started, through: new Date("2026-06-15"), reason: "Testverlängerung",
  } });

  const addBatch = async (
    productId: number, bestBefore: string, extra: { availableQuantity?: number; bookedAt?: Date; previewStartsAt?: Date; publicStartsAt?: Date } = {},
  ) => db.batch.create({ data: {
    productId, manufacturedOn: new Date("2026-06-01"), bestBefore: new Date(bestBefore),
    producedQuantity: 4, availableQuantity: 4, ...extra,
  } });
  const oldBatch = await addBatch(old.id, "2026-06-24");
  const restBatch = await addBatch(approaching.id, "2026-07-16");
  const previewBatch = await addBatch(preview.id, "2026-07-30", { previewStartsAt: live, publicStartsAt: publicAt });
  const missedBatch = await addBatch(missedPreview.id, "2026-07-30", {
    previewStartsAt: new Date("2026-06-15T11:00:00Z"), publicStartsAt: new Date("2026-06-16T11:00:00Z"),
  });
  assert.deepEqual(await checkTestNotifications(db, started), { initialized: true, created: 0 });
  assert.ok(await db.testNotificationEvent.findUnique({ where: { batchId_kind: { batchId: oldBatch.id, kind: "CLEARANCE" } } }));

  const bookedAt = new Date("2026-06-15T08:15:00Z");
  assert.ok((await bookBatch(db, form({
    productId: String(regular.id), producedQuantity: "4", manufacturedOn: "2026-06-01", bestBefore: "2026-08-01",
  }), bookedAt)).message);
  const regularBatch = await db.batch.findFirstOrThrow({ where: { productId: regular.id } });
  assert.deepEqual(regularBatch.bookedAt, bookedAt);
  const held = await addBatch(reserved.id, "2026-08-01", { bookedAt });
  const unreviewedBatch = await addBatch(unreviewed.id, "2026-06-22", { bookedAt });
  const expiredBatch = await addBatch(expired.id, "2026-06-14", { bookedAt });
  const reservation = await submitWebsiteOrder(db, checkout([[reserved.id, 4]]), () => bookedAt);
  assert.ok(reservation.order);

  const notifications = () => db.testNotification.findMany({
    where: {
      event: { batchId: { in: [
        oldBatch.id, restBatch.id, previewBatch.id, regularBatch.id, held.id, missedBatch.id, unreviewedBatch.id, expiredBatch.id,
      ] } },
      customerId: { in: [active.id, grace.id, extended.id, inactive.id, reseller.id] },
    },
    include: { event: true }, orderBy: { id: "asc" },
  });
  await checkTestNotifications(db, new Date(live.getTime() - 1));
  assert.deepEqual((await notifications()).map(({ event }) => event.batchId), Array(3).fill(regularBatch.id));

  // The actual watcher runs in a separate process. Independent event loops allow
  // one synchronous SQLite writer to wait while the other completes its transaction.
  const worker = `
    const { db } = require("./lib/db.ts");
    const { checkTestNotifications } = require("./lib/test-notifications.ts");
    checkTestNotifications(db, new Date(process.argv[1]))
      .then(result => console.log(result.created))
      .catch(error => { console.error(error); process.exitCode = 1; })
      .finally(() => db.$disconnect());
  `;
  const runWorker = (now: Date) => promisify(execFile)(
    process.execPath, ["--import", "tsx", "--eval", worker, now.toISOString()],
    { env: { ...process.env, DATABASE_URL: url } },
  );
  const concurrent = await Promise.all([runWorker(live), runWorker(live)]);
  assert.equal(concurrent.filter(({ stdout }) => Number(stdout) === 0).length, 1);
  await runWorker(new Date("2026-06-16T11:00:00Z"));
  await runWorker(clearanceAt);
  assert.equal((await checkTestNotifications(db, clearanceAt)).created, 0);

  const entries = await notifications();
  const recipients = (batchId: number) => entries.filter(({ event }) => event.batchId === batchId)
    .map(({ customerId }) => customerId).sort((a, b) => a - b);
  assert.deepEqual(recipients(previewBatch.id), [active.id, grace.id, extended.id]);
  assert.deepEqual(recipients(restBatch.id), [active.id, grace.id]);
  for (const id of [oldBatch.id, missedBatch.id, held.id, unreviewedBatch.id, expiredBatch.id]) assert.deepEqual(recipients(id), []);
  const previewEntry = entries.find(({ event }) => event.batchId === previewBatch.id);
  assert.match(previewEntry!.body, /16\.06\.2026, 12:00 Uhr/);
  const clearanceEntry = entries.find(({ event }) => event.batchId === restBatch.id);
  assert.match(clearanceEntry!.body, /16\.07\.2026/);
  assert.equal((await db.batch.findUniqueOrThrow({ where: { id: previewBatch.id } })).availableQuantity, 4);
  await db.product.update({ where: { id: unreviewed.id }, data: { allergenStatus: "NONE" } });
  await checkTestNotifications(db, clearanceAt);
  const newlyEligible = (await notifications()).filter(({ event }) => event.batchId === unreviewedBatch.id);
  assert.deepEqual(new Set(newlyEligible.map(({ event }) => event.kind)), new Set(["NEW_BATCH", "CLEARANCE"]));
  assert.equal(newlyEligible.length, 4);
  assert.ok(newlyEligible.every(({ customerId }) => customerId === active.id || customerId === grace.id));
});

test("F-013 · BR-05: Kaufhistorie zählt alle Kanäle und bewahrt vereinbarte Preise", async () => {
  const soap = await product("Auswertung Seife", 0);
  const balm = await product("Auswertung Balsam", 0);
  const privateCustomer = await db.customer.create({ data: {
    name: "Auswertung Privat", email: "behavior-private@example.test",
  } });
  const reseller = await db.customer.create({ data: {
    name: "Auswertung Handel", email: "behavior-reseller@example.test", type: "RESELLER",
  } });
  const now = new Date("2040-04-15T10:00:00Z");
  // 17 March 00:00 in Berlin opens the 30-day window, which crosses the clock change.
  const boundary = new Date("2040-03-16T23:00:00Z");
  const recent = new Date("2040-04-10T09:00:00Z");
  async function purchase(overrides: Partial<Prisma.OrderUncheckedCreateInput> = {}) {
    await db.order.create({ data: {
      requestId: randomUUID(), customerId: privateCustomer.id, channel: "WEBSITE",
      orderedAt: new Date("2040-01-01T10:00:00Z"), confirmedAt: recent, status: "CONFIRMED",
      positions: { create: { productId: soap.id, quantity: 2, deliveredQuantity: 2, unitPriceCents: 500, priceType: "B2C", openQuantity: 0 } },
      invoice: { create: {
        issuedAt: recent, dueAt: recent, dueByDay: false, totalCents: BigInt(1000),
        payments: { create: [400, 600].map((amount) => ({
          requestId: randomUUID(), receivedOn: recent, amountCents: BigInt(amount), method: "CASH" as const,
        })) },
      } },
      ...overrides,
    } });
  }

  await purchase({ confirmedAt: boundary });
  await purchase({ channel: "INSTAGRAM" });
  await purchase({ channel: "EMAIL", confirmedAt: now, positions: { create: [
    { productId: soap.id, quantity: 1, deliveredQuantity: 1, unitPriceCents: 700, priceType: "LOYALTY", openQuantity: 0 },
    { productId: balm.id, quantity: 1, deliveredQuantity: 1, unitPriceCents: 300, priceType: "CLEARANCE", openQuantity: 0 },
  ] } });
  await purchase({ customerId: reseller.id, channel: "FAIR",
    positions: { create: { productId: balm.id, quantity: 2, deliveredQuantity: 2, unitPriceCents: 2000, priceType: "B2B", openQuantity: 0 } },
    invoice: { create: {
      issuedAt: recent, dueAt: recent, dueByDay: false, totalCents: BigInt(4000),
      payments: { create: {
        requestId: randomUUID(), receivedOn: recent, amountCents: BigInt(4000), method: "CASH",
      } },
    } },
  });
  await purchase({ confirmedAt: new Date(boundary.getTime() - 1) });
  await purchase({ confirmedAt: new Date(now.getTime() + 1) });
  await purchase({ status: "PENDING", confirmedAt: null });
  await purchase({ invoice: undefined });
  await purchase({ invoice: { create: {
    issuedAt: recent, dueAt: recent, dueByDay: false, totalCents: BigInt(1000),
    payments: { create: {
      requestId: randomUUID(), receivedOn: recent, amountCents: BigInt(999), method: "CASH",
    } },
  } } });
  await purchase({ positions: { create: { productId: soap.id, quantity: 2, deliveredQuantity: 1, unitPriceCents: 500, priceType: "B2C", openQuantity: 1 } } });
  for (const reason of ["CANCELLED", "RETURNED"] as const) {
    await purchase({ loyaltyExclusion: { create: { reason, recordedAt: now } } });
  }
  await db.product.update({ where: { id: soap.id }, data: { priceCents: 9999 } });

  const report = await getCustomerBehavior(db, 30, undefined, now);
  assert.equal(report.orderCount, 4);
  assert.equal(report.customers.length, 2);
  assert.equal(report.repeatCustomers, 1);
  assert.deepEqual(report.channels.map(({ count }) => count), [1, 1, 1, 1]);
  assert.deepEqual(report.products.map(({ id, count }) => [id, count]), [[soap.id, 5], [balm.id, 3]]);
  const [privateRow, resellerRow] = sortCustomers(report.customers, "orders", true);
  assert.deepEqual([privateRow.id, privateRow.orders, privateRow.recent, privateRow.value],
    [privateCustomer.id, 3, now, BigInt(3000)]);
  assert.equal(resellerRow.value, BigInt(4000));
  assert.equal(sortCustomers(report.customers, "value", true)[0].id, reseller.id);
  assert.equal(sortCustomers(report.customers, "recent", true)[0].id, privateCustomer.id);
  assert.equal(sortCustomers(report.customers, "name", false)[0].id, reseller.id);
  assert.equal((await getCustomerBehavior(db, 30, "RESELLER", now)).orderCount, 1);
  assert.equal((await getCustomerBehavior(db, 90, "PRIVATE", now)).orderCount, 4);
  assert.equal((await getCustomerBehavior(db, 365, undefined, now)).orderCount, 5);

  const empty = await getCustomerBehavior(db, 30, undefined, new Date("2041-01-01T00:00:00Z"));
  assert.equal(empty.orderCount, 0);
  assert.equal(empty.repeatCustomers, 0);
  assert.deepEqual(empty.customers, []);
});

test("F-014 · BR-02 und BR-03: Rabattstufen gelten nur für frei verkäufliche Restposten", async () => {
  const soap = await product("Rabattvorschlag Seife", 0);
  const batch = await db.batch.create({ data: {
    productId: soap.id, manufacturedOn: new Date("2040-01-01"), bestBefore: new Date("2040-02-01"),
    producedQuantity: 3, availableQuantity: 3,
  } });
  for (const [daysRemaining, discount, price] of [
    [30, undefined, undefined], [29, 10, 1161], [15, 10, 1161], [14, 20, 1032],
    [7, 20, 1032], [6, 30, 903], [0, 30, 903], [-1, undefined, undefined],
  ] as const) {
    const now = new Date(batch.bestBefore.getTime() - daysRemaining * 86_400_000);
    const [stock] = await getInventory(db, [soap.id], now);
    assert.deepEqual(clearanceSuggestion(stock.batches[0], stock.availableStock, stock.priceCents),
      discount === undefined ? undefined : { discount, price });
  }
  const lastMoment = new Date("2040-02-01T22:59:59.999Z");
  const [stock] = await getInventory(db, [soap.id], lastMoment);
  assert.deepEqual(clearanceSuggestion(stock.batches[0], 3, 1299), { discount: 30, price: 909 });
  assert.equal(clearanceSuggestion(stock.batches[0], 3, 1), undefined);
  const [expired] = await getInventory(db, [soap.id], new Date(lastMoment.getTime() + 1));
  assert.equal(clearanceSuggestion(expired.batches[0], expired.availableStock, expired.priceCents), undefined);

  assert.ok((await submitWebsiteOrder(db, checkout([[soap.id, 3]]), () => lastMoment)).order);
  const [reserved] = await getInventory(db, [soap.id], lastMoment);
  assert.equal(reserved.reservedStock, 3);
  assert.equal(clearanceSuggestion(reserved.batches[0], reserved.availableStock, reserved.priceCents), undefined);
});

test("F-014 · BR-05: Angebote priorisieren Stammkundinnen und frühere Käufe desselben Produkts", async () => {
  const soap = await product("Angebot Seife", 0);
  const balm = await product("Angebot Balsam", 0);
  const now = new Date("2040-12-30T12:00:00Z");
  // 1 January 00:00 in Berlin is the start of this 365-calendar-day window.
  const boundary = new Date("2039-12-31T23:00:00Z");

  async function buyer(label: string, variants: Partial<Prisma.OrderUncheckedCreateInput>[]) {
    const customer = await db.customer.create({ data: { name: label, email: randomUUID() + "@example.test" } });
    for (const variant of variants) {
      await db.order.create({ data: {
        requestId: randomUUID(), customerId: customer.id, channel: "EMAIL", status: "CONFIRMED",
        orderedAt: boundary, confirmedAt: now,
        positions: { create: { productId: soap.id, quantity: 1, deliveredQuantity: 1, unitPriceCents: 0, priceType: "B2C", openQuantity: 0 } },
        invoice: { create: { issuedAt: now, dueAt: now, dueByDay: false, totalCents: BigInt(0) } },
        ...variant,
      } });
    }
    return customer;
  }

  const loyal = await buyer("Angebot Stammkundin", Array.from({ length: 6 }, () => ({ confirmedAt: boundary })));
  const recent = await buyer("Angebot Neu", [{ channel: "FAIR" }, { channel: "INSTAGRAM" }]);
  const older = await buyer("Angebot Früher", [{ confirmedAt: boundary, channel: "WEBSITE" }]);
  await buyer("Angebot Außerhalb", [{ confirmedAt: new Date(boundary.getTime() - 1) }]);
  await buyer("Angebot Unbezahlt", [{ invoice: { create: { issuedAt: now, dueAt: now, dueByDay: false, totalCents: BigInt(1) } } }]);
  await buyer("Angebot Teillieferung", [{ positions: { create: [
    { productId: soap.id, quantity: 1, deliveredQuantity: 1, unitPriceCents: 0, priceType: "B2C", openQuantity: 0 },
    { productId: balm.id, quantity: 1, deliveredQuantity: 0, unitPriceCents: 0, priceType: "B2C", openQuantity: 1 },
  ] } }]);
  await buyer("Angebot Unbestätigt", [{ status: "PENDING", confirmedAt: null }]);
  const other = await buyer("Angebot Anderes Produkt", [{ positions: { create: {
    productId: balm.id, quantity: 1, deliveredQuantity: 1, unitPriceCents: 0, priceType: "B2C", openQuantity: 0,
  } } }]);
  for (const reason of ["CANCELLED", "RETURNED"] as const) {
    await buyer("Angebot Ausgeschlossen", [{ loyaltyExclusion: { create: { reason, recordedAt: now } } }]);
  }
  const reseller = await buyer("Angebot Handel", [{}]);
  await db.customer.update({ where: { id: reseller.id }, data: { type: "RESELLER" } });

  assert.deepEqual((await getSalesRecommendations(db, soap.id, now)).map(({ id, loyal, recent }) => [id, loyal, recent]),
    [[loyal.id, true, boundary], [recent.id, false, now], [older.id, false, boundary]]);
  assert.deepEqual((await getSalesRecommendations(db, balm.id, now)).map(({ id }) => id), [other.id]);
});

test("F-009 · Storno gibt Bestand frei und sperrt alte Liefer- und Rechnungsformulare", async () => {
  const item = await product("Stornobestand", 3);
  const data = checkout([[item.id, 5]]);
  const orderId = (await submitWebsiteOrder(db, data)).order!.id;
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { positions: true } });
  const position = order.positions[0];
  const inventory = async () => (await getInventory(db, [item.id]))[0];
  const cancellation = form({ orderId: String(orderId), reason: "CANCELLED" });
  assert.equal((await inventory()).reservedStock, 3);
  assert.equal((await inventory()).openDemand, 2);

  const recordedAt = new Date();
  assert.ok((await excludeLoyaltyOrder(db, cancellation, recordedAt)).message);
  assert.ok((await excludeLoyaltyOrder(db, cancellation, new Date(recordedAt.getTime() + 1000))).message);
  assert.deepEqual(await db.loyaltyExclusion.findUniqueOrThrow({ where: { orderId } }), {
    orderId, reason: "CANCELLED", recordedAt,
  });
  assert.equal((await inventory()).availableStock, 3);
  assert.equal((await inventory()).reservedStock, 0);
  assert.equal((await inventory()).openDemand, 0);
  assert.match((await bookDelivery(db, orderId, form({
    requestId: randomUUID(), [`quantity-${position.id}`]: "1",
  }))).errors?.form ?? "", /storniert/);
  assert.match((await createInvoice(db, orderId, new FormData())).errors?.form ?? "", /storniert/);
  assert.match((await submitWebsiteOrder(db, data)).errors?.form ?? "", /storniert/);
  assert.equal(await db.delivery.count({ where: { orderId } }), 0);
  assert.equal(await db.invoice.count({ where: { orderId } }), 0);
  assert.deepEqual(await db.orderPosition.findUniqueOrThrow({ where: { id: position.id } }), position);

  const [history] = await getCustomerOrderHistory(db, order.customerId);
  assert.equal(history.orderStatus, "Storniert");
  assert.equal(history.positions[0].remaining, 0);
  assert.equal(history.positions[0].openDemand, 0);
  assert.equal((await submitWebsiteOrder(db, checkout([[item.id, 3]]))).order?.positions[0].openQuantity, 0);
});

test("F-009 · Teilstorno erhält Chargen, Rechnung und Zahlungen und lässt weiteren Zahlungseingang zu", async () => {
  const item = await product("Teilweise ausgelieferter Storno", 8);
  const orderId = (await submitWebsiteOrder(db, checkout([[item.id, 4]]))).order!.id;
  const position = await db.orderPosition.findFirstOrThrow({ where: { orderId } });
  const delivery = form({ requestId: randomUUID(), [`quantity-${position.id}`]: "2" });
  assert.ok((await bookDelivery(db, orderId, delivery)).message);
  assert.ok((await createInvoice(db, orderId, new FormData())).message);
  const invoice = await db.invoice.findUniqueOrThrow({ where: { orderId } });
  const pay = (amount: string) => bookPayment(db, invoice.id, form({
    requestId: randomUUID(), receivedOn: "2026-01-01", amount, method: "TRANSFER",
  }));
  assert.ok((await pay("10")).message);
  const priorPayments = await db.payment.findMany({ where: { invoiceId: invoice.id }, orderBy: { id: "asc" } });
  const priorDeliveries = await db.delivery.findMany({ where: { orderId }, include: { lines: true } });
  assert.ok((await excludeLoyaltyOrder(db, form({ orderId: String(orderId), reason: "CANCELLED" }))).message);
  assert.ok((await bookDelivery(db, orderId, delivery)).message);
  const [stock] = await getInventory(db, [item.id]);
  assert.equal(stock.availableStock, 6);
  assert.equal(stock.reservedStock, 0);
  assert.equal(stock.batches[0].availableQuantity, 6);
  assert.deepEqual(await db.delivery.findMany({ where: { orderId }, include: { lines: true } }), priorDeliveries);
  assert.deepEqual(await db.invoice.findUniqueOrThrow({ where: { orderId } }), invoice);
  assert.deepEqual(await db.payment.findMany({ where: { invoiceId: invoice.id }, orderBy: { id: "asc" } }), priorPayments);
  assert.ok((await createInvoice(db, orderId, new FormData())).message);
  assert.ok((await pay("41,60")).message);
  assert.equal(await db.invoice.count({ where: { orderId } }), 1);
  assert.equal(await db.payment.count({ where: { invoiceId: invoice.id } }), 2);
});

test("F-009 · Gleichzeitige Buchungen respektieren den Storno, vollständige Lieferung führt zur Rücksendung", async () => {
  const item = await product("Storno parallel", 4);
  for (const cancelFirst of [true, false]) {
    const orderId = (await submitWebsiteOrder(db, checkout([[item.id, 1]]))).order!.id;
    const position = await db.orderPosition.findFirstOrThrow({ where: { orderId } });
    const cancel = () => excludeLoyaltyOrder(db, form({ orderId: String(orderId), reason: "CANCELLED" }));
    const deliver = () => bookDelivery(db, orderId, form({
      requestId: randomUUID(), [`quantity-${position.id}`]: "1",
    }));
    const [first, second] = await (cancelFirst ? Promise.all([cancel(), deliver()]) : Promise.all([deliver(), cancel()]));
    assert.ok(first.message);
    assert.match(second.errors?.form ?? "", cancelFirst ? /storniert/ : /Rücksendungsablauf/);
    assert.equal(await db.delivery.count({ where: { orderId } }), cancelFirst ? 0 : 1);
    if (!cancelFirst) {
      assert.ok((await excludeLoyaltyOrder(db, form({ orderId: String(orderId), reason: "RETURNED" }))).message);
      assert.equal((await db.loyaltyExclusion.findUniqueOrThrow({ where: { orderId } })).reason, "RETURNED");
    }
  }

  for (const cancelFirst of [true, false]) {
    const orderId = (await submitWebsiteOrder(db, checkout([[item.id, 1]]))).order!.id;
    const cancel = () => excludeLoyaltyOrder(db, form({ orderId: String(orderId), reason: "CANCELLED" }));
    const invoice = () => createInvoice(db, orderId, new FormData());
    const [, second] = await (cancelFirst ? Promise.all([cancel(), invoice()]) : Promise.all([invoice(), cancel()]));
    if (cancelFirst) assert.match(second.errors?.form ?? "", /storniert/);
    else assert.ok(second.message);
    assert.equal(await db.invoice.count({ where: { orderId } }), cancelFirst ? 0 : 1);
  }
});

test("Website-Zugang ist befristet, widerrufbar und atomar nur einmal einlösbar", async () => {
  const customer = await loyaltyCustomer();
  const issuedAt = new Date("2026-12-01T10:00:00Z");
  const until = (hours: number) => new Date(issuedAt.getTime() + hours * 3_600_000);
  const old = (await issueWebsiteLink(db, customer.id, issuedAt))!;
  const active = (await issueWebsiteLink(db, customer.id, issuedAt))!;
  assert.equal(await redeemWebsiteLink(db, old.token, () => issuedAt), null);
  const [first, second] = await Promise.all([
    redeemWebsiteLink(db, active.token, () => issuedAt), redeemWebsiteLink(db, active.token, () => issuedAt),
  ]);
  assert.equal(Number(Boolean(first)) + Number(Boolean(second)), 1);
  const session = (first ?? second)!;
  assert.equal((await getWebsiteCustomer(db, session.token, until(0.99)))?.id, customer.id);
  assert.equal(await getWebsiteCustomer(db, session.token, until(1)), null);
  await endWebsiteSession(db, session.token);
  assert.equal(await getWebsiteCustomer(db, session.token, issuedAt), null);

  const expired = (await issueWebsiteLink(db, customer.id, issuedAt))!;
  assert.equal(await redeemWebsiteLink(db, expired.token, () => until(24)), null);
  const revoked = (await issueWebsiteLink(db, customer.id, issuedAt))!;
  await revokeWebsiteLink(db, customer.id);
  assert.equal(await redeemWebsiteLink(db, revoked.token, () => issuedAt), null);
  const former = (await issueWebsiteLink(db, customer.id, issuedAt))!;
  await db.customer.update({ where: { id: customer.id }, data: { email: `${randomUUID()}@example.test` } });
  assert.equal(await redeemWebsiteLink(db, former.token, () => issuedAt), null);
});

test("Website · BR-04: geprüfter B2B-Preis, Frist und Änderung zwischen Übersicht und Bestellung", async () => {
  const customer = await loyaltyCustomer("RESELLER");
  const other = await loyaltyCustomer("RESELLER");
  const a = await product("Website B2B A", 15);
  const b = await product("Website B2B B", 15);
  const clock = () => new Date("2026-12-10T10:00:00Z");
  const allow = async (id: number) => {
    const link = (await issueWebsiteLink(db, id, clock()))!;
    return (await redeemWebsiteLink(db, link.token, clock))!.token;
  };
  const token = await allow(customer.id);
  const otherToken = await allow(other.id);
  await saveAgreement(db, form({
    customerId: String(customer.id), minimumQuantity: "4", discount: "10", paymentDays: "30", validFrom: "2026-12-01",
  }));
  const items = checkout([[a.id, 2], [b.id, 2]], { identified: "yes", email: other.email });
  assert.ok((await confirmWebsiteOrder(db, items, clock, token)).errors?.form);
  assert.ok((await previewWebsiteOrder(db, items, clock)).errors?.form);
  const before = (await previewWebsiteOrder(db, items, clock, token)).preview!;
  assert.equal(before.paymentHours, 720);
  assert.equal(before.totalCents, "4644");
  assert.ok(before.lines.every(({ unitPriceCents, discountBps }) => unitPriceCents === 1161 && discountBps === 1000));
  items.set("quoteId", before.id);
  assert.ok((await confirmWebsiteOrder(db, items, clock, otherToken)).preview);
  assert.equal(await db.order.count({ where: { requestId: String(items.get("requestId")) } }), 0);

  await saveAgreement(db, form({
    customerId: String(customer.id), minimumQuantity: "4", discount: "12", paymentDays: "14", validFrom: "2026-12-10",
  }));
  const updated = (await confirmWebsiteOrder(db, items, clock, token)).preview!;
  assert.equal(updated.paymentHours, 336);
  assert.equal(updated.totalCents, "4540");
  assert.equal(await db.order.count({ where: { requestId: String(items.get("requestId")) } }), 0);
  items.set("quoteId", updated.id);
  const [first, duplicate] = await Promise.all([
    confirmWebsiteOrder(db, items, clock, token), confirmWebsiteOrder(db, items, clock, token),
  ]);
  const id = first.order!.id;
  assert.equal(duplicate.order?.id, id);
  const stored = await db.order.findUniqueOrThrow({ where: { id }, include: { positions: true } });
  assert.equal(stored.customerId, customer.id);
  assert.equal(stored.paymentDueAt?.toISOString(), "2026-12-24T10:00:00.000Z");
  assert.ok(stored.positions.every(({ priceType, unitPriceCents }) => priceType === "B2B" && unitPriceCents === 1135));
  assert.ok((await confirmWebsiteOrder(db, items, clock, otherToken)).errors?.form);
  assert.ok((await createInvoice(db, id, form({}), clock)).message);
  assert.equal((await db.invoice.findUniqueOrThrow({ where: { orderId: id } })).totalCents, BigInt(4540));

  const small = checkout([[a.id, 1]], { identified: "yes" });
  const fallback = (await previewWebsiteOrder(db, small, clock, token)).preview!;
  assert.equal(fallback.paymentHours, 48);
  assert.equal(fallback.lines[0].discountBps, 0);
  small.set("quoteId", fallback.id);
  assert.equal((await confirmWebsiteOrder(db, small, clock, token)).order?.paymentDueAt, "2026-12-12T10:00:00.000Z");
});

test("Website · BR-05: Treuepreis und Vorabzugang bleiben an die geprüfte Kundin gebunden", async () => {
  const now = new Date("2026-06-15T10:00:00Z");
  const clock = () => now;
  const customer = await loyaltyCustomer();
  const historical = await product("Website Treuehistorie", 0);
  for (let index = 0; index < 6; index++) await loyaltyOrder(customer.id, historical.id, loyaltyAt(-2));
  const item = await product("Website Vorabcharge", 1);
  assert.ok((await bookBatch(db, form({
    productId: String(item.id), producedQuantity: "4", manufacturedOn: "2026-06-01",
    bestBefore: "2026-06-30", previewStartsAt: "now",
  }), now)).message);
  const link = (await issueWebsiteLink(db, customer.id, now))!;
  const token = (await redeemWebsiteLink(db, link.token, clock))!.token;
  const guest = checkout([[item.id, 2]], { email: customer.email });
  const guestQuote = (await previewWebsiteOrder(db, guest, clock)).preview!;
  assert.equal(guestQuote.lines[0].unitPriceCents, 1290);
  assert.equal(guestQuote.lines[0].openQuantity, 1);
  assert.equal(guestQuote.lines[0].previewQuantity, 0);
  const orderData = checkout([[item.id, 3]], { identified: "yes" });
  const review = (await previewWebsiteOrder(db, orderData, clock, token)).preview!;
  assert.equal(review.lines[0].unitPriceCents, 1161);
  assert.equal(review.lines[0].previewQuantity, 3);
  assert.equal(review.paymentHours, 48);
  orderData.set("quoteId", review.id);
  const result = await confirmWebsiteOrder(db, orderData, clock, token);
  assert.equal(result.order?.positions[0].openQuantity, 0);
  assert.equal(result.order?.paymentDueAt, "2026-06-17T10:00:00.000Z");
  const position = await db.orderPosition.findFirstOrThrow({ where: { orderId: result.order!.id } });
  const [stock] = await getInventory(db, [item.id], now);
  assert.equal(stock.availableStock, 1);
  assert.equal(stock.previewReservations.get(position.id), 3);
  assert.ok((await bookDelivery(db, result.order!.id, form({
    requestId: randomUUID(), [`quantity-${position.id}`]: "3",
  }), clock)).message);
  assert.equal((await db.deliveryLine.findFirstOrThrow({ where: { positionId: position.id } })).batchId,
    stock.batches.find(({ preview }) => preview)?.id);
  await endWebsiteSession(db, token);
  assert.ok((await confirmWebsiteOrder(db, orderData, clock, token)).errors?.form);
});

test("Website · BR-01: Änderungen am Allergenhinweis und abgelaufene Übersichten erfordern erneute Prüfung", async () => {
  const productBefore = await product("Website Allergenübersicht", 3, "Hinweis A");
  const now = new Date();
  const data = checkout([[productBefore.id, 1]], { [`allergen-${productBefore.id}`]: allergenVersion("Hinweis A") });
  const first = (await previewWebsiteOrder(db, data, () => now)).preview!;
  data.set("quoteId", first.id);
  const updated = await db.product.update({
    where: { id: productBefore.id }, data: { allergenInfo: "Hinweis B" },
  });
  assert.ok((await confirmWebsiteOrder(db, data, () => now)).errors?.[`allergen-${productBefore.id}`]);
  data.set(`allergen-${productBefore.id}`, allergenVersion("Hinweis B"));
  data.set(`offer-${productBefore.id}`, checkoutRevision(updated));
  const second = (await previewWebsiteOrder(db, data, () => now)).preview!;
  assert.equal(second.lines[0].allergenInfo, "Hinweis B");
  data.set("quoteId", second.id);
  const later = () => new Date(now.getTime() + 15 * 60_000);
  const refreshed = await confirmWebsiteOrder(db, data, later);
  assert.ok(refreshed.preview);
  assert.equal(await db.order.count({ where: { requestId: String(data.get("requestId")) } }), 0);
  data.set("quoteId", refreshed.preview.id);
  assert.equal((await confirmWebsiteOrder(db, data, later)).order?.positions[0].confirmedAllergenInfo, "Hinweis B");
});

test("F-003 · BR-01 und BR-02: dieselbe Instagram-Erfassung legt auch parallel nur eine Anfrage und Reservierung an", async () => {
  const item = await product("Instagram-Doppelklick", 3);
  const otherItem = await product("Andere Instagram-Position", 5);
  const customer = await loyaltyCustomer();
  const otherCustomer = await loyaltyCustomer();
  const token = randomBytes(32).toString("base64url");
  const started = new Date("2026-12-11T09:00:00Z");
  const later = new Date("2026-12-11T10:00:00Z");
  const expires = new Date("2026-12-12T09:00:00Z");
  const fields = { instagramToken: token, customerId: String(customer.id), [`quantity-${item.id}`]: "5" };
  const draft = form(fields);

  assert.ok((await submitInstagramRequest(db, form({ ...fields, instagramToken: "" }), () => started)).errors?.form);
  const [first, repeated] = await Promise.all([
    submitInstagramRequest(db, draft, () => started),
    submitInstagramRequest(db, draft, () => later),
  ]);
  assert.deepEqual(first, { token, expiresAt: expires.toISOString() });
  assert.deepEqual(repeated, first);
  const stored = await db.order.findFirstOrThrow({ where: { customerId: customer.id } });
  assert.notEqual(stored.requestId, token);
  assert.notEqual(stored.confirmationHash, token);
  let [stock] = await getInventory(db, [item.id], later);
  assert.equal(stock.availableStock, 3);
  assert.equal(stock.reservedStock, 0);
  assert.equal(stock.openDemand, 0);

  const changed = [
    { ...fields, customerId: String(otherCustomer.id) },
    { ...fields, [`quantity-${item.id}`]: "2" },
    { instagramToken: token, customerId: String(customer.id), [`quantity-${otherItem.id}`]: "5" },
  ];
  for (const values of changed) {
    assert.ok((await submitInstagramRequest(db, form(values), () => later)).errors?.form);
  }
  assert.equal(await db.order.count({ where: { customerId: { in: [customer.id, otherCustomer.id] } } }), 1);

  const confirmations = await Promise.all([
    confirmInstagramOrder(db, token, form({}), () => later),
    confirmInstagramOrder(db, token, form({}), () => later),
  ]);
  assert.ok(confirmations.every(({ message }) => message === "Bestellung bestätigt."));
  assert.deepEqual(await submitInstagramRequest(db, draft, () => later), first);
  const confirmed = await findInstagramOrder(db, token);
  assert.equal(confirmed?.id, stored.id);
  assert.equal(confirmed?.confirmedAt?.toISOString(), later.toISOString());
  assert.equal(confirmed?.paymentDueAt?.toISOString(), "2026-12-13T10:00:00.000Z");
  assert.equal(confirmed?.positions[0].openQuantity, 2);
  [stock] = await getInventory(db, [item.id], later);
  assert.equal(stock.availableStock, 0);
  assert.equal(stock.reservedStock, 3);
  assert.equal(stock.openDemand, 2);

  assert.match((await submitInstagramRequest(db, draft, () => expires)).errors?.form ?? "", /abgelaufen/);
  assert.ok((await confirmInstagramOrder(db, token, form({}), () => expires)).errors?.form);
  assert.equal(await db.order.count({ where: { customerId: customer.id } }), 1);
  const nextToken = randomBytes(32).toString("base64url");
  const next = await submitInstagramRequest(db, form({ ...fields, instagramToken: nextToken }), () => expires);
  assert.deepEqual(next, { token: nextToken, expiresAt: "2026-12-13T09:00:00.000Z" });
  assert.equal(await db.order.count({ where: { customerId: customer.id } }), 2);
  assert.equal((await getInventory(db, [item.id], expires))[0].reservedStock, 3);
});
