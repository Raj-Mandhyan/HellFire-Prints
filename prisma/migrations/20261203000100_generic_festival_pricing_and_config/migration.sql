-- Safe, Non-Destructive Migration: Generic Three-Tier Festival Pricing & StorePricingConfig
-- Preserves 100% of existing product, variant, and historical order pricing data.

-- 1. Rename Product."diwaliPrice" -> "festivalPrice" (preserves all existing values)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'Product' AND column_name = 'diwaliPrice'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'Product' AND column_name = 'festivalPrice'
  ) THEN
    ALTER TABLE "Product" RENAME COLUMN "diwaliPrice" TO "festivalPrice";
  ELSIF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'Product' AND column_name = 'festivalPrice'
  ) THEN
    ALTER TABLE "Product" ADD COLUMN "festivalPrice" DOUBLE PRECISION;
  END IF;
END $$;

-- 2. Rename ProductVariant."diwaliSellingPrice" -> "festivalSellingPrice" (preserves all existing values)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'ProductVariant' AND column_name = 'diwaliSellingPrice'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'ProductVariant' AND column_name = 'festivalSellingPrice'
  ) THEN
    ALTER TABLE "ProductVariant" RENAME COLUMN "diwaliSellingPrice" TO "festivalSellingPrice";
  ELSIF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'ProductVariant' AND column_name = 'festivalSellingPrice'
  ) THEN
    ALTER TABLE "ProductVariant" ADD COLUMN "festivalSellingPrice" DOUBLE PRECISION;
  END IF;
END $$;

-- 3. Rename OrderItem."diwaliSellingPrice" -> "festivalSellingPrice" (preserves all historical order snapshots)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'OrderItem' AND column_name = 'diwaliSellingPrice'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'OrderItem' AND column_name = 'festivalSellingPrice'
  ) THEN
    ALTER TABLE "OrderItem" RENAME COLUMN "diwaliSellingPrice" TO "festivalSellingPrice";
  ELSIF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'OrderItem' AND column_name = 'festivalSellingPrice'
  ) THEN
    ALTER TABLE "OrderItem" ADD COLUMN "festivalSellingPrice" DOUBLE PRECISION;
  END IF;
END $$;

-- 4. Create StorePricingConfig table for explicit Admin-controlled Festival Pricing toggle & defaults
CREATE TABLE IF NOT EXISTS "StorePricingConfig" (
  "id" TEXT NOT NULL DEFAULT 'default',
  "isFestivalPricingActive" BOOLEAN NOT NULL DEFAULT false,
  "festivalLabel" TEXT NOT NULL DEFAULT 'Festival Offer',
  "sizePricingDefaults" JSONB,
  "updatedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StorePricingConfig_pkey" PRIMARY KEY ("id")
);

-- 5. Seed singleton default row with Festival Pricing INACTIVE by default
INSERT INTO "StorePricingConfig" ("id", "isFestivalPricingActive", "festivalLabel", "sizePricingDefaults", "updatedAt")
VALUES (
  'default',
  false,
  'Festival Offer',
  '{"A3":{"retailMrp":99,"baseSellingPrice":49,"festivalSellingPrice":40},"A4":{"retailMrp":59,"baseSellingPrice":29,"festivalSellingPrice":20},"A5":{"retailMrp":39,"baseSellingPrice":15,"festivalSellingPrice":10},"A6":{"retailMrp":19,"baseSellingPrice":7,"festivalSellingPrice":5}}'::jsonb,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO NOTHING;
