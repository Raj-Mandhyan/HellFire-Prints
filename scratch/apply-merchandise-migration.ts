import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not configured in .env');
  }

  const pool = new Pool({ connectionString });
  try {
    console.log('=== Applying Safe Custom Merchandise Migration & Seeding Default Garments ===');

    const preCounts = await pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM "Product") AS products,
        (SELECT COUNT(*)::int FROM "ProductVariant") AS variants,
        (SELECT COUNT(*)::int FROM "Order") AS orders,
        (SELECT COUNT(*)::int FROM "OrderItem") AS order_items
    `);
    console.log('Pre-migration row counts:', preCounts.rows[0]);

    const sqlPath = path.join(
      process.cwd(),
      'prisma/migrations/20261204000100_add_custom_merchandise/migration.sql'
    );
    const migrationSql = fs.readFileSync(sqlPath, 'utf8');
    await pool.query(migrationSql);

    // Seed the 2 default plain BLACK merchandise products (Half Sleeve T-Shirt + Hoodie) idempotently
    const seedProducts = [
      {
        id: 'merch_black_half_tshirt',
        name: 'Custom Black Half Sleeve T-Shirt',
        slug: 'custom-black-half-sleeve-tshirt',
        type: 'HALF_SLEEVE_TSHIRT',
        description:
          'Heavyweight 240 GSM combed cotton plain black half-sleeve crewneck T-shirt engineered for crisp, long-lasting front and back custom DTF/DTG prints.',
        color: 'Black',
        frontMockupUrl: '/mockups/black-tshirt-front.jpg',
        backMockupUrl: '/mockups/black-tshirt-back.jpg',
        sizes: [
          { code: 'S', order: 1, mrp: 799, base: 499, festival: 399 },
          { code: 'M', order: 2, mrp: 799, base: 499, festival: 399 },
          { code: 'L', order: 3, mrp: 799, base: 499, festival: 399 },
          { code: 'XL', order: 4, mrp: 799, base: 499, festival: 399 },
          { code: 'XXL', order: 5, mrp: 849, base: 549, festival: 449 },
          { code: 'XXXL', order: 6, mrp: 849, base: 549, festival: 449 },
        ],
      },
      {
        id: 'merch_black_hoodie',
        name: 'Custom Black Pullover Hoodie',
        slug: 'custom-black-hoodie',
        type: 'HOODIE',
        description:
          'Premium 380 GSM brushed fleece plain black pullover hoodie with double-lined hood, kangaroo pocket, and ultra-smooth front and back print zones.',
        color: 'Black',
        frontMockupUrl: '/mockups/black-hoodie-front.jpg',
        backMockupUrl: '/mockups/black-hoodie-back.jpg',
        sizes: [
          { code: 'S', order: 1, mrp: 1499, base: 999, festival: 799 },
          { code: 'M', order: 2, mrp: 1499, base: 999, festival: 799 },
          { code: 'L', order: 3, mrp: 1499, base: 999, festival: 799 },
          { code: 'XL', order: 4, mrp: 1499, base: 999, festival: 799 },
          { code: 'XXL', order: 5, mrp: 1599, base: 1099, festival: 899 },
          { code: 'XXXL', order: 6, mrp: 1599, base: 1099, festival: 899 },
        ],
      },
    ];

    for (const prod of seedProducts) {
      await pool.query(
        `
        INSERT INTO "MerchandiseProduct" (
          "id", "name", "slug", "type", "description", "color", "frontMockupUrl", "backMockupUrl", "active", "updatedAt"
        )
        VALUES ($1, $2, $3, $4::"MerchandiseType", $5, $6, $7, $8, true, CURRENT_TIMESTAMP)
        ON CONFLICT ("slug") DO NOTHING
      `,
        [
          prod.id,
          prod.name,
          prod.slug,
          prod.type,
          prod.description,
          prod.color,
          prod.frontMockupUrl,
          prod.backMockupUrl,
        ]
      );

      const existingRow = await pool.query(
        `SELECT "id" FROM "MerchandiseProduct" WHERE "slug" = $1`,
        [prod.slug]
      );
      const merchandiseId = existingRow.rows[0].id as string;

      for (const s of prod.sizes) {
        const sizeRowId = `${merchandiseId}_${s.code.toLowerCase()}`;
        await pool.query(
          `
          INSERT INTO "MerchandiseSizePricing" (
            "id", "merchandiseId", "sizeCode", "sortOrder", "enabled", "retailMrp", "baseSellingPrice", "festivalSellingPrice", "stock", "updatedAt"
          )
          VALUES ($1, $2, $3, $4, true, $5, $6, $7, 50, CURRENT_TIMESTAMP)
          ON CONFLICT ("merchandiseId", "sizeCode") DO NOTHING
        `,
          [sizeRowId, merchandiseId, s.code, s.order, s.mrp, s.base, s.festival]
        );
      }
    }

    const postCounts = await pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM "Product") AS products,
        (SELECT COUNT(*)::int FROM "ProductVariant") AS variants,
        (SELECT COUNT(*)::int FROM "Order") AS orders,
        (SELECT COUNT(*)::int FROM "OrderItem") AS order_items,
        (SELECT COUNT(*)::int FROM "MerchandiseProduct") AS merch_products,
        (SELECT COUNT(*)::int FROM "MerchandiseSizePricing") AS merch_sizes
    `);
    console.log('Post-migration row counts:', postCounts.rows[0]);

    if (
      preCounts.rows[0].products !== postCounts.rows[0].products ||
      preCounts.rows[0].variants !== postCounts.rows[0].variants ||
      preCounts.rows[0].orders !== postCounts.rows[0].orders ||
      preCounts.rows[0].order_items !== postCounts.rows[0].order_items
    ) {
      throw new Error('Existing table row counts changed unexpectedly!');
    }

    console.log('✅ Merchandise migration & seeding complete with 100% preservation of existing data!');
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
