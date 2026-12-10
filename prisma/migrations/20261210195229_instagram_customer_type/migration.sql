-- AlterTable
ALTER TABLE "Order" ADD COLUMN "instagramCustomerType" TEXT;

-- Only pending Instagram requests still need a customer type at confirmation.
-- An existing reseller agreement proves B2B; otherwise the previous workflow
-- used the current customer record and no historical type is available.
UPDATE "Order"
SET "instagramCustomerType" = CASE
    WHEN "resellerAgreementId" IS NOT NULL THEN 'RESELLER'
    ELSE (SELECT "type" FROM "Customer" WHERE "Customer"."id" = "Order"."customerId")
END
WHERE "channel" = 'INSTAGRAM' AND "status" = 'PENDING';
