import type { PrismaClient, TestNotificationKind } from "../generated/prisma/client";
import { clearanceQuantity, getInventory } from "./inventory";
import { loyaltyOverview } from "./loyalty";

const berlinTime = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin", dateStyle: "medium", timeStyle: "short",
});
const calendarDate = new Intl.DateTimeFormat("de-DE", { timeZone: "UTC", dateStyle: "medium" });

export async function checkTestNotifications(db: PrismaClient, now = new Date()) {
  return db.$transaction(async (tx) => {
    // Acquire the SQLite write lock before reading stock, customer status, or prior events.
    const initialized = await tx.$executeRaw`
      INSERT INTO "TestNotificationProcess" (id, startedAt) VALUES (1, ${now.toISOString()})
      ON CONFLICT(id) DO NOTHING
    `;
    const { startedAt } = await tx.testNotificationProcess.findUniqueOrThrow({ where: { id: 1 } });
    const inventory = (await getInventory(tx, undefined, now))
      .filter(({ allergenStatus }) => allergenStatus !== "UNREVIEWED");
    const handled = await tx.testNotificationEvent.findMany({ select: { batchId: true, kind: true } });
    const handledKeys = new Set(handled.map(({ batchId, kind }) => `${batchId}:${kind}`));
    const candidates = inventory.flatMap((product) => product.batches.flatMap((batch) => {
      if (batch.expired || batch.availableQuantity <= 0) return [];
      const plannedPreview = batch.preview && batch.publicStartsAt && product.previewStock > 0;
      const newRegularBatch = batch.released && !batch.previewStartsAt && batch.bookedAt &&
        batch.bookedAt >= startedAt && batch.bookedAt <= now && product.availableStock > 0;
      const candidates: {
        kind: TestNotificationKind; batchId: number; subject: string; text: string; baseline: boolean;
      }[] = [];
      if (plannedPreview || newRegularBatch) {
        candidates.push({
          kind: "NEW_BATCH", batchId: batch.id, baseline: false,
          subject: `Neue Charge: ${product.name}`,
          text: plannedPreview
            ? `Für dich ist die neue Charge #${batch.id} von „${product.name}“ im Vorabzugang erhältlich. Der Vorabzugang endet am ${berlinTime.format(batch.publicStartsAt!)} Uhr.`
            : `Die neue Charge #${batch.id} von „${product.name}“ ist erhältlich.`,
        });
      }
      if (clearanceQuantity(batch, product.availableStock) > 0) {
        candidates.push({
          kind: "CLEARANCE", batchId: batch.id, baseline: initialized === 1,
          subject: `Restposten: ${product.name}`,
          text: `Von „${product.name}“ gibt es einen Restposten aus Charge #${batch.id}. Das Mindesthaltbarkeitsdatum ist der ${calendarDate.format(batch.bestBefore)}.`,
        });
      }
      return candidates.filter(({ batchId, kind }) => !handledKeys.has(`${batchId}:${kind}`));
    }));

    const recipients = candidates.some(({ baseline }) => !baseline)
      ? (await loyaltyOverview(tx, now)).filter(({ active }) => active)
      : [];

    let created = 0;
    for (const { batchId, kind, subject, text, baseline } of candidates) {
      const event = await tx.testNotificationEvent.create({ data: { batchId, kind } });
      if (baseline || !recipients.length) continue;
      const result = await tx.testNotification.createMany({
        data: recipients.map(({ customer }) => ({
          eventId: event.id, customerId: customer.id,
          recipientName: customer.name, recipientEmail: customer.email, subject,
          body: `Hallo ${customer.name},\n\n${text}\n\nWenn du Interesse hast, melde dich gerne bei mir.\n\nViele Grüße\nNina`,
          createdAt: now,
        })),
      });
      created += result.count;
    }
    return { initialized: initialized === 1, created };
  });
}
