-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Order" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "requestId" TEXT NOT NULL,
    "customerId" INTEGER NOT NULL,
    "orderedAt" DATETIME NOT NULL,
    "channel" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "confirmedAt" DATETIME,
    "confirmationHash" TEXT,
    "confirmationExpiresAt" DATETIME,
    "paymentDueAt" DATETIME,
    CONSTRAINT "Order_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Order" ("channel", "confirmedAt", "customerId", "id", "orderedAt", "paymentDueAt", "requestId", "status") SELECT "channel", "confirmedAt", "customerId", "id", "orderedAt", "paymentDueAt", "requestId", "status" FROM "Order";
DROP TABLE "Order";
ALTER TABLE "new_Order" RENAME TO "Order";
CREATE UNIQUE INDEX "Order_requestId_key" ON "Order"("requestId");
CREATE UNIQUE INDEX "Order_confirmationHash_key" ON "Order"("confirmationHash");
CREATE INDEX "Order_customerId_idx" ON "Order"("customerId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
