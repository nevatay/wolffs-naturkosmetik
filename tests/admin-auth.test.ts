import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../generated/prisma/client";
import { revokeAdminSession, setAdminPassword, signInAdmin, verifyAdminSession } from "../lib/admin-auth";

const directory = mkdtempSync(join(tmpdir(), "wolffs-admin-"));
const url = "file:" + join(directory, "test.db");
const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });
const minute = 60_000;
const start = Date.UTC(2026, 11, 11, 12);
const at = (minutes: number) => new Date(start + minutes * minute);
const password = () => randomBytes(24).toString("base64url");

before(() => execFileSync("node", ["node_modules/prisma/build/index.js", "migrate", "deploy"], {
  env: { ...process.env, DATABASE_URL: url },
}));

after(async () => {
  await db.$disconnect();
  rmSync(directory, { recursive: true, force: true });
});

test("Verwaltung: Einrichtung speichert gesalzene Hashes und Abmeldung widerruft genau die verwendete Sitzung", async () => {
  const passphrase = password();
  assert.equal(await signInAdmin(db, passphrase), null);
  await assert.rejects(setAdminPassword(db, "zu kurz"), /15 Zeichen/);
  await setAdminPassword(db, passphrase);
  const account = await db.adminAccount.findFirstOrThrow();
  assert.match(account.passwordHash, /^scrypt-32768-8-3\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
  assert.ok(!account.passwordHash.includes(passphrase));
  assert.equal(await signInAdmin(db, password(), () => at(0)), null);
  const first = await signInAdmin(db, passphrase, () => at(0));
  const second = await signInAdmin(db, passphrase, () => at(0));
  assert.ok(first && second);
  assert.notEqual(first.token, second.token);
  const stored = await db.adminSession.findMany();
  assert.ok(stored.some(({ tokenHash }) => tokenHash === createHash("sha256").update(first.token).digest("hex")));
  assert.ok(stored.every(({ tokenHash }) => tokenHash !== first.token && tokenHash !== second.token));
  assert.equal(await verifyAdminSession(db, undefined, at(1)), false);
  assert.equal(await verifyAdminSession(db, randomBytes(32).toString("base64url"), at(1)), false);
  assert.equal(await verifyAdminSession(db, first.token, at(1)), true);
  await revokeAdminSession(db, first.token);
  assert.equal(await verifyAdminSession(db, first.token, at(1)), false);
  assert.equal(await verifyAdminSession(db, second.token, at(1)), true);
  await setAdminPassword(db, passphrase);
  assert.equal(await verifyAdminSession(db, second.token, at(1)), false);
  assert.notEqual((await db.adminAccount.findFirstOrThrow()).passwordHash, account.passwordHash);
  assert.equal(await db.adminAccount.count(), 1);
  const replacement = password();
  await setAdminPassword(db, replacement);
  assert.equal(await signInAdmin(db, passphrase, () => at(0)), null);
  assert.ok(await signInAdmin(db, replacement, () => at(0)));
});

test("Verwaltung: 60 Minuten Inaktivität und zwölf Stunden maximale Sitzungsdauer", async () => {
  const passphrase = password();
  await setAdminPassword(db, passphrase);
  const idle = (await signInAdmin(db, passphrase, () => at(0)))!;
  const active = (await signInAdmin(db, passphrase, () => at(0)))!;
  assert.equal(await verifyAdminSession(db, idle.token, at(60)), false);
  for (let elapsed = 59; elapsed < 720; elapsed += 59) {
    assert.equal(await verifyAdminSession(db, active.token, at(elapsed)), true);
  }
  assert.equal(active.expiresAt.getTime(), at(720).getTime());
  assert.equal(await verifyAdminSession(db, active.token, at(720)), false);
});

test("Verwaltung: parallele Fehlversuche werden begrenzt und das Fenster überlebt eine neue Verbindung", async () => {
  const passphrase = password();
  await setAdminPassword(db, passphrase);
  const attempts = await Promise.all(Array.from({ length: 8 }, () => signInAdmin(db, password(), () => at(0))));
  assert.ok(attempts.every((attempt) => attempt === null));
  assert.equal((await db.adminLoginWindow.findFirstOrThrow()).attempts, 5);
  const reopened = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });
  try {
    assert.equal(await signInAdmin(reopened, passphrase, () => at(14)), null);
    assert.ok(await signInAdmin(reopened, passphrase, () => at(15)));
    assert.equal(await reopened.adminLoginWindow.count(), 0);
  } finally {
    await reopened.$disconnect();
  }
});
