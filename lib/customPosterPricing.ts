import {
  RETAIL_MRP_SIZE_PRICES,
  BASE_SELLING_SIZE_PRICES,
  FESTIVAL_SIZE_PRICES,
  SizePricingDefaultsMap,
  DEFAULT_SIZE_PRICING_MAP,
  getSizePricing,
} from './pricing';

export interface CustomPosterSizeOption {
  name: 'A6' | 'A5' | 'A4' | 'A3';
  dimensions: string;
  aspectRatio: number;
  retailMrp: number;
  baseSellingPrice: number;
  festivalSellingPrice: number;
  price: number;
  originalPrice: number;
  festivalPrice: number;
  savings: number;
  mrpSavings: number;
}

export function buildPosterSizes(
  sizeDefaults: SizePricingDefaultsMap = DEFAULT_SIZE_PRICING_MAP
): CustomPosterSizeOption[] {
  const specs: Array<{ name: 'A6' | 'A5' | 'A4' | 'A3'; dimensions: string; aspectRatio: number }> = [
    { name: 'A6', dimensions: '10.5 × 14.8 cm', aspectRatio: 10.5 / 14.8 },
    { name: 'A5', dimensions: '14.8 × 21 cm', aspectRatio: 14.8 / 21 },
    { name: 'A4', dimensions: '21 × 29.7 cm', aspectRatio: 21 / 29.7 },
    { name: 'A3', dimensions: '29.7 × 42 cm', aspectRatio: 29.7 / 42 },
  ];

  return specs.map((spec) => {
    const tier = sizeDefaults[spec.name] ?? {
      retailMrp: RETAIL_MRP_SIZE_PRICES[spec.name],
      baseSellingPrice: BASE_SELLING_SIZE_PRICES[spec.name],
      festivalSellingPrice: FESTIVAL_SIZE_PRICES[spec.name],
    };

    return {
      ...spec,
      retailMrp: tier.retailMrp,
      baseSellingPrice: tier.baseSellingPrice,
      festivalSellingPrice: tier.festivalSellingPrice,
      price: tier.baseSellingPrice,
      originalPrice: tier.baseSellingPrice,
      festivalPrice: tier.festivalSellingPrice,
      savings: Math.max(0, tier.baseSellingPrice - tier.festivalSellingPrice),
      mrpSavings: Math.max(0, tier.retailMrp - tier.baseSellingPrice),
    };
  });
}

export const POSTER_SIZES: CustomPosterSizeOption[] = buildPosterSizes(DEFAULT_SIZE_PRICING_MAP);

export const PAPER_TYPES = [
  { name: 'Matte', additionalPrice: 0 },
  { name: 'Glossy', additionalPrice: 0 },
  { name: 'Premium Heavyweight', additionalPrice: 0 },
];

export function calculateCustomPosterPrice(
  config: {
    sizeName: string;
    paperType?: string;
  },
  isFestivalPricingActive: boolean = false,
  sizeDefaults?: SizePricingDefaultsMap
): number {
  const details = getSizePricing(
    config.sizeName || 'A4',
    isFestivalPricingActive,
    undefined,
    sizeDefaults
  );
  return details.effectivePrice;
}

export function getCustomPosterPricingDetails(
  sizeName: string = 'A4',
  isFestivalPricingActive: boolean = false,
  sizeDefaults?: SizePricingDefaultsMap
) {
  return getSizePricing(sizeName || 'A4', isFestivalPricingActive, undefined, sizeDefaults);
}
