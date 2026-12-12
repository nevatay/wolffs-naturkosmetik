import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../generated/prisma/client";
import { getExpiredRequests } from "../lib/expired-requests";
import { getInventory } from "../lib/inventory";
import { getMinimumStockSuggestions } from "../lib/minimum-stock";
import { getSalesRecommendations } from "../lib/sales-recommendations";
import { checkTestNotifications } from "../lib/test-notifications";
import { populateDemo } from "../scripts/demo-data";

test("Demo · Historie, Restposten, Vorabzugang und abgelaufene Links sind beim Start nutzbar", async () => {
  const directory = mkdtempSync(join(tmpdir(), "wolffs-demo-test-"));
  const url = "file:" + join(directory, "test.db");
  const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });
  try {
    execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], {
      env: { ...process.env, DATABASE_URL: url },
    });
    // The local day has just changed in Berlin, but UTC still shows the previous date.
    const now = new Date("2031-07-14T22:05:00Z");
    await populateDemo(db, now);
    const products = await getInventory(db, undefined, now);
    const cream = products.find(({ name }) => name === "Pflegecreme")!;
    assert.equal(cream.batches[0].daysRemaining, 10);
    assert.equal(cream.batches[0].clearanceCandidate, true);
    assert.equal(cream.availableStock, 60);
    assert.equal(products.find(({ name }) => name === "Ringelblumenbalsam")?.previewStock, 5);
    assert.deepEqual((await getMinimumStockSuggestions(db, now)).byProduct.get(cream.id), { ordered: 45, suggested: 7 });
    assert.equal((await getSalesRecommendations(db, cream.id, now))[0].name, "Emma Test");
    assert.equal((await getExpiredRequests(db, now)).length, 2);
    assert.equal((await checkTestNotifications(db, now)).created, 0);
    assert.equal(await db.testNotification.count(), 3);
    assert.ok((await db.customer.findMany()).every(({ email }) => email.endsWith("@example.invalid")));
  } finally {
    await db.$disconnect();
    rmSync(directory, { recursive: true, force: true });
  }
});
