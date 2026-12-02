-- CreateTable
CREATE TABLE "Product" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "priceCents" INTEGER NOT NULL,
    "allergenInfo" TEXT NOT NULL,
    "minimumStock" INTEGER NOT NULL
);

-- CreateTable
CREATE TABLE "Batch" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "productId" INTEGER NOT NULL,
    "manufacturedOn" DATETIME NOT NULL,
    "bestBefore" DATETIME NOT NULL,
    "producedQuantity" INTEGER NOT NULL,
    "availableQuantity" INTEGER NOT NULL,
    CONSTRAINT "Batch_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Batch_productId_bestBefore_idx" ON "Batch"("productId", "bestBefore");
