-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Product" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "priceCents" INTEGER NOT NULL,
    "allergenInfo" TEXT NOT NULL,
    "allergenStatus" TEXT NOT NULL DEFAULT 'UNREVIEWED',
    "minimumStock" INTEGER NOT NULL
);
INSERT INTO "new_Product" ("allergenInfo", "id", "minimumStock", "name", "priceCents") SELECT "allergenInfo", "id", "minimumStock", "name", "priceCents" FROM "Product";
DROP TABLE "Product";
ALTER TABLE "new_Product" RENAME TO "Product";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
-- Existing published notices remain active. Empty historical fields stay unreviewed.
UPDATE "Product" SET "allergenStatus" = 'NOTICE' WHERE trim("allergenInfo") <> '';
