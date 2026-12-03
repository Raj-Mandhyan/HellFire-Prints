import prisma from './prisma';
import {
  DEFAULT_SIZE_PRICING_MAP,
  DEFAULT_STORE_PRICING_STATE,
  normalizeSizePricingDefaults,
  StorePricingState,
} from './pricing';

const DEFAULT_CONFIG_ID = 'default';

/**
 * Server-side authoritative reader for StorePricingConfig in PostgreSQL.
 * Guarantees Festival Pricing defaults to INACTIVE (false) if no row exists yet.
 */
export async function getStorePricingConfig(): Promise<StorePricingState> {
  try {
    let config = await prisma.storePricingConfig.findUnique({
      where: { id: DEFAULT_CONFIG_ID },
    });

    if (!config) {
      config = await prisma.storePricingConfig.upsert({
        where: { id: DEFAULT_CONFIG_ID },
        update: {},
        create: {
          id: DEFAULT_CONFIG_ID,
          isFestivalPricingActive: false,
          festivalLabel: 'Festival Offer',
          sizePricingDefaults: DEFAULT_SIZE_PRICING_MAP as unknown as object,
        },
      });
    }

    return {
      isFestivalPricingActive: Boolean(config.isFestivalPricingActive),
      festivalLabel: config.festivalLabel?.trim() || 'Festival Offer',
      sizePricingDefaults: normalizeSizePricingDefaults(config.sizePricingDefaults),
      updatedAt: config.updatedAt.toISOString(),
    };
  } catch (error) {
    console.error('Failed to read StorePricingConfig from database, falling back to safe defaults:', error);
    return DEFAULT_STORE_PRICING_STATE;
  }
}
