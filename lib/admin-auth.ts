import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { PrismaClient } from "../generated/prisma/client";

const accountId = 1;
const minute = 60_000;
const idleTimeout = 60 * minute;
const sessionLifetime = 12 * 60 * minute;
const attemptWindow = 15 * minute;
const maxAttempts = 5;
const maxPasswordBytes = 256;
const passwordScheme = "scrypt-32768-8-3";
const hashOptions = { N: 32_768, r: 8, p: 3, maxmem: 48 * 1024 * 1024 };

function derivePassword(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 32, hashOptions, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function setAdminPassword(db: PrismaClient, password: string) {
  if ([...password].length < 15 || Buffer.byteLength(password) > maxPasswordBytes) {
    throw new Error("Die Passphrase muss mindestens 15 Zeichen lang sein und darf höchstens 256 Byte umfassen.");
  }
  const salt = randomBytes(16);
  const hash = await derivePassword(password, salt);
  const passwordHash = [passwordScheme, salt.toString("hex"), hash.toString("hex")].join("$");

  await db.$transaction(async (tx) => {
    await tx.adminAccount.upsert({
      where: { id: accountId }, create: { id: accountId, passwordHash }, update: { passwordHash },
    });
    await tx.adminSession.deleteMany({ where: { accountId } });
    await tx.adminLoginWindow.deleteMany({ where: { id: accountId } });
  });
}

function tokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function validToken(token: string | undefined): token is string {
  return typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);
}

export async function signInAdmin(db: PrismaClient, password: string, clock = () => new Date()) {
  if (!password || Buffer.byteLength(password) > maxPasswordBytes) return null;
  const attempt = await db.$transaction(async (tx) => {
    const now = clock();
    const cutoff = new Date(now.getTime() - attemptWindow);
    await tx.adminLoginWindow.upsert({
      where: { id: accountId },
      create: { id: accountId, startedAt: now, attempts: 0 },
      update: { id: accountId },
    });
    await tx.adminLoginWindow.updateMany({
      where: { id: accountId, startedAt: { lte: cutoff } },
      data: { startedAt: now, attempts: 0 },
    });
    const allowed = await tx.adminLoginWindow.updateMany({
      where: { id: accountId, attempts: { lt: maxAttempts } }, data: { attempts: { increment: 1 } },
    });
    if (!allowed.count) return null;
    return { account: await tx.adminAccount.findUnique({ where: { id: accountId } }) };
  });
  if (!attempt) return null;

  const { account } = attempt;
  const [scheme, salt, expected] = account?.passwordHash.split("$") ?? [];
  const hasHash = scheme === passwordScheme && /^[0-9a-f]{32}$/.test(salt) && /^[0-9a-f]{64}$/.test(expected);
  const actual = await derivePassword(password, hasHash ? Buffer.from(salt, "hex") : Buffer.alloc(16));
  const matches = timingSafeEqual(actual, hasHash ? Buffer.from(expected, "hex") : Buffer.alloc(32));
  if (!account || !hasHash || !matches) return null;

  return db.$transaction(async (tx) => {
    // Taking the write lock here serializes issuance with a concurrent password change.
    const current = await tx.adminAccount.updateMany({
      where: { id: accountId, passwordHash: account.passwordHash }, data: { id: accountId },
    });
    if (!current.count) return null;
    const now = clock();
    const expiresAt = new Date(now.getTime() + sessionLifetime);
    const token = randomBytes(32).toString("base64url");
    await tx.adminSession.deleteMany({
      where: { OR: [{ expiresAt: { lte: now } }, { lastSeenAt: { lte: new Date(now.getTime() - idleTimeout) } }] },
    });
    await tx.adminSession.create({ data: { tokenHash: tokenHash(token), accountId, lastSeenAt: now, expiresAt } });
    await tx.adminLoginWindow.deleteMany({ where: { id: accountId } });
    return { token, expiresAt };
  });
}

export async function verifyAdminSession(db: PrismaClient, token: string | undefined, now = new Date()) {
  if (!validToken(token)) return false;
  const where = {
    tokenHash: tokenHash(token), accountId,
    expiresAt: { gt: now }, lastSeenAt: { gt: new Date(now.getTime() - idleTimeout) },
  };
  const updated = await db.adminSession.updateMany({
    where: { ...where, AND: { lastSeenAt: { lte: now } } }, data: { lastSeenAt: now },
  });
  if (updated.count) return true;
  // A concurrent request may already have recorded a newer activity timestamp.
  return Boolean(await db.adminSession.findFirst({
    where: { ...where, AND: { lastSeenAt: { gt: now } } }, select: { tokenHash: true },
  }));
}

export async function revokeAdminSession(db: PrismaClient, token: string | undefined) {
  if (validToken(token)) await db.adminSession.deleteMany({ where: { tokenHash: tokenHash(token), accountId } });
}
