import 'dotenv/config';
import { Pool } from 'pg';

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not configured in .env');
  }

  const pool = new Pool({ connectionString });
  try {
    console.log('=== Applying Safe Generic Festival Pricing Migration ===');

    const preCounts = await pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM "Product") AS products,
        (SELECT COUNT(*)::int FROM "ProductVariant") AS variants,
        (SELECT COUNT(*)::int FROM "Order") AS orders,
        (SELECT COUNT(*)::int FROM "OrderItem") AS order_items
    `);
    console.log('Pre-migration row counts:', preCounts.rows[0]);

    // 1. Rename Product.diwaliPrice -> festivalPrice
    await pool.query(`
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
    `);

    // 2. Rename ProductVariant.diwaliSellingPrice -> festivalSellingPrice
    await pool.query(`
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
    `);

    // 3. Rename OrderItem.diwaliSellingPrice -> festivalSellingPrice
    await pool.query(`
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
    `);

    // 4. Create StorePricingConfig table
    await pool.query(`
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
    `);

    // 5. Seed singleton default row (Festival Pricing INACTIVE by default)
    await pool.query(`
      INSERT INTO "StorePricingConfig" ("id", "isFestivalPricingActive", "festivalLabel", "sizePricingDefaults", "updatedAt")
      VALUES (
        'default',
        false,
        'Festival Offer',
        '{"A3":{"retailMrp":99,"baseSellingPrice":49,"festivalSellingPrice":40},"A4":{"retailMrp":59,"baseSellingPrice":29,"festivalSellingPrice":20},"A5":{"retailMrp":39,"baseSellingPrice":15,"festivalSellingPrice":10},"A6":{"retailMrp":19,"baseSellingPrice":7,"festivalSellingPrice":5}}'::jsonb,
        CURRENT_TIMESTAMP
      )
      ON CONFLICT ("id") DO NOTHING;
    `);

    const postCounts = await pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM "Product") AS products,
        (SELECT COUNT(*)::int FROM "ProductVariant") AS variants,
        (SELECT COUNT(*)::int FROM "Order") AS orders,
        (SELECT COUNT(*)::int FROM "OrderItem") AS order_items,
        (SELECT COUNT(*)::int FROM "Product" WHERE "festivalPrice" IS NOT NULL) AS products_with_festival_price,
        (SELECT COUNT(*)::int FROM "ProductVariant" WHERE "festivalSellingPrice" IS NOT NULL) AS variants_with_festival_price
    `);
    console.log('Post-migration row counts:', postCounts.rows[0]);

    const configRow = await pool.query(`SELECT * FROM "StorePricingConfig" WHERE "id" = 'default'`);
    console.log('StorePricingConfig row:', configRow.rows[0]);

    if (
      preCounts.rows[0].products !== postCounts.rows[0].products ||
      preCounts.rows[0].variants !== postCounts.rows[0].variants ||
      preCounts.rows[0].orders !== postCounts.rows[0].orders ||
      preCounts.rows[0].order_items !== postCounts.rows[0].order_items
    ) {
      throw new Error('Row count mismatch detected!');
    }

    console.log('✅ Safe migration completed with 100% data preservation!');
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
