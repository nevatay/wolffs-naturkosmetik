-- AlterTable
ALTER TABLE "Batch" ADD COLUMN "bookedAt" DATETIME;

-- CreateTable
CREATE TABLE "TestNotificationProcess" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "startedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "TestNotificationEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "batchId" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    CONSTRAINT "TestNotificationEvent_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "Batch" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TestNotification" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "eventId" INTEGER NOT NULL,
    "customerId" INTEGER NOT NULL,
    "recipientName" TEXT NOT NULL,
    "recipientEmail" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL,
    CONSTRAINT "TestNotification_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "TestNotificationEvent" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "TestNotification_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "TestNotificationEvent_batchId_kind_key" ON "TestNotificationEvent"("batchId", "kind");

-- CreateIndex
CREATE INDEX "TestNotification_createdAt_idx" ON "TestNotification"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TestNotification_eventId_customerId_key" ON "TestNotification"("eventId", "customerId");
