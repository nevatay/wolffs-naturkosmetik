import { createHash, randomBytes } from "node:crypto";
import type { Prisma, PrismaClient } from "../generated/prisma/client";

const hour = 3_600_000;
const digest = (token: string) => createHash("sha256").update(token).digest("hex");
const isToken = (token?: string): token is string => !!token && /^[A-Za-z0-9_-]{43}$/.test(token);
const customerFields = { id: true, name: true, email: true, type: true, websiteGuest: true } as const;

export async function issueWebsiteLink(db: PrismaClient, customerId: number, now = new Date()) {
  const customer = await db.customer.findUnique({ where: { id: customerId, websiteGuest: false }, select: { email: true } });
  if (!customer) return null;
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + 24 * hour);
  const fields = { email: customer.email, tokenHash: digest(token), expiresAt, usedAt: null };
  await db.websiteAccessLink.upsert({ where: { customerId }, create: { customerId, ...fields }, update: fields });
  return { token, expiresAt };
}

export async function revokeWebsiteLink(db: PrismaClient, customerId: number) {
  await db.websiteAccessLink.deleteMany({ where: { customerId, usedAt: null } });
}

export async function redeemWebsiteLink(db: PrismaClient, token: string, clock = () => new Date()) {
  if (!isToken(token)) return null;
  const tokenHash = digest(token);
  return db.$transaction(async (tx) => {
    // Lock before checking the deadline and consuming this single-use token.
    await tx.websiteAccessLink.updateMany({ where: { tokenHash }, data: { tokenHash } });
    const now = clock();
    const link = await tx.websiteAccessLink.findUnique({
      where: { tokenHash }, include: { customer: { select: customerFields } },
    });
    if (!link || link.usedAt || link.expiresAt <= now || link.customer.websiteGuest || link.email !== link.customer.email) return null;
    await tx.websiteAccessLink.update({ where: { tokenHash }, data: { usedAt: now } });
    await tx.websiteCustomerSession.deleteMany({ where: { expiresAt: { lte: now } } });
    const sessionToken = randomBytes(32).toString("base64url");
    const expiresAt = new Date(now.getTime() + hour);
    await tx.websiteCustomerSession.create({
      data: { tokenHash: digest(sessionToken), customerId: link.customerId, email: link.email, expiresAt },
    });
    return { token: sessionToken, expiresAt };
  });
}

export async function getWebsiteCustomer(db: Prisma.TransactionClient, token: string | undefined, now: Date) {
  if (!isToken(token)) return null;
  const session = await db.websiteCustomerSession.findUnique({
    where: { tokenHash: digest(token), expiresAt: { gt: now } }, include: { customer: { select: customerFields } },
  });
  return session && !session.customer.websiteGuest && session.email === session.customer.email ? session.customer : null;
}

export async function endWebsiteSession(db: PrismaClient, token?: string) {
  if (isToken(token)) await db.websiteCustomerSession.deleteMany({ where: { tokenHash: digest(token) } });
}
