-- Non-Destructive Migration: Custom T-Shirts & Hoodies Merchandise System
-- Preserves 100% of existing Posters, Custom Posters, Carts, Orders, and Payments.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'MerchandiseType') THEN
    CREATE TYPE "MerchandiseType" AS ENUM ('HALF_SLEEVE_TSHIRT', 'HOODIE');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "MerchandiseProduct" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "type" "MerchandiseType" NOT NULL,
  "description" TEXT NOT NULL,
  "color" TEXT NOT NULL DEFAULT 'Black',
  "frontMockupUrl" TEXT NOT NULL,
  "backMockupUrl" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MerchandiseProduct_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "MerchandiseProduct_slug_key" ON "MerchandiseProduct"("slug");

CREATE TABLE IF NOT EXISTS "MerchandiseSizePricing" (
  "id" TEXT NOT NULL,
  "merchandiseId" TEXT NOT NULL,
  "sizeCode" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "retailMrp" DOUBLE PRECISION NOT NULL,
  "baseSellingPrice" DOUBLE PRECISION NOT NULL,
  "festivalSellingPrice" DOUBLE PRECISION NOT NULL,
  "stock" INTEGER NOT NULL DEFAULT 50,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MerchandiseSizePricing_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "MerchandiseSizePricing_merchandiseId_fkey" FOREIGN KEY ("merchandiseId") REFERENCES "MerchandiseProduct"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "MerchandiseSizePricing_merchandiseId_sizeCode_key"
  ON "MerchandiseSizePricing"("merchandiseId", "sizeCode");

CREATE TABLE IF NOT EXISTS "CustomMerchandise" (
  "id" TEXT NOT NULL,
  "merchandiseId" TEXT NOT NULL,
  "productType" "MerchandiseType" NOT NULL,
  "sizeCode" TEXT NOT NULL,
  "color" TEXT NOT NULL DEFAULT 'Black',
  "frontDesignUrl" TEXT,
  "frontDesignPublicId" TEXT,
  "backDesignUrl" TEXT,
  "backDesignPublicId" TEXT,
  "frontPreviewUrl" TEXT,
  "backPreviewUrl" TEXT,
  "frontConfig" JSONB,
  "backConfig" JSONB,
  "retailMrp" DOUBLE PRECISION NOT NULL,
  "baseSellingPrice" DOUBLE PRECISION NOT NULL,
  "festivalSellingPrice" DOUBLE PRECISION NOT NULL,
  "unitPrice" DOUBLE PRECISION NOT NULL,
  "festivalPricingActive" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CustomMerchandise_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CustomMerchandise_merchandiseId_fkey" FOREIGN KEY ("merchandiseId") REFERENCES "MerchandiseProduct"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- Extend CartItem safely (allow productId nullable for merchandise items; add customMerchandiseId)
ALTER TABLE "CartItem" ALTER COLUMN "productId" DROP NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'CartItem' AND column_name = 'customMerchandiseId'
  ) THEN
    ALTER TABLE "CartItem" ADD COLUMN "customMerchandiseId" TEXT;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "CartItem_customMerchandiseId_key" ON "CartItem"("customMerchandiseId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'CartItem_customMerchandiseId_fkey'
  ) THEN
    ALTER TABLE "CartItem"
      ADD CONSTRAINT "CartItem_customMerchandiseId_fkey"
      FOREIGN KEY ("customMerchandiseId") REFERENCES "CustomMerchandise"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Extend OrderItem safely (add customMerchandiseId and festivalPricingActive)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'OrderItem' AND column_name = 'customMerchandiseId'
  ) THEN
    ALTER TABLE "OrderItem" ADD COLUMN "customMerchandiseId" TEXT;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'OrderItem' AND column_name = 'festivalPricingActive'
  ) THEN
    ALTER TABLE "OrderItem" ADD COLUMN "festivalPricingActive" BOOLEAN;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "OrderItem_customMerchandiseId_key" ON "OrderItem"("customMerchandiseId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'OrderItem_customMerchandiseId_fkey'
  ) THEN
    ALTER TABLE "OrderItem"
      ADD CONSTRAINT "OrderItem_customMerchandiseId_fkey"
      FOREIGN KEY ("customMerchandiseId") REFERENCES "CustomMerchandise"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
