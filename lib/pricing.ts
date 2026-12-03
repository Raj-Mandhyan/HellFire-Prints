/**
 * Centralized Three-Tier Dynamic Pricing Engine for HellFire Prints
 *
 * Three Independent Pricing Tiers per Poster Size:
 *   1. Retail MRP            — Original reference price displayed to customers (NEVER charged at checkout).
 *   2. Base Selling Price    — Normal selling price active throughout the year (when Festival Pricing is OFF).
 *   3. Festival Selling Price — Special discounted selling price active ONLY when an Administrator
 *                               explicitly activates Festival Pricing.
 *
 * Hierarchy Rule:
 *   Retail MRP >= Base Selling Price >= Festival Selling Price > 0
 *
 * Price Selection Rule:
 *   IF isFestivalPricingActive === true  -> effectivePrice = festivalSellingPrice
 *   ELSE                                 -> effectivePrice = baseSellingPrice
 */

export type PosterSizeCode = 'A3' | 'A4' | 'A5' | 'A6';

export const STANDARD_POSTER_SIZES: readonly PosterSizeCode[] = ['A3', 'A4', 'A5', 'A6'] as const;

export const POSTER_SIZE_DIMENSIONS: Record<PosterSizeCode, string> = {
  A3: '29.7 × 42 cm',
  A4: '21 × 29.7 cm',
  A5: '14.8 × 21 cm',
  A6: '10.5 × 14.8 cm',
};

/**
 * Tier 1: Fallback Default Retail MRP (in INR ₹) per poster size
 */
export const RETAIL_MRP_SIZE_PRICES: Record<string, number> = {
  A3: 99,
  A4: 59,
  A5: 39,
  A6: 19,
};

/**
 * Tier 2: Fallback Default Base Selling Prices (Normal Days, in INR ₹) per poster size
 */
export const BASE_SELLING_SIZE_PRICES: Record<string, number> = {
  A3: 49,
  A4: 29,
  A5: 15,
  A6: 7,
};

/**
 * Tier 3: Fallback Default Festival Selling Prices (Active Festival Mode, in INR ₹) per poster size
 */
export const FESTIVAL_SIZE_PRICES: Record<string, number> = {
  A3: 40,
  A4: 20,
  A5: 10,
  A6: 5,
};

/**
 * Backward-compatible aliases for Base Selling Prices
 */
export const ORIGINAL_SIZE_PRICES: Record<string, number> = {
  ...BASE_SELLING_SIZE_PRICES,
};

export const DEFAULT_SIZE_PRICES: Record<string, number> = {
  ...BASE_SELLING_SIZE_PRICES,
};

/**
 * Authoritative Minimum Order Value (₹30 per order across all payment methods)
 */
export const MINIMUM_ORDER_VALUE = 30;

export interface ThreeTierPriceValues {
  retailMrp: number;
  baseSellingPrice: number;
  festivalSellingPrice: number;
}

export interface CustomThreeTierPriceInput {
  retailMrp?: number | null;
  baseSellingPrice?: number | null;
  festivalSellingPrice?: number | null;
}

export type SizePricingDefaultsMap = Record<PosterSizeCode, ThreeTierPriceValues>;

export interface StorePricingState {
  isFestivalPricingActive: boolean;
  festivalLabel: string;
  sizePricingDefaults: SizePricingDefaultsMap;
  updatedAt?: string;
}

export const DEFAULT_SIZE_PRICING_MAP: SizePricingDefaultsMap = {
  A3: {
    retailMrp: RETAIL_MRP_SIZE_PRICES.A3,
    baseSellingPrice: BASE_SELLING_SIZE_PRICES.A3,
    festivalSellingPrice: FESTIVAL_SIZE_PRICES.A3,
  },
  A4: {
    retailMrp: RETAIL_MRP_SIZE_PRICES.A4,
    baseSellingPrice: BASE_SELLING_SIZE_PRICES.A4,
    festivalSellingPrice: FESTIVAL_SIZE_PRICES.A4,
  },
  A5: {
    retailMrp: RETAIL_MRP_SIZE_PRICES.A5,
    baseSellingPrice: BASE_SELLING_SIZE_PRICES.A5,
    festivalSellingPrice: FESTIVAL_SIZE_PRICES.A5,
  },
  A6: {
    retailMrp: RETAIL_MRP_SIZE_PRICES.A6,
    baseSellingPrice: BASE_SELLING_SIZE_PRICES.A6,
    festivalSellingPrice: FESTIVAL_SIZE_PRICES.A6,
  },
};

export const DEFAULT_STORE_PRICING_STATE: StorePricingState = {
  isFestivalPricingActive: false,
  festivalLabel: 'Festival Offer',
  sizePricingDefaults: DEFAULT_SIZE_PRICING_MAP,
};

/**
 * Round monetary value to at most 2 decimal places
 */
export function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function isPositiveNumber(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val > 0;
}

/**
 * Safely normalize raw JSON sizePricingDefaults from PostgreSQL into a complete SizePricingDefaultsMap
 */
export function normalizeSizePricingDefaults(raw: unknown): SizePricingDefaultsMap {
  const result: SizePricingDefaultsMap = {
    A3: { ...DEFAULT_SIZE_PRICING_MAP.A3 },
    A4: { ...DEFAULT_SIZE_PRICING_MAP.A4 },
    A5: { ...DEFAULT_SIZE_PRICING_MAP.A5 },
    A6: { ...DEFAULT_SIZE_PRICING_MAP.A6 },
  };

  if (!raw || typeof raw !== 'object') {
    return result;
  }

  const record = raw as Record<string, unknown>;
  for (const code of STANDARD_POSTER_SIZES) {
    const entry = record[code];
    if (entry && typeof entry === 'object') {
      const e = entry as Record<string, unknown>;
      const base = isPositiveNumber(e.baseSellingPrice)
        ? roundCurrency(e.baseSellingPrice)
        : result[code].baseSellingPrice;
      const mrp = isPositiveNumber(e.retailMrp)
        ? roundCurrency(Math.max(base, e.retailMrp))
        : roundCurrency(Math.max(base, result[code].retailMrp));
      const festival = isPositiveNumber(e.festivalSellingPrice)
        ? roundCurrency(Math.min(base, e.festivalSellingPrice))
        : roundCurrency(Math.min(base, result[code].festivalSellingPrice));

      result[code] = {
        retailMrp: mrp,
        baseSellingPrice: base,
        festivalSellingPrice: festival,
      };
    }
  }

  return result;
}

/**
 * Validate the Three-Tier Pricing hierarchy:
 *   Retail MRP >= Base Selling Price >= Festival Selling Price > 0
 */
export function validateThreeTierPriceHierarchy(
  retailMrp: number,
  baseSellingPrice: number,
  festivalSellingPrice: number,
  label: string = 'Poster'
): { valid: boolean; error?: string; normalized: ThreeTierPriceValues } {
  if (
    typeof retailMrp !== 'number' ||
    typeof baseSellingPrice !== 'number' ||
    typeof festivalSellingPrice !== 'number' ||
    !Number.isFinite(retailMrp) ||
    !Number.isFinite(baseSellingPrice) ||
    !Number.isFinite(festivalSellingPrice)
  ) {
    return {
      valid: false,
      error: `${label}: All three prices (Retail MRP, Base Selling Price, Festival Selling Price) must be valid numbers.`,
      normalized: { retailMrp: 0, baseSellingPrice: 0, festivalSellingPrice: 0 },
    };
  }

  const normMrp = roundCurrency(retailMrp);
  const normBase = roundCurrency(baseSellingPrice);
  const normFestival = roundCurrency(festivalSellingPrice);

  if (normMrp < 0 || normBase < 0 || normFestival < 0) {
    return {
      valid: false,
      error: `${label}: Negative prices are not permitted.`,
      normalized: {
        retailMrp: normMrp,
        baseSellingPrice: normBase,
        festivalSellingPrice: normFestival,
      },
    };
  }

  if (normBase <= 0 || normFestival <= 0 || normMrp <= 0) {
    return {
      valid: false,
      error: `${label}: All prices must be greater than ₹0.`,
      normalized: {
        retailMrp: normMrp,
        baseSellingPrice: normBase,
        festivalSellingPrice: normFestival,
      },
    };
  }

  if (normMrp < normBase) {
    return {
      valid: false,
      error: `${label}: Retail MRP (₹${normMrp}) must be greater than or equal to Base Selling Price (₹${normBase}).`,
      normalized: {
        retailMrp: normMrp,
        baseSellingPrice: normBase,
        festivalSellingPrice: normFestival,
      },
    };
  }

  if (normBase < normFestival) {
    return {
      valid: false,
      error: `${label}: Base Selling Price (₹${normBase}) must be greater than or equal to Festival Selling Price (₹${normFestival}).`,
      normalized: {
        retailMrp: normMrp,
        baseSellingPrice: normBase,
        festivalSellingPrice: normFestival,
      },
    };
  }

  return {
    valid: true,
    normalized: {
      retailMrp: normMrp,
      baseSellingPrice: normBase,
      festivalSellingPrice: normFestival,
    },
  };
}

/**
 * Validates that a customer cart/checkout/custom-poster payload does not attempt
 * to select or apply any frame option, since HellFire Prints sells posters strictly without frames.
 */
export function validateNoFrameSelection(input: {
  frameId?: unknown;
  frameName?: unknown;
  frame?: unknown;
}): { valid: boolean; error?: string } {
  const hasFrameId =
    typeof input.frameId === 'string'
      ? input.frameId.trim().length > 0
      : input.frameId !== undefined && input.frameId !== null;

  const normalizedFrameName =
    typeof input.frameName === 'string' ? input.frameName.trim() : '';
  const hasSelectedFrameName =
    normalizedFrameName.length > 0 &&
    normalizedFrameName.toLowerCase() !== 'no frame' &&
    normalizedFrameName.toLowerCase() !== 'none';

  const hasFrameObject =
    input.frame !== undefined &&
    input.frame !== null &&
    (typeof input.frame === 'string'
      ? input.frame.trim().length > 0 &&
        input.frame.trim().toLowerCase() !== 'no frame' &&
        input.frame.trim().toLowerCase() !== 'none'
      : true);

  if (hasFrameId || hasSelectedFrameName || hasFrameObject) {
    return {
      valid: false,
      error: 'Frame options are no longer available. All HellFire Prints posters are sold without frames.',
    };
  }

  return { valid: true };
}

export interface SizePricingDetails {
  sizeName: string;
  /** Tier 1: Retail MRP (reference strikethrough price, NEVER charged at checkout) */
  retailMrp: number;
  /** Tier 2: Base Selling Price (charged on normal days when Festival Pricing is OFF) */
  baseSellingPrice: number;
  /** Tier 3: Festival Selling Price (charged ONLY when Festival Pricing is explicitly ON) */
  festivalSellingPrice: number;
  /** Alias for baseSellingPrice */
  originalPrice: number;
  /** Alias for festivalSellingPrice */
  festivalPrice: number;
  /** Active Final Selling Price: festivalSellingPrice if Festival Pricing is ACTIVE, else baseSellingPrice */
  effectivePrice: number;
  /** Festival discount off Base Selling Price (baseSellingPrice - festivalSellingPrice) */
  festivalSavings: number;
  /** Active festival discount applied right now (festivalSavings if active, else 0) */
  activeFestivalDiscount: number;
  /** Normal-day savings vs Retail MRP (retailMrp - baseSellingPrice) */
  normalDaySavings: number;
  /** Total savings vs Retail MRP at the current effectivePrice (retailMrp - effectivePrice) */
  mrpSavings: number;
  /** Percentage discount of Festival Selling Price off Base Selling Price */
  festivalDiscountPercentage: number;
  /** Percentage discount of current Effective Price off Retail MRP (primary customer discount %) */
  mrpDiscountPercentage: number;
  /** Percentage discount of Base Selling Price off Retail MRP */
  normalDayDiscountPercentage: number;
  /** Convenience alias matching current active discount percentage vs Retail MRP */
  discountPercentage: number;
  /** True ONLY when admin has explicitly activated Festival Pricing */
  isFestivalPricingActive: boolean;
}

/**
 * Resolve complete Three-Tier pricing details for a poster size (A3, A4, A5, A6).
 *
 * IF isFestivalPricingActive === true:
 *   effectivePrice = festivalSellingPrice
 * ELSE:
 *   effectivePrice = baseSellingPrice
 *
 * Retail MRP is always a reference price and NEVER charged.
 */
export function getSizePricing(
  sizeName: string = 'A4',
  isFestivalPricingActive: boolean = false,
  customPrices?: number | null | CustomThreeTierPriceInput,
  sizeDefaults?: SizePricingDefaultsMap
): SizePricingDetails {
  const normalized = (sizeName || 'A4').trim().toUpperCase();
  const defaultsMap = sizeDefaults ?? DEFAULT_SIZE_PRICING_MAP;
  const fallbackTier =
    defaultsMap[normalized as PosterSizeCode] ?? defaultsMap.A4 ?? DEFAULT_SIZE_PRICING_MAP.A4;

  let baseSellingPrice = fallbackTier.baseSellingPrice;
  let festivalSellingPrice = fallbackTier.festivalSellingPrice;
  let retailMrp = fallbackTier.retailMrp;

  if (typeof customPrices === 'number' && Number.isFinite(customPrices) && customPrices > 0) {
    baseSellingPrice = roundCurrency(customPrices);
    festivalSellingPrice = roundCurrency(Math.min(baseSellingPrice, fallbackTier.festivalSellingPrice));
    retailMrp = roundCurrency(Math.max(fallbackTier.retailMrp, baseSellingPrice));
  } else if (customPrices && typeof customPrices === 'object') {
    if (isPositiveNumber(customPrices.baseSellingPrice)) {
      baseSellingPrice = roundCurrency(customPrices.baseSellingPrice);
    }
    if (isPositiveNumber(customPrices.festivalSellingPrice)) {
      festivalSellingPrice = roundCurrency(customPrices.festivalSellingPrice);
    } else {
      festivalSellingPrice = roundCurrency(Math.min(baseSellingPrice, fallbackTier.festivalSellingPrice));
    }
    if (isPositiveNumber(customPrices.retailMrp)) {
      retailMrp = roundCurrency(customPrices.retailMrp);
    } else {
      retailMrp = roundCurrency(Math.max(fallbackTier.retailMrp, baseSellingPrice));
    }
  }

  // Enforce hierarchy safety in case legacy data has inconsistent values
  if (festivalSellingPrice > baseSellingPrice) {
    festivalSellingPrice = baseSellingPrice;
  }
  if (retailMrp < baseSellingPrice) {
    retailMrp = baseSellingPrice;
  }

  const active = Boolean(isFestivalPricingActive);
  const effectivePrice = active ? festivalSellingPrice : baseSellingPrice;

  const festivalSavings = roundCurrency(Math.max(0, baseSellingPrice - festivalSellingPrice));
  const normalDaySavings = roundCurrency(Math.max(0, retailMrp - baseSellingPrice));
  const mrpSavings = roundCurrency(Math.max(0, retailMrp - effectivePrice));
  const activeFestivalDiscount = active ? festivalSavings : 0;

  const festivalDiscountPercentage =
    baseSellingPrice > 0 ? Math.round((festivalSavings / baseSellingPrice) * 100) : 0;
  const mrpDiscountPercentage =
    retailMrp > 0 ? Math.round((mrpSavings / retailMrp) * 100) : 0;
  const normalDayDiscountPercentage =
    retailMrp > 0 ? Math.round((normalDaySavings / retailMrp) * 100) : 0;

  return {
    sizeName: normalized,
    retailMrp,
    baseSellingPrice,
    festivalSellingPrice,
    originalPrice: baseSellingPrice,
    festivalPrice: festivalSellingPrice,
    effectivePrice,
    festivalSavings,
    activeFestivalDiscount,
    normalDaySavings,
    mrpSavings,
    festivalDiscountPercentage,
    mrpDiscountPercentage,
    normalDayDiscountPercentage,
    discountPercentage: mrpDiscountPercentage,
    isFestivalPricingActive: active,
  };
}

export interface VariantLike {
  price?: number | null;
  retailMrp?: number | null;
  baseSellingPrice?: number | null;
  festivalSellingPrice?: number | null;
  additionalPrice?: number | null;
  size?: {
    name?: string;
    additionalPrice?: number;
  } | null;
}

/**
 * Resolves full Three-Tier pricing details for a product variant.
 * Respects administrator-configured product & variant prices in PostgreSQL.
 */
export function getVariantPricing(
  variant: VariantLike | null | undefined,
  fallbackProductPrice: number = BASE_SELLING_SIZE_PRICES.A4,
  isFestivalPricingActive: boolean = false,
  fallbackProductMrp?: number | null,
  fallbackProductFestivalPrice?: number | null,
  sizeDefaults?: SizePricingDefaultsMap
): SizePricingDetails {
  const sizeName = variant?.size?.name?.trim().toUpperCase();
  const defaultsMap = sizeDefaults ?? DEFAULT_SIZE_PRICING_MAP;

  if (sizeName && sizeName in BASE_SELLING_SIZE_PRICES) {
    const customBase = isPositiveNumber(variant?.baseSellingPrice)
      ? variant!.baseSellingPrice
      : isPositiveNumber(variant?.price)
      ? variant!.price
      : sizeName === 'A4' && isPositiveNumber(fallbackProductPrice)
      ? fallbackProductPrice
      : undefined;

    const customMrp = isPositiveNumber(variant?.retailMrp)
      ? variant!.retailMrp
      : sizeName === 'A4' && isPositiveNumber(fallbackProductMrp)
      ? fallbackProductMrp
      : undefined;

    const customFestival = isPositiveNumber(variant?.festivalSellingPrice)
      ? variant!.festivalSellingPrice
      : sizeName === 'A4' && isPositiveNumber(fallbackProductFestivalPrice)
      ? fallbackProductFestivalPrice
      : undefined;

    return getSizePricing(
      sizeName,
      isFestivalPricingActive,
      {
        retailMrp: customMrp,
        baseSellingPrice: customBase,
        festivalSellingPrice: customFestival,
      },
      defaultsMap
    );
  }

  // Fallback for any custom or legacy non-standard size
  let fallbackBase = isPositiveNumber(fallbackProductPrice)
    ? fallbackProductPrice
    : defaultsMap.A4.baseSellingPrice;
  if (isPositiveNumber(variant?.baseSellingPrice)) {
    fallbackBase = variant!.baseSellingPrice!;
  } else if (isPositiveNumber(variant?.price)) {
    fallbackBase = variant!.price!;
  } else if (variant) {
    fallbackBase =
      fallbackBase +
      (variant.size?.additionalPrice || 0) +
      (variant.additionalPrice || 0);
  }

  const fallbackMrp = isPositiveNumber(variant?.retailMrp)
    ? Math.max(fallbackBase, variant!.retailMrp!)
    : isPositiveNumber(fallbackProductMrp)
    ? Math.max(fallbackBase, fallbackProductMrp!)
    : Math.max(fallbackBase, defaultsMap.A4.retailMrp);

  const fallbackFestival = isPositiveNumber(variant?.festivalSellingPrice)
    ? Math.min(fallbackBase, variant!.festivalSellingPrice!)
    : isPositiveNumber(fallbackProductFestivalPrice)
    ? Math.min(fallbackBase, fallbackProductFestivalPrice!)
    : fallbackBase;

  return getSizePricing(
    sizeName || 'A4',
    isFestivalPricingActive,
    {
      retailMrp: fallbackMrp,
      baseSellingPrice: fallbackBase,
      festivalSellingPrice: fallbackFestival,
    },
    defaultsMap
  );
}

/**
 * Resolves the authoritative effective unit price for a product variant.
 */
export function getVariantUnitPrice(
  variant: VariantLike | null | undefined,
  fallbackProductPrice: number = BASE_SELLING_SIZE_PRICES.A4,
  isFestivalPricingActive: boolean = false,
  fallbackProductMrp?: number | null,
  fallbackProductFestivalPrice?: number | null,
  sizeDefaults?: SizePricingDefaultsMap
): number {
  return getVariantPricing(
    variant,
    fallbackProductPrice,
    isFestivalPricingActive,
    fallbackProductMrp,
    fallbackProductFestivalPrice,
    sizeDefaults
  ).effectivePrice;
}

/**
 * Resolves the authoritative Base Selling Price (normal-day price) for a product variant.
 */
export function getVariantOriginalPrice(
  variant: VariantLike | null | undefined,
  fallbackProductPrice: number = BASE_SELLING_SIZE_PRICES.A4,
  fallbackProductMrp?: number | null,
  fallbackProductFestivalPrice?: number | null,
  sizeDefaults?: SizePricingDefaultsMap
): number {
  return getVariantPricing(
    variant,
    fallbackProductPrice,
    false,
    fallbackProductMrp,
    fallbackProductFestivalPrice,
    sizeDefaults
  ).baseSellingPrice;
}

/**
 * Resolves the authoritative Retail MRP for a product variant.
 */
export function getVariantRetailMrp(
  variant: VariantLike | null | undefined,
  fallbackProductPrice: number = BASE_SELLING_SIZE_PRICES.A4,
  fallbackProductMrp?: number | null,
  fallbackProductFestivalPrice?: number | null,
  sizeDefaults?: SizePricingDefaultsMap
): number {
  return getVariantPricing(
    variant,
    fallbackProductPrice,
    false,
    fallbackProductMrp,
    fallbackProductFestivalPrice,
    sizeDefaults
  ).retailMrp;
}

/**
 * Format any Date into an explicit IST (Asia/Kolkata) human-readable timestamp
 */
export function formatDateInIST(date: Date = new Date()): string {
  try {
    return (
      new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }).format(date) + ' IST'
    );
  } catch {
    return date.toISOString();
  }
}
