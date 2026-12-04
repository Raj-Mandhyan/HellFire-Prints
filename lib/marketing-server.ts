import prisma from './prisma';
import {
  DEFAULT_STORE_MARKETING_STATE,
  normalizeStoreMarketingState,
  StoreMarketingState,
} from './marketing';

/**
 * Fetches the authoritative StoreMarketingConfig from Neon PostgreSQL.
 * Falls back cleanly to safe defaults if table is uninitialized or transiently unreachable.
 */
export async function getStoreMarketingConfig(): Promise<StoreMarketingState> {
  try {
    const row = await prisma.storeMarketingConfig.findUnique({
      where: { id: 'default' },
    });
    if (!row) {
      return { ...DEFAULT_STORE_MARKETING_STATE };
    }
    return normalizeStoreMarketingState(row.config, row.updatedAt);
  } catch (error) {
    console.error('Failed to read StoreMarketingConfig, falling back to defaults:', error);
    return { ...DEFAULT_STORE_MARKETING_STATE };
  }
}
