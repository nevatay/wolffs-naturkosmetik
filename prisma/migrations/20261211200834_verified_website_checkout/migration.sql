-- CreateTable
CREATE TABLE "WebsiteAccessLink" (
    "customerId" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "email" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "usedAt" DATETIME,
    CONSTRAINT "WebsiteAccessLink_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "WebsiteCustomerSession" (
    "tokenHash" TEXT NOT NULL PRIMARY KEY,
    "customerId" INTEGER NOT NULL,
    "email" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    CONSTRAINT "WebsiteCustomerSession_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "WebsiteQuote" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "fingerprint" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "WebsiteAccessLink_tokenHash_key" ON "WebsiteAccessLink"("tokenHash");

-- CreateIndex
CREATE INDEX "WebsiteCustomerSession_expiresAt_idx" ON "WebsiteCustomerSession"("expiresAt");

-- CreateIndex
CREATE INDEX "WebsiteQuote_expiresAt_idx" ON "WebsiteQuote"("expiresAt");
