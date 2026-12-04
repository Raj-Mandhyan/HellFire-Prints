/**
 * Centralized Marketing Copy, Brand Personality & IIEST Shibpur Delivery Configuration.
 * All storefront sections consume this shared structure (populated from PostgreSQL StoreMarketingConfig)
 * so administrators can edit copy, toggle sections, verify savings claims, and manage campus delivery rules
 * from /admin/marketing without hardcoding claims across components.
 */

export type KitKatCampaignVariant = 'break' | 'treat' | 'happiness';

export interface StoreMarketingState {
  affordability: {
    enabled: boolean;
    /**
     * Must ONLY be enabled by Admin once verified against comparable poster printing services
     * and specifications (never publish unverified competitor price claims).
     */
    showSavingsClaim: boolean;
    maxSavingsPercent: number;
    eyebrow: string;
    headline: string;
    subheadline: string;
    savingsClaimText: string;
    ctaLine: string;
  };
  kitkatCampaign: {
    enabled: boolean;
    activeVariant: KitKatCampaignVariant;
    eyebrow: string;
    headline: string;
    body: string;
    ctaLabel: string;
    /** Maximum lowest-poster price (₹) at which the chocolate-break comparison stays truthful */
    maxEligiblePosterPrice: number;
    disclaimer: string;
  };
  emotionalBrand: {
    enabled: boolean;
    headline: string;
    subheadline: string;
    motivationLine: string;
  };
  familySection: {
    enabled: boolean;
    eyebrow: string;
    headline: string;
    body: string;
    closingLine: string;
    returningGreeting: string;
    completedOrderThanks: string;
  };
  delivery: {
    campusOnlyEnabled: boolean;
    announcementBadge: string;
    announcementHeadline: string;
    announcementSubtext: string;
    campusName: string;
    allowedPincodes: string[];
    checkoutHelperText: string;
  };
  sectionTaglines: {
    customPosterHeadline: string;
    customPosterSubtext: string;
    merchandiseHeadline: string;
    merchandiseSubtext: string;
    cartCheckoutNote: string;
    footerStatement: string;
  };
  updatedAt?: string;
}

export const KITKAT_CAMPAIGN_PRESETS: Record<
  KitKatCampaignVariant,
  { label: string; eyebrow: string; headline: string; body: string; ctaLabel: string }
> = {
  break: {
    label: 'Campaign 1: The KitKat Break',
    eyebrow: 'Give Your Walls a Break',
    headline: 'Some posters cost about as much as your KitKat break.',
    body: 'Buying a KitKat? Absolutely. Breaks are necessary. Now imagine coming back to a room that actually feels like YOU — your favourite anime characters, movies, memories, and inspirations right on your walls.',
    ctaLabel: 'Explore Posters',
  },
  treat: {
    label: 'Campaign 2: A Little Treat for Your Walls',
    eyebrow: 'A Little Treat for Your Walls',
    headline: 'Your chocolate lasts a few minutes. Your favourite poster stays with you.',
    body: 'For roughly the price of an everyday chocolate break, turn a plain room corner into something worth looking at every single day.',
    ctaLabel: 'Find Your Print',
  },
  happiness: {
    label: 'Campaign 3: Small Price. Big Personality.',
    eyebrow: 'Small Price. Big Personality.',
    headline: "What's the price of a little happiness? Sometimes, just the price of a chocolate.",
    body: 'Stop saving art to your phone gallery and give your walls something worth remembering — starting at everyday pocket-friendly prices.',
    ctaLabel: 'Upgrade Your Wall',
  },
};

export const CATEGORY_CONTEXTUAL_LINES: Record<string, string> = {
  anime: 'For the characters who became more than just characters.',
  gaming: 'Bring your favourite fictional worlds into your real one.',
  movies: 'Some legends deserve more than a place in your watchlist.',
  supercars: 'Dream machines belong on your wall, not just your lock screen.',
  cars: 'Dream machines belong on your wall, not just your lock screen.',
  bauhaus: 'An empty wall is just an unfinished canvas.',
  minimalist: 'Your room. Your aesthetic. Your rules.',
  music: 'The soundtrack of your life, framed in ink.',
  motivational: 'Turn empty walls into something that fuels every morning.',
  aesthetic: 'Make ordinary walls extraordinarily yours.',
  default: 'Find the poster that feels like YOU.',
};

export function getCategoryContextualLine(categoryName?: string | null): string {
  if (!categoryName) return CATEGORY_CONTEXTUAL_LINES.default;
  const key = categoryName.trim().toLowerCase();
  for (const [pattern, line] of Object.entries(CATEGORY_CONTEXTUAL_LINES)) {
    if (pattern !== 'default' && key.includes(pattern)) {
      return line;
    }
  }
  return CATEGORY_CONTEXTUAL_LINES.default;
}

export const DEFAULT_STORE_MARKETING_STATE: StoreMarketingState = {
  affordability: {
    enabled: true,
    // Defaults to false until Admin explicitly verifies competitor pricing & toggles ON
    showSavingsClaim: false,
    maxSavingsPercent: 35,
    eyebrow: 'More Art. Less Spending.',
    headline: 'Premium-looking walls. Surprisingly affordable prices.',
    subheadline:
      "Your favourite art shouldn't come with an expensive price tag. Why spend more when your walls can look this good for less?",
    savingsClaimText:
      'Our posters cost up to {percent}% less than comparable poster printing services.',
    ctaLine: "That poster you've been thinking about? This is your sign.",
  },
  kitkatCampaign: {
    enabled: true,
    activeVariant: 'break',
    eyebrow: KITKAT_CAMPAIGN_PRESETS.break.eyebrow,
    headline: KITKAT_CAMPAIGN_PRESETS.break.headline,
    body: KITKAT_CAMPAIGN_PRESETS.break.body,
    ctaLabel: KITKAT_CAMPAIGN_PRESETS.break.ctaLabel,
    maxEligiblePosterPrice: 35,
    disclaimer:
      'Independent everyday price comparison only. Hellfire Prints is not affiliated with, sponsored by, or endorsed by KitKat or its manufacturer.',
  },
  emotionalBrand: {
    enabled: true,
    headline: "Your walls tell a story. Make sure it's yours.",
    subheadline:
      'Some things are too special to remain just on your screen. Turn empty walls into something that feels like home.',
    motivationLine: 'Stop saving it to your wishlist. Give it a wall.',
  },
  familySection: {
    enabled: true,
    eyebrow: 'The Hellfire Prints Family',
    headline: 'Once a Hellfire customer, always part of the family.',
    body: "You didn't just buy a poster. You became part of our story. Every wall we help transform makes our journey more meaningful. Our prints may reach your walls, but your support stays with us.",
    closingLine: 'Different tastes. Different stories. One Hellfire family.',
    returningGreeting: 'Welcome back to the Hellfire family.',
    completedOrderThanks:
      'To everyone who has trusted us with their walls — thank you. Ready to give your room another upgrade?',
  },
  delivery: {
    campusOnlyEnabled: true,
    announcementBadge: 'IIEST Shibpur Campus Delivery',
    announcementHeadline: 'DELIVERY AVAILABLE INSIDE IIEST SHIBPUR ONLY.',
    announcementSubtext:
      "IIEST Shibpur, we've got your walls covered! Currently delivering within IIEST Shibpur campus only — right to your hostel, hall, quarters, or department.",
    campusName: 'IIEST Shibpur',
    allowedPincodes: ['711103'],
    checkoutHelperText:
      'Enter your IIEST Shibpur Hostel / Hall / Quarter / Department & Room number with PIN code 711103.',
  },
  sectionTaglines: {
    customPosterHeadline: 'Your imagination. Your design. Our prints.',
    customPosterSubtext: 'Something you created deserves a place on your wall.',
    merchandiseHeadline: 'Wear what you love. Make it yours.',
    merchandiseSubtext: "Your style shouldn't look like everyone else's.",
    cartCheckoutNote: "You're one step closer to making your space yours.",
    footerStatement: 'Hellfire Prints — Turning blank spaces into personal stories.',
  },
};

export function formatSavingsClaim(template: string, percent: number): string {
  const safePercent = Math.min(60, Math.max(5, Math.round(Number(percent) || 35)));
  return (template || DEFAULT_STORE_MARKETING_STATE.affordability.savingsClaimText).replace(
    /\{percent\}/gi,
    String(safePercent)
  );
}

/**
 * Deep-merges partial JSON from PostgreSQL with safe defaults so missing keys never crash rendering.
 */
export function normalizeStoreMarketingState(
  raw: unknown,
  updatedAt?: Date | string
): StoreMarketingState {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_STORE_MARKETING_STATE;

  const mergeObj = <T extends Record<string, unknown>>(base: T, patch: unknown): T => {
    if (!patch || typeof patch !== 'object') return { ...base };
    const p = patch as Record<string, unknown>;
    const out: Record<string, unknown> = { ...base };
    for (const key of Object.keys(base)) {
      if (p[key] !== undefined && p[key] !== null) {
        out[key] = p[key];
      }
    }
    return out as T;
  };

  const affordability = mergeObj(d.affordability, obj.affordability);
  affordability.maxSavingsPercent = Math.min(
    60,
    Math.max(5, Math.round(Number(affordability.maxSavingsPercent) || d.affordability.maxSavingsPercent))
  );
  affordability.enabled = Boolean(affordability.enabled);
  affordability.showSavingsClaim = Boolean(affordability.showSavingsClaim);

  const kitkatCampaign = mergeObj(d.kitkatCampaign, obj.kitkatCampaign);
  kitkatCampaign.enabled = Boolean(kitkatCampaign.enabled);
  if (!['break', 'treat', 'happiness'].includes(kitkatCampaign.activeVariant)) {
    kitkatCampaign.activeVariant = 'break';
  }
  kitkatCampaign.maxEligiblePosterPrice = Math.max(
    10,
    Number(kitkatCampaign.maxEligiblePosterPrice) || d.kitkatCampaign.maxEligiblePosterPrice
  );

  const emotionalBrand = mergeObj(d.emotionalBrand, obj.emotionalBrand);
  emotionalBrand.enabled = Boolean(emotionalBrand.enabled);

  const familySection = mergeObj(d.familySection, obj.familySection);
  familySection.enabled = Boolean(familySection.enabled);

  const delivery = mergeObj(d.delivery, obj.delivery);
  delivery.campusOnlyEnabled = Boolean(delivery.campusOnlyEnabled);
  if (Array.isArray(delivery.allowedPincodes)) {
    const cleanPins = Array.from(
      new Set(
        delivery.allowedPincodes
          .map((pin) => String(pin || '').replace(/\D/g, '').trim())
          .filter((pin) => pin.length >= 5)
      )
    );
    delivery.allowedPincodes = cleanPins.length > 0 ? cleanPins : [...d.delivery.allowedPincodes];
  } else {
    delivery.allowedPincodes = [...d.delivery.allowedPincodes];
  }

  const sectionTaglines = mergeObj(d.sectionTaglines, obj.sectionTaglines);

  return {
    affordability,
    kitkatCampaign,
    emotionalBrand,
    familySection,
    delivery,
    sectionTaglines,
    updatedAt:
      updatedAt instanceof Date
        ? updatedAt.toISOString()
        : typeof updatedAt === 'string'
          ? updatedAt
          : undefined,
  };
}

const IIEST_CAMPUS_KEYWORDS = [
  'iiest',
  'shibpur',
  'sibpur',
  'besu',
  'hostel',
  'hall',
  'richardson',
  'macdonald',
  'mcdonald',
  'sen hall',
  'sengupta',
  'wolfenden',
  'pandya',
  'nivedita',
  'williams',
  'lt williams',
  'quarter',
  'quarters',
  'department',
  'dept',
  'campus',
  'botanical',
  'be college',
  'b.e. college',
];

export interface CampusAddressInput {
  street?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
}

/**
 * Authoritative IIEST Shibpur Campus Delivery Eligibility Validator.
 * Shared across frontend Checkout UI and backend Server Actions (Razorpay + COD).
 */
export function validateCampusDeliveryEligibility(
  address: CampusAddressInput,
  deliveryConfig: StoreMarketingState['delivery'] = DEFAULT_STORE_MARKETING_STATE.delivery
): { eligible: boolean; error?: string } {
  if (!deliveryConfig.campusOnlyEnabled) {
    return { eligible: true };
  }

  const normalizedPin = String(address.postalCode || '').replace(/\D/g, '').trim();
  const allowedPins =
    deliveryConfig.allowedPincodes && deliveryConfig.allowedPincodes.length > 0
      ? deliveryConfig.allowedPincodes
      : ['711103'];

  const combinedText = `${address.street || ''} ${address.city || ''} ${address.state || ''}`.toLowerCase();

  // 1. Check PIN code strictly matches IIEST Shibpur campus PIN (711103)
  if (!allowedPins.includes(normalizedPin)) {
    return {
      eligible: false,
      error: `Delivery is currently available inside ${deliveryConfig.campusName} campus only (PIN ${allowedPins.join(' / ')}). PIN "${normalizedPin || 'missing'}" is outside our campus delivery zone.`,
    };
  }

  // 2. Check campus context (hostel/hall/department/IIEST Shibpur/campus identifier)
  const hasCampusIndicator = IIEST_CAMPUS_KEYWORDS.some((kw) => combinedText.includes(kw));
  if (!hasCampusIndicator) {
    return {
      eligible: false,
      error: `Please include your ${deliveryConfig.campusName} campus location (Hostel, Hall, Quarter, Department, or "IIEST Shibpur") in your delivery address. Delivery is currently available inside ${deliveryConfig.campusName} only.`,
    };
  }

  return { eligible: true };
}
