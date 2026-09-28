-- Step 1: Add billed_company_id to waybills
ALTER TABLE "waybills" ADD COLUMN IF NOT EXISTS "billed_company_id" TEXT;
CREATE INDEX IF NOT EXISTS "waybills_billed_company_id_idx" ON "waybills"("billed_company_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'waybills_billed_company_id_fkey'
  ) THEN
    ALTER TABLE "waybills" ADD CONSTRAINT "waybills_billed_company_id_fkey" 
      FOREIGN KEY ("billed_company_id") REFERENCES "companies"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- Step 2: Add is_account to companies
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "is_account" BOOLEAN NOT NULL DEFAULT false;

-- Step 3: Add reference, settled_by, settlement_batch to payments
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "reference" TEXT;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "settled_by" TEXT;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "settlement_batch" TEXT;

-- Step 4: Backfill:
-- billed_company_id = sender_company_id for payment_mode IN ('paid','credit')
UPDATE "waybills"
SET "billed_company_id" = "sender_company_id"
WHERE "payment_mode" IN ('paid', 'credit') 
  AND "sender_company_id" IS NOT NULL 
  AND "billed_company_id" IS NULL;

-- is_account = true for those companies
UPDATE "companies"
SET "is_account" = true
WHERE "id" IN (
  SELECT DISTINCT "billed_company_id" FROM "waybills" WHERE "billed_company_id" IS NOT NULL
);

-- Recompute daily_collections.total_collection and balance with new formula:
-- total_collection = cash_collection + upi_collection (excluding credit_collection)
-- balance = total_collection - (fuel_expense_cash + vehicle_rent + driver_wage + helper_wage + advance + other_expenses)
UPDATE "daily_collections"
SET 
  "total_collection" = COALESCE("cash_collection", 0) + COALESCE("upi_collection", 0),
  "balance" = (COALESCE("cash_collection", 0) + COALESCE("upi_collection", 0)) - (
    COALESCE("fuel_expense_cash", 0) +
    COALESCE("vehicle_rent", 0) +
    COALESCE("driver_wage", 0) +
    COALESCE("helper_wage", 0) +
    COALESCE("advance", 0) +
    COALESCE("other_expenses", 0)
  );
