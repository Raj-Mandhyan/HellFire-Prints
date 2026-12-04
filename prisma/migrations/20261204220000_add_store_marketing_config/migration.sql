-- Non-destructive migration: add StoreMarketingConfig table for Admin-configurable marketing copy & campus delivery settings
CREATE TABLE IF NOT EXISTS "StoreMarketingConfig" (
    "id" TEXT NOT NULL,
    "config" JSONB NOT NULL,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoreMarketingConfig_pkey" PRIMARY KEY ("id")
);
