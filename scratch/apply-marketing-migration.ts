import 'dotenv/config';
import { Pool } from 'pg';
import { DEFAULT_STORE_MARKETING_STATE } from '../lib/marketing';

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS "StoreMarketingConfig" (
        "id" TEXT NOT NULL,
        "config" JSONB NOT NULL,
        "updatedBy" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "StoreMarketingConfig_pkey" PRIMARY KEY ("id")
      );
    `);

    await pool.query(
      `
      INSERT INTO "StoreMarketingConfig" ("id", "config", "updatedBy", "createdAt", "updatedAt")
      VALUES ('default', $1::jsonb, 'system-init', NOW(), NOW())
      ON CONFLICT ("id") DO NOTHING;
      `,
      [JSON.stringify(DEFAULT_STORE_MARKETING_STATE)]
    );

    const check = await pool.query(`SELECT id, "updatedBy" FROM "StoreMarketingConfig" WHERE id = 'default';`);
    console.log('StoreMarketingConfig ready:', check.rows);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
