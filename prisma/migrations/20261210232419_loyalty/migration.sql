-- AlterTable
ALTER TABLE "Batch" ADD COLUMN "previewStartsAt" DATETIME;
ALTER TABLE "Batch" ADD COLUMN "publicStartsAt" DATETIME;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN "bookedAt" DATETIME;

-- CreateTable
CREATE TABLE "LoyaltyExtension" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "customerId" INTEGER NOT NULL,
    "recordedAt" DATETIME NOT NULL,
    "through" DATETIME NOT NULL,
    "reason" TEXT NOT NULL,
    CONSTRAINT "LoyaltyExtension_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LoyaltyExclusion" (
    "orderId" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "reason" TEXT NOT NULL,
    "recordedAt" DATETIME NOT NULL,
    CONSTRAINT "LoyaltyExclusion_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "LoyaltyExtension_customerId_idx" ON "LoyaltyExtension"("customerId");
