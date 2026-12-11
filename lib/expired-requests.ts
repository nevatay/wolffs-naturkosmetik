import type { PrismaClient } from "../generated/prisma/client";
import { countCustomerHandles, isSharedHandle } from "./customer-search";

export async function getExpiredRequests(db: PrismaClient, now = new Date()) {
  const [requests, customers] = await db.$transaction([
    db.order.findMany({
      where: {
        status: "PENDING",
        confirmedAt: null,
        channel: { in: ["INSTAGRAM", "EMAIL"] },
        confirmationHash: { not: null },
        confirmationExpiresAt: { lte: now },
      },
      orderBy: [{ confirmationExpiresAt: "desc" }, { id: "desc" }],
      select: {
        id: true, channel: true, confirmationExpiresAt: true,
        customer: { select: { id: true, name: true, email: true, contactHandle: true } },
      },
    }),
    db.customer.findMany({
      where: { contactHandle: { not: null } },
      select: { contactHandle: true },
    }),
  ]);

  const handleCounts = countCustomerHandles(customers);
  return requests.map(({ customer, ...request }) => ({
    ...request, customer, duplicateHandle: isSharedHandle(customer.contactHandle, handleCounts),
  }));
}
