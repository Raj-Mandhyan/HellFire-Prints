import { roundCurrency } from './pricing';

export type GarmentType = 'HALF_SLEEVE_TSHIRT' | 'HOODIE';
export type GarmentSizeCode = 'S' | 'M' | 'L' | 'XL' | 'XXL' | 'XXXL';

export const GARMENT_SIZE_CODES: readonly GarmentSizeCode[] = [
  'S',
  'M',
  'L',
  'XL',
  'XXL',
  'XXXL',
] as const;

export const GARMENT_TYPE_LABELS: Record<GarmentType, string> = {
  HALF_SLEEVE_TSHIRT: 'Half Sleeve T-Shirt',
  HOODIE: 'Hoodie',
};

/**
 * Calibrated printable area bounds (in % of the square garment mockup image)
 * tailored to our plain black studio mockups so designs sit naturally on the
 * chest/torso and back print zones (and above the hoodie kangaroo pocket).
 */
export interface PrintZoneBounds {
  topPct: number;
  leftPct: number;
  widthPct: number;
  heightPct: number;
  label: string;
}

export const GARMENT_PRINT_ZONES: Record<
  GarmentType,
  { front: PrintZoneBounds; back: PrintZoneBounds }
> = {
  HALF_SLEEVE_TSHIRT: {
    front: {
      topPct: 24,
      leftPct: 30,
      widthPct: 40,
      heightPct: 50,
      label: 'Front Chest & Torso Print Area',
    },
    back: {
      topPct: 21,
      leftPct: 30,
      widthPct: 40,
      heightPct: 54,
      label: 'Full Back Print Area',
    },
  },
  HOODIE: {
    front: {
      topPct: 28,
      leftPct: 31,
      widthPct: 38,
      heightPct: 31,
      label: 'Front Chest Print Area (Above Pocket)',
    },
    back: {
      topPct: 32,
      leftPct: 29,
      widthPct: 42,
      heightPct: 46,
      label: 'Full Back Print Area (Below Hood)',
    },
  },
};

export interface DesignPlacement {
  /** Horizontal offset within print zone (-50 to +50, 0 = centered) */
  xPct: number;
  /** Vertical offset within print zone (-50 to +50, 0 = centered) */
  yPct: number;
  /** Width relative to print zone width (15 to 100%) */
  scalePct: number;
  /** Rotation angle in degrees (-45 to +45) */
  rotation: number;
}

export const DEFAULT_DESIGN_PLACEMENT: DesignPlacement = {
  xPct: 0,
  yPct: 0,
  scalePct: 70,
  rotation: 0,
};

export interface MerchandiseSizeDTO {
  id: string;
  sizeCode: GarmentSizeCode;
  sortOrder: number;
  enabled: boolean;
  retailMrp: number;
  baseSellingPrice: number;
  festivalSellingPrice: number;
  stock: number;
}

export interface MerchandiseProductDTO {
  id: string;
  name: string;
  slug: string;
  type: GarmentType;
  description: string;
  color: string;
  frontMockupUrl: string;
  backMockupUrl: string;
  active: boolean;
  sizes: MerchandiseSizeDTO[];
}

export interface ResolvedMerchandisePricing {
  sizeCode: string;
  retailMrp: number;
  baseSellingPrice: number;
  festivalSellingPrice: number;
  effectivePrice: number;
  festivalSavings: number;
  activeFestivalDiscount: number;
  mrpSavings: number;
  mrpDiscountPercentage: number;
  festivalDiscountPercentage: number;
  isFestivalPricingActive: boolean;
}

/**
 * Resolve Three-Tier pricing for a Merchandise size row using the shared global
 * StorePricingConfig.isFestivalPricingActive flag.
 *
 * IF isFestivalPricingActive === true -> effectivePrice = festivalSellingPrice
 * ELSE                                -> effectivePrice = baseSellingPrice
 * Retail MRP is strictly reference only and never charged.
 */
export function resolveMerchandiseSizePricing(
  size: {
    sizeCode: string;
    retailMrp: number;
    baseSellingPrice: number;
    festivalSellingPrice: number;
  },
  isFestivalPricingActive: boolean
): ResolvedMerchandisePricing {
  const baseSellingPrice = roundCurrency(Math.max(1, size.baseSellingPrice));
  const retailMrp = roundCurrency(Math.max(baseSellingPrice, size.retailMrp));
  const festivalSellingPrice = roundCurrency(
    Math.min(baseSellingPrice, Math.max(1, size.festivalSellingPrice))
  );

  const active = Boolean(isFestivalPricingActive);
  const effectivePrice = active ? festivalSellingPrice : baseSellingPrice;
  const festivalSavings = roundCurrency(Math.max(0, baseSellingPrice - festivalSellingPrice));
  const activeFestivalDiscount = active ? festivalSavings : 0;
  const mrpSavings = roundCurrency(Math.max(0, retailMrp - effectivePrice));

  const mrpDiscountPercentage =
    retailMrp > 0 ? Math.round((mrpSavings / retailMrp) * 100) : 0;
  const festivalDiscountPercentage =
    baseSellingPrice > 0 ? Math.round((festivalSavings / baseSellingPrice) * 100) : 0;

  return {
    sizeCode: size.sizeCode,
    retailMrp,
    baseSellingPrice,
    festivalSellingPrice,
    effectivePrice,
    festivalSavings,
    activeFestivalDiscount,
    mrpSavings,
    mrpDiscountPercentage,
    festivalDiscountPercentage,
    isFestivalPricingActive: active,
  };
}

/**
 * Validates that a design or mockup URL is a real persisted HTTPS URL (e.g., Cloudinary)
 * or local /mockups/ asset — NEVER a temporary browser blob: or data: URL.
 */
export function isValidPersistedDesignUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('blob:') || trimmed.startsWith('data:')) return false;
  return trimmed.startsWith('https://') || trimmed.startsWith('http://');
}

export function isValidMockupUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('blob:') || trimmed.startsWith('data:')) return false;
  return (
    trimmed.startsWith('/mockups/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  );
}

export function sanitizePlacement(raw: unknown): DesignPlacement {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_DESIGN_PLACEMENT };
  }
  const obj = raw as Record<string, unknown>;
  const clamp = (val: unknown, min: number, max: number, fallback: number) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n * 100) / 100));
  };

  return {
    xPct: clamp(obj.xPct, -50, 50, 0),
    yPct: clamp(obj.yPct, -50, 50, 0),
    scalePct: clamp(obj.scalePct, 15, 100, 70),
    rotation: clamp(obj.rotation, -45, 45, 0),
  };
}
