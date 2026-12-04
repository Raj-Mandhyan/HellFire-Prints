import React from 'react';
import Link from 'next/link';
import {
  MapPin,
  Sparkles,
  Heart,
  ArrowRight,
  Tag,
  Flame,
  Coffee,
} from 'lucide-react';
import {
  formatSavingsClaim,
  StoreMarketingState,
} from '@/lib/marketing';

/**
 * Compact IIEST Shibpur Campus Delivery Announcement Strip (Homepage top).
 */
export function CampusDeliveryStrip({
  delivery,
}: {
  delivery: StoreMarketingState['delivery'];
}) {
  if (!delivery.campusOnlyEnabled) return null;

  return (
    <div className="max-w-7xl mx-auto px-3.5 md:px-6 pt-3 md:pt-5">
      <div className="rounded-xl md:rounded-2xl bg-[#160609]/90 border border-[#C1121F]/35 px-3.5 py-2.5 md:px-5 md:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-sm backdrop-blur-sm">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <span className="p-1.5 rounded-lg bg-[#C1121F]/20 border border-[#C1121F]/35 text-[#FF4D4D] shrink-0 mt-0.5 sm:mt-0">
            <MapPin className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0">
            <p className="text-[10.5px] md:text-xs font-black uppercase tracking-wider text-white leading-snug">
              {delivery.announcementHeadline}
            </p>
            <p className="text-[10.5px] md:text-[11px] text-neutral-300 leading-snug line-clamp-2 sm:line-clamp-1">
              {delivery.announcementSubtext}
            </p>
          </div>
        </div>
        <Link
          href="/shipping-policy"
          className="text-[10px] font-black uppercase tracking-widest text-[#FF4D4D] hover:text-white transition-colors shrink-0 self-end sm:self-center"
        >
          Delivery Info →
        </Link>
      </div>
    </div>
  );
}

/**
 * Personalized Returning Customer Banner — strictly driven by real Prisma order count.
 * Never fabricates past purchases for new accounts with 0 orders.
 */
export function ReturningFamilyGreeting({
  userName,
  completedOrdersCount,
  familySection,
}: {
  userName: string;
  completedOrdersCount: number;
  familySection: StoreMarketingState['familySection'];
}) {
  if (!familySection.enabled || !userName) return null;
  const firstName = userName.trim().split(/\s+/)[0] || 'Friend';

  return (
    <div className="max-w-7xl mx-auto px-3.5 md:px-6 pt-3">
      <div className="rounded-xl md:rounded-2xl bg-gradient-to-r from-[#17060a]/90 via-[#120508]/90 to-[#18070b]/90 border border-[#C1121F]/25 px-4 py-2.5 md:px-5 md:py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Heart className="w-4 h-4 text-[#FF4D4D] shrink-0" />
          <p className="text-[11px] md:text-xs text-neutral-200 leading-snug">
            {completedOrdersCount > 0 ? (
              <>
                <span className="font-black text-white">
                  {familySection.returningGreeting.replace(/\.$/, '')}, {firstName}.
                </span>{' '}
                <span className="text-neutral-300 hidden sm:inline">
                  {familySection.completedOrderThanks}
                </span>
                <span className="text-neutral-300 sm:hidden">
                  Ready to give your walls another upgrade?
                </span>
              </>
            ) : (
              <>
                <span className="font-black text-white">Welcome, {firstName}.</span>{' '}
                <span className="text-neutral-300">
                  Your next favourite print might be waiting for you.
                </span>
              </>
            )}
          </p>
        </div>
        <Link
          href="/account"
          className="text-[10px] font-black uppercase tracking-wider text-[#FF4D4D] hover:text-white shrink-0"
        >
          {completedOrdersCount > 0 ? 'My Orders' : 'Account'}
        </Link>
      </div>
    </div>
  );
}

/**
 * Compact Affordability + Emotional Brand Statement Pair (Desktop balanced 2-col, Mobile tight cards).
 */
export function AffordabilityAndStoryStrip({
  marketing,
  lowestPosterPrice,
}: {
  marketing: StoreMarketingState;
  lowestPosterPrice: number;
}) {
  const showAffordability = marketing.affordability.enabled;
  const showEmotional = marketing.emotionalBrand.enabled;
  if (!showAffordability && !showEmotional) return null;

  return (
    <section className="max-w-7xl mx-auto px-3.5 md:px-6 pt-5 md:pt-8 pb-2">
      <div
        className={`grid grid-cols-1 ${
          showAffordability && showEmotional ? 'md:grid-cols-2' : ''
        } gap-3.5 md:gap-5`}
      >
        {/* Affordability Card */}
        {showAffordability && (
          <div className="rounded-2xl md:rounded-3xl bg-[#110608]/85 border border-[#C1121F]/22 p-4 md:p-6 flex flex-col justify-between gap-3 backdrop-blur-sm relative overflow-hidden">
            <div className="absolute -top-12 -right-12 w-32 h-32 rounded-full bg-[#C1121F]/10 blur-3xl pointer-events-none" />
            <div className="relative space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 text-[9.5px] md:text-[10px] font-black uppercase tracking-widest text-[#FF4D4D]">
                  <Tag className="w-3 h-3 text-[#C1121F]" />
                  {marketing.affordability.eyebrow}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#C1121F]/15 border border-[#C1121F]/35 text-[10px] font-mono font-black text-white">
                  Posters from ₹{lowestPosterPrice}
                </span>
              </div>

              <h2 className="text-base md:text-xl font-black tracking-tight text-white leading-snug">
                {marketing.affordability.headline}
              </h2>

              <p className="text-[11.5px] md:text-xs text-neutral-300 leading-relaxed">
                {marketing.affordability.subheadline}
              </p>

              {/* Verified Competitor Savings Claim — rendered ONLY when Admin explicitly verifies & enables */}
              {marketing.affordability.showSavingsClaim && (
                <div className="pt-1">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-950/40 border border-emerald-700/40 text-[10.5px] font-bold text-emerald-300">
                    <Sparkles className="w-3 h-3 text-emerald-400 shrink-0" />
                    {formatSavingsClaim(
                      marketing.affordability.savingsClaimText,
                      marketing.affordability.maxSavingsPercent
                    )}
                  </span>
                </div>
              )}
            </div>

            <p className="relative text-[10.5px] font-bold text-neutral-400 pt-2 border-t border-white/[0.06]">
              {marketing.affordability.ctaLine}
            </p>
          </div>
        )}

        {/* Emotional Brand Statement Card */}
        {showEmotional && (
          <div className="rounded-2xl md:rounded-3xl bg-[#110608]/85 border border-white/10 p-4 md:p-6 flex flex-col justify-between gap-3 backdrop-blur-sm relative overflow-hidden">
            <div className="absolute -bottom-12 -left-12 w-32 h-32 rounded-full bg-[#f77f00]/8 blur-3xl pointer-events-none" />
            <div className="relative space-y-2">
              <span className="inline-flex items-center gap-1.5 text-[9.5px] md:text-[10px] font-black uppercase tracking-widest text-amber-300/90">
                <Flame className="w-3 h-3 text-[#FF4D4D]" />
                Make Your Space Yours
              </span>

              <h2 className="text-base md:text-xl font-black tracking-tight text-white leading-snug">
                {marketing.emotionalBrand.headline}
              </h2>

              <p className="text-[11.5px] md:text-xs text-neutral-300 leading-relaxed">
                {marketing.emotionalBrand.subheadline}
              </p>
            </div>

            <div className="relative flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
              <p className="text-[10.5px] font-bold text-neutral-400">
                {marketing.emotionalBrand.motivationLine}
              </p>
              <a
                href="#catalog"
                className="hidden md:inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-[#FF4D4D] hover:text-white shrink-0"
              >
                Explore
                <ArrowRight className="w-3 h-3" />
              </a>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * KitKat-Inspired Witty Everyday-Price Campaign Section.
 * Strictly independent text comparison (zero third-party logos/imagery) and
 * dynamically guarded by actual lowest poster price <= maxEligiblePosterPrice.
 */
export function KitKatBreakCampaign({
  campaign,
  lowestPosterPrice,
}: {
  campaign: StoreMarketingState['kitkatCampaign'];
  lowestPosterPrice: number;
}) {
  if (!campaign.enabled) return null;
  if (lowestPosterPrice > campaign.maxEligiblePosterPrice) return null;

  return (
    <section className="max-w-7xl mx-auto px-3.5 md:px-6 py-5 md:py-10">
      <div className="rounded-2xl md:rounded-3xl bg-gradient-to-br from-[#1b060a]/95 via-[#120508]/95 to-[#1f0a0c]/95 border border-[#C1121F]/35 p-5 sm:p-7 md:p-9 relative overflow-hidden shadow-xl">
        {/* Subtle Warm Crimson Glow (no third-party artwork) */}
        <div className="absolute -top-20 -right-20 w-56 h-56 rounded-full bg-[#C1121F]/16 blur-[90px] pointer-events-none" />
        <div className="absolute -bottom-16 -left-16 w-48 h-48 rounded-full bg-[#f77f00]/10 blur-[85px] pointer-events-none" />

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5 md:gap-8">
          <div className="space-y-2.5 md:space-y-3 max-w-2xl">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#C1121F]/20 border border-[#C1121F]/40 text-[9.5px] md:text-[10px] font-black uppercase tracking-widest text-[#FF6B6B]">
                <Coffee className="w-3 h-3 text-[#FF4D4D]" />
                {campaign.eyebrow}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-white/[0.05] border border-white/10 text-[10px] font-mono font-bold text-neutral-200">
                Starting at ₹{lowestPosterPrice}
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl md:text-3xl font-black tracking-tight text-white leading-tight">
              {campaign.headline}
            </h2>

            <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed">
              {campaign.body}
            </p>

            <p className="text-[9.5px] text-neutral-500 leading-snug pt-0.5">
              *{campaign.disclaimer}
            </p>
          </div>

          <div className="flex sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2.5 shrink-0">
            <a
              href="#mobile-catalog"
              className="md:hidden inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-[#C1121F] to-[#FF4D4D] text-white text-[11px] font-black uppercase tracking-wider shadow-lg shadow-red-950/35 active:scale-95"
            >
              {campaign.ctaLabel}
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
            <a
              href="#catalog"
              className="hidden md:inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-[#C1121F] to-[#FF4D4D] text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-red-950/40 hover:scale-[1.02] transition-transform fiery-button-glow"
            >
              {campaign.ctaLabel}
              <ArrowRight className="w-4 h-4" />
            </a>
            <span className="text-[10px] font-bold text-neutral-400 text-center lg:text-right">
              Give your walls a break from being boring.
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Dedicated "Hellfire Prints Family" Customer Appreciation Section.
 * Warm, authentic brand gratitude — zero fake testimonials, reviews, or fabricated numbers.
 */
export function HellfireFamilySection({
  familySection,
}: {
  familySection: StoreMarketingState['familySection'];
}) {
  if (!familySection.enabled) return null;

  return (
    <section className="max-w-7xl mx-auto px-3.5 md:px-6 pt-4 pb-10 md:py-14">
      <div className="rounded-2xl md:rounded-3xl bg-[#100507]/85 border border-[#C1121F]/20 p-5 sm:p-8 md:p-10 text-center relative overflow-hidden backdrop-blur-sm">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-[2px] bg-gradient-to-r from-transparent via-[#C1121F]/70 to-transparent" />
        <div className="max-w-2xl mx-auto space-y-3 md:space-y-4">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#C1121F]/12 border border-[#C1121F]/30 text-[9.5px] md:text-[10px] font-black uppercase tracking-widest text-[#FF4D4D]">
            <Heart className="w-3 h-3 text-[#C1121F] fill-[#C1121F]/40" />
            {familySection.eyebrow}
          </div>

          <h2 className="text-xl sm:text-2xl md:text-3xl font-black tracking-tight text-white leading-tight">
            {familySection.headline}
          </h2>

          <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed">
            {familySection.body}
          </p>

          <p className="text-[11px] sm:text-xs font-black uppercase tracking-widest text-[#FF4D4D] pt-1">
            {familySection.closingLine}
          </p>
        </div>
      </div>
    </section>
  );
}
