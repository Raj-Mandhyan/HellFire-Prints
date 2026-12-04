import prisma from '@/lib/prisma';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import ProductCatalog from '@/components/ProductCatalog';
import { Flame, ArrowRight, Monitor, Car, Film, Compass, Shirt, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { Prisma } from '@prisma/client';
import { getCurrentUser } from '@/lib/auth';
import UpdatesStrip from '@/components/UpdatesStrip';
import { COMPANY_UPDATES } from '@/lib/constants';
import ScrollReveal from '@/components/ScrollReveal';
import { getStorePricingConfig } from '@/lib/pricing-server';
import { getMerchandiseCatalog } from '@/lib/merchandise-server';
import { GARMENT_TYPE_LABELS, resolveMerchandiseSizePricing } from '@/lib/merchandise';
import { getStoreMarketingConfig } from '@/lib/marketing-server';
import {
  AffordabilityAndStoryStrip,
  CampusDeliveryStrip,
  HellfireFamilySection,
  KitKatBreakCampaign,
  ReturningFamilyGreeting,
} from '@/components/HomepageMarketingSections';

export const dynamic = 'force-dynamic';

type ProductWithRelations = Prisma.ProductGetPayload<{
  include: {
    category: true;
    inventory: true;
    images: true;
    variants: {
      include: {
        size: true;
      };
    };
    reviews: {
      select: {
        rating: true;
      };
    };
  };
}>;

export default async function Home() {
  const [user, pricingConfig, marketingConfig, merchandiseCatalog] = await Promise.all([
    getCurrentUser(),
    getStorePricingConfig(),
    getStoreMarketingConfig(),
    getMerchandiseCatalog({ includeInactive: false, includeDisabledSizes: false }).catch(() => ({
      products: [],
      pricingConfig: null,
    })),
  ]);
  const isAdmin = user?.role === 'ADMIN';
  const completedOrdersCount = user
    ? await prisma.order
        .count({
          where: {
            userId: user.id,
            orderStatus: { not: 'CANCELLED' },
          },
        })
        .catch(() => 0)
    : 0;

  // Compute lowest live poster price from authoritative StorePricingConfig (for KitKat & Affordability honesty)
  const lowestPosterPrice = (() => {
    const defaults = pricingConfig.sizePricingDefaults;
    const candidates = Object.values(defaults).map((tier) =>
      pricingConfig.isFestivalPricingActive
        ? tier.festivalSellingPrice
        : tier.baseSellingPrice
    );
    const minPrice = Math.min(...candidates.filter((n) => Number.isFinite(n) && n > 0));
    return Number.isFinite(minPrice) ? minPrice : 7;
  })();
  let products: ProductWithRelations[] = [];
  let errorMsg: string | null = null;

  try {
    // Fetch products dynamically from Neon PostgreSQL via Prisma Client
    products = await prisma.product.findMany({
      where: { active: true },
      include: {
        category: true,
        inventory: true,
        images: true,
        variants: {
          include: {
            size: true,
          },
        },
        reviews: {
          select: {
            rating: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  } catch (error: unknown) {
    console.error('Failed to load catalog products:', error);
    errorMsg = error instanceof Error ? error.message : String(error);
  }

  const activeMerch = merchandiseCatalog.products.filter((m) => m.sizes.length > 0);

  return (
    <div className="min-h-screen bg-transparent text-[#F5F5F5] flex flex-col font-sans selection:bg-[#C1121F] selection:text-white overflow-x-hidden">
      {/* Brand Navigation Header */}
      <Navbar />

      {/* =================================================================== */}
      {/* DEDICATED COMPACT MOBILE HERO (< 768px ONLY)                        */}
      {/* Preserves subtle red ambience + rising bubbles while saving space   */}
      {/* =================================================================== */}
      <section className="relative md:hidden pt-5 pb-5 px-3.5 border-b border-[#C1121F]/20 overflow-hidden bg-gradient-to-b from-[#1e060a]/65 via-[#0d0305]/40 to-transparent">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_20%,rgba(193,18,31,0.16),transparent_68%)] pointer-events-none" />

        <div className="relative space-y-3.5 text-left">
          {/* Compact Brand Pill */}
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#160608]/85 border border-[#C1121F]/30 rounded-full text-[9.5px] font-extrabold text-[#FF4D4D] tracking-widest uppercase backdrop-blur-md">
            <Flame className="w-3 h-3 text-[#C1121F] animate-pulse-fire shrink-0" />
            <span>Posters &amp; Custom Apparel India</span>
          </div>

          {/* Compact High-Impact Heading */}
          <div className="space-y-1.5">
            <h1 className="text-[28px] min-[390px]:text-[32px] font-black tracking-tight leading-[1.04] text-white uppercase">
              Fuel Your Walls.{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#C1121F] via-[#FF4D4D] to-[#f77f00] fiery-text-glow block">
                Ignite Your Style.
              </span>
            </h1>
            <p className="text-neutral-300/90 text-[12px] font-medium leading-snug max-w-sm">
              High-contrast wall posters &amp; custom-printed plain black T-Shirts and Hoodies.
            </p>
          </div>

          {/* Immediate Primary + Secondary Studio CTAs */}
          <div className="space-y-2 pt-0.5">
            <a
              href="#mobile-catalog"
              className="w-full inline-flex items-center justify-center gap-2 bg-gradient-to-r from-[#C1121F] to-[#FF4D4D] text-white py-3 px-4 rounded-xl font-black tracking-wider uppercase text-[11px] shadow-lg shadow-red-950/35 active:scale-[0.98] transition-transform"
            >
              Shop Posters
              <ArrowRight className="w-3.5 h-3.5" />
            </a>

            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/custom-poster"
                className="inline-flex items-center justify-center gap-1.5 bg-[#0a1226]/85 border border-[#287BFF]/40 text-sky-200 py-2.5 px-2.5 rounded-xl font-black tracking-wider uppercase text-[10px] active:scale-[0.97] transition-transform text-center"
              >
                <Sparkles className="w-3 h-3 text-[#00E5FF] shrink-0" />
                <span className="truncate">Custom Poster</span>
              </Link>

              <Link
                href="/merchandise"
                className="inline-flex items-center justify-center gap-1.5 bg-[#140e24]/85 border border-violet-500/40 text-violet-200 py-2.5 px-2.5 rounded-xl font-black tracking-wider uppercase text-[10px] active:scale-[0.97] transition-transform text-center"
              >
                <Shirt className="w-3 h-3 text-violet-400 shrink-0" />
                <span className="truncate">Tees &amp; Hoodies</span>
              </Link>
            </div>
          </div>

          {/* Compact Horizontal Category Quick Chips */}
          <div className="flex items-center gap-2 overflow-x-auto scrollbar-none -mx-3.5 px-3.5 pt-1">
            {[
              { label: 'Gaming', icon: Monitor },
              { label: 'Supercars', icon: Car },
              { label: 'Movies', icon: Film },
              { label: 'Bauhaus', icon: Compass },
            ].map((chip) => {
              const Icon = chip.icon;
              return (
                <Link
                  key={chip.label}
                  href={`/search?category=${encodeURIComponent(chip.label)}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#150709]/75 border border-[#C1121F]/20 text-[10px] font-black uppercase tracking-wider text-neutral-200 shrink-0 active:scale-95 transition-transform"
                >
                  <Icon className="w-3 h-3 text-[#C1121F]" />
                  {chip.label}
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* DESKTOP / LAPTOP HERO (>= 768px) — 100% UNCHANGED ORIGINAL          */}
      {/* =================================================================== */}
      <section className="hidden md:flex relative min-h-[90vh] items-center justify-center py-24 px-6 sm:px-12 border-b border-[#C1121F]/20 overflow-hidden bg-gradient-to-b from-[#1e060a]/65 via-[#0d0305]/45 to-transparent">
        {/* Subtle Crimson Atmospheric Radial Highlight */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(193,18,31,0.14),transparent_65%)] pointer-events-none" />

        {/* Cinematic Grid Pattern Overlay */}
        <div className="absolute inset-0 bg-[radial-gradient(rgba(193,18,31,0.045)_1.5px,transparent_1.5px)] bg-[size:28px_28px] opacity-75 pointer-events-none" />

        {/* Dynamic Atmospheric Glow Elements */}
        <div className="absolute top-[14%] left-[8%] w-[400px] h-[400px] rounded-full bg-[#C1121F]/14 blur-[135px] -z-10 pointer-events-none animate-glow-float-1" />
        <div className="absolute bottom-[14%] right-[8%] w-[460px] h-[460px] rounded-full bg-[#9b0e18]/12 blur-[150px] -z-10 pointer-events-none animate-glow-float-2" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[620px] h-[260px] rounded-full bg-[#C1121F]/6 blur-[160px] -z-10 pointer-events-none" />

        <div className="max-w-5xl mx-auto text-center space-y-8 relative">
          {/* Flame Icon Badge */}
          <div className="inline-flex items-center gap-2.5 px-4 py-2 bg-[#160608]/80 border border-[#C1121F]/30 rounded-full text-[10px] sm:text-xs font-extrabold text-[#FF4D4D] tracking-widest uppercase shadow-xl shadow-[#C1121F]/10 backdrop-blur-md animate-fade-in">
            <Flame className="w-4 h-4 text-[#C1121F] animate-pulse-fire" />
            Premium Poster Prints &amp; Custom Apparel India
          </div>

          {/* Main Hero Header */}
          <div
            className="space-y-5 animate-slide-up animation-delay-100 opacity-0 style-for-fade-in"
            style={{ animationFillMode: 'forwards' }}
          >
            <h1 className="text-4xl sm:text-6xl md:text-7xl lg:text-8xl font-black tracking-tight leading-none text-white uppercase select-none">
              Fuel Your Walls. <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#C1121F] via-[#FF4D4D] to-[#f77f00] fiery-text-glow">
                Ignite Your Style.
              </span>
            </h1>
            <p className="max-w-2xl mx-auto text-neutral-300/90 text-xs sm:text-sm md:text-base font-semibold leading-relaxed tracking-wide">
              Premium high-contrast poster art crafted for gamers, car enthusiasts, anime fans, movie buffs, and collectors — plus custom-printed plain black T-Shirts &amp; Hoodies designed by you.
            </p>
          </div>

          {/* Call to Actions */}
          <div
            className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3.5 pt-6 animate-slide-up animation-delay-200 opacity-0"
            style={{ animationFillMode: 'forwards' }}
          >
            <a
              href="#catalog"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-gradient-to-r from-[#C1121F] to-[#FF4D4D] text-white px-8 py-4 rounded-2xl font-black tracking-wider uppercase text-xs transition-all duration-300 hover:scale-105 active:scale-98 fiery-button-glow cursor-pointer"
            >
              Shop Posters
              <ArrowRight className="w-4 h-4" />
            </a>

            <Link
              href="/custom-poster"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#140709]/70 hover:bg-[#1e0a0d] border border-[#C1121F]/25 text-neutral-200 hover:text-white px-7 py-4 rounded-2xl font-black tracking-wider uppercase text-xs transition-all duration-300 hover:scale-105 hover:border-[#C1121F]/50 active:scale-98 backdrop-blur-sm"
            >
              Custom Poster Studio
            </Link>

            <Link
              href="/merchandise"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#120d1d]/80 hover:bg-[#1c1330] border border-violet-500/35 text-violet-200 hover:text-white px-7 py-4 rounded-2xl font-black tracking-wider uppercase text-xs transition-all duration-300 hover:scale-105 hover:border-violet-400/60 active:scale-98 backdrop-blur-sm shadow-lg shadow-violet-950/30"
            >
              <Shirt className="w-4 h-4 text-violet-400" />
              T-Shirts &amp; Hoodies
            </Link>

            {isAdmin && (
              <Link
                href="/test-db"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-neutral-950/60 hover:bg-neutral-900 border border-neutral-850 text-neutral-350 hover:text-white px-7 py-4 rounded-2xl font-black tracking-wider uppercase text-xs transition-all duration-300 hover:scale-105 hover:border-neutral-700 active:scale-98"
              >
                Database Status
              </Link>
            )}
          </div>

          {/* Category Icons quick indicator */}
          <div
            className="pt-14 grid grid-cols-2 md:grid-cols-4 max-w-3xl mx-auto gap-4 text-[10px] sm:text-xs text-neutral-300 uppercase tracking-widest font-black animate-fade-in animation-delay-300 opacity-0"
            style={{ animationFillMode: 'forwards' }}
          >
            <div className="flex items-center justify-center gap-3 py-4 bg-[#140608]/60 border border-[#C1121F]/20 rounded-2xl hover:border-[#C1121F]/45 hover:bg-[#1d080b]/70 hover:text-white transition-all duration-300 hover:scale-102 backdrop-blur-sm">
              <Monitor className="w-4 h-4 text-[#C1121F]" />
              Gaming
            </div>
            <div className="flex items-center justify-center gap-3 py-4 bg-[#140608]/60 border border-[#C1121F]/20 rounded-2xl hover:border-[#C1121F]/45 hover:bg-[#1d080b]/70 hover:text-white transition-all duration-300 hover:scale-102 backdrop-blur-sm">
              <Car className="w-4 h-4 text-[#C1121F]" />
              Supercars
            </div>
            <div className="flex items-center justify-center gap-3 py-4 bg-[#140608]/60 border border-[#C1121F]/20 rounded-2xl hover:border-[#C1121F]/45 hover:bg-[#1d080b]/70 hover:text-white transition-all duration-300 hover:scale-102 backdrop-blur-sm">
              <Film className="w-4 h-4 text-[#C1121F]" />
              Movies
            </div>
            <div className="flex items-center justify-center gap-3 py-4 bg-[#140608]/60 border border-[#C1121F]/20 rounded-2xl hover:border-[#C1121F]/45 hover:bg-[#1d080b]/70 hover:text-white transition-all duration-300 hover:scale-102 backdrop-blur-sm">
              <Compass className="w-4 h-4 text-[#C1121F]" />
              Bauhaus
            </div>
          </div>
        </div>
      </section>

      {/* Updates Strip Ticker */}
      <ScrollReveal fiery={false}>
        <UpdatesStrip updates={COMPANY_UPDATES} />
      </ScrollReveal>

      {/* Compact IIEST Shibpur Delivery Announcement Strip */}
      <CampusDeliveryStrip delivery={marketingConfig.delivery} />

      {/* Returning Customer Personalized Family Greeting (backed by real order history) */}
      {user?.name && (
        <ReturningFamilyGreeting
          userName={user.name}
          completedOrdersCount={completedOrdersCount}
          familySection={marketingConfig.familySection}
        />
      )}

      {/* Affordability + Emotional Brand Statement Pair */}
      <AffordabilityAndStoryStrip
        marketing={marketingConfig}
        lowestPosterPrice={lowestPosterPrice}
      />

      {/* Main Catalog / Content */}
      <main className="flex-1 bg-transparent relative">
        <div className="absolute inset-0 bg-[radial-gradient(rgba(193,18,31,0.025)_1px,transparent_1px)] bg-[size:32px_32px] pointer-events-none" />
        {errorMsg ? (
          <div className="max-w-4xl mx-auto my-16 p-8 bg-red-950/20 border border-red-900/50 text-red-200 rounded-3xl text-center space-y-3 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-16 h-16 rounded-full bg-red-950/30 blur-xl pointer-events-none" />
            <h3 className="font-extrabold uppercase text-lg text-red-400 tracking-wider">Database Offline</h3>
            <p className="text-xs font-mono text-neutral-400 bg-black/40 p-4 rounded-xl border border-red-950/30">{errorMsg}</p>
          </div>
        ) : (
          <ProductCatalog products={products} initialPricingConfig={pricingConfig} />
        )}

        {/* KitKat-Inspired Everyday Price Campaign (guarded by actual poster price) */}
        <KitKatBreakCampaign
          campaign={marketingConfig.kitkatCampaign}
          lowestPosterPrice={lowestPosterPrice}
        />

        {/* Dedicated Homepage Merchandise Section: T-Shirts & Hoodies (Separate from Posters) */}
        {activeMerch.length > 0 && (
          <>
            {/* Compact Mobile Merchandise Showcase (< 768px ONLY) */}
            <section className="md:hidden relative py-6 px-3.5 border-t border-[#C1121F]/15">
              <div className="rounded-2xl bg-gradient-to-br from-[#12121a]/95 via-[#0e0d15]/95 to-[#160e26]/95 border border-violet-500/25 p-4 shadow-xl relative overflow-hidden space-y-3.5">
                <div className="absolute -top-16 -right-16 w-44 h-44 rounded-full bg-violet-600/15 blur-[80px] pointer-events-none" />

                <div className="relative flex items-end justify-between gap-2">
                  <div>
                    <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-widest text-violet-300">
                      <Sparkles className="w-3 h-3 text-violet-400" />
                      Custom Apparel Studio
                    </span>
                    <h2 className="text-lg font-black uppercase tracking-tight text-white leading-tight mt-0.5">
                      T-Shirts &amp; <span className="text-violet-400">Hoodies</span>
                    </h2>
                  </div>
                  <Link
                    href="/merchandise"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-purple-600 text-white text-[10px] font-black uppercase tracking-wider shrink-0 active:scale-95"
                  >
                    Studio
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>

                <div className="relative grid grid-cols-2 gap-2.5">
                  {activeMerch.slice(0, 2).map((item) => {
                    const lowestPricing = item.sizes.reduce(
                      (best, s) => {
                        const res = resolveMerchandiseSizePricing(
                          s,
                          pricingConfig.isFestivalPricingActive
                        );
                        if (!best || res.effectivePrice < best.effectivePrice) return res;
                        return best;
                      },
                      null as ReturnType<typeof resolveMerchandiseSizePricing> | null
                    );
                    const queryType = item.type === 'HOODIE' ? 'hoodie' : 'tshirt';

                    return (
                      <Link
                        key={item.id}
                        href={`/merchandise?type=${queryType}`}
                        className="rounded-xl bg-[#0f0f17]/95 border border-white/10 p-2.5 flex flex-col gap-2 mobile-pressable"
                      >
                        <div className="relative aspect-square w-full rounded-lg bg-[#111116] border border-white/8 overflow-hidden">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.frontMockupUrl}
                            alt={item.name}
                            loading="lazy"
                            className="w-full h-full object-contain"
                          />
                          <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/80 text-[8px] font-bold uppercase tracking-wider text-violet-200">
                            Front &amp; Back
                          </span>
                        </div>
                        <div className="space-y-1">
                          <span className="text-[11px] font-black uppercase tracking-tight text-white block line-clamp-1">
                            {GARMENT_TYPE_LABELS[item.type]}
                          </span>
                          {lowestPricing && (
                            <div className="flex items-baseline gap-1.5">
                              <span className="text-sm font-mono font-black text-white">
                                ₹{lowestPricing.effectivePrice}
                              </span>
                              {lowestPricing.retailMrp > lowestPricing.effectivePrice && (
                                <span className="text-[9.5px] font-mono text-neutral-500 line-through">
                                  ₹{lowestPricing.retailMrp}
                                </span>
                              )}
                            </div>
                          )}
                          <span className="inline-flex items-center gap-1 text-[9.5px] font-black uppercase tracking-wider text-violet-300">
                            Customize
                            <ArrowRight className="w-3 h-3" />
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Desktop / Laptop Merchandise Showcase (>= 768px) — 100% UNCHANGED ORIGINAL */}
            <section className="hidden md:block relative py-20 px-6 sm:px-10 border-t border-[#C1121F]/15">
            <div className="max-w-7xl mx-auto">
              <div className="rounded-3xl bg-gradient-to-br from-[#12121a]/95 via-[#0e0d15]/95 to-[#150e24]/95 border border-violet-500/25 p-6 sm:p-10 shadow-2xl shadow-black/60 relative overflow-hidden">
                {/* Subtle Violet Ambient Glow inside the Merchandise Showcase */}
                <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-violet-600/15 blur-[110px] pointer-events-none" />
                <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-purple-700/12 blur-[110px] pointer-events-none" />

                <div className="relative flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
                  <div className="space-y-3 max-w-2xl">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-500/15 border border-violet-400/30 text-violet-300 text-[10px] font-black uppercase tracking-widest">
                      <Sparkles className="w-3.5 h-3.5 text-violet-400" />
                      Separate Apparel Studio · Plain Black Essentials
                    </div>
                    <h2 className="text-2xl sm:text-4xl font-black uppercase tracking-tight text-white">
                      Custom <span className="text-transparent bg-clip-text bg-gradient-to-r from-violet-400 to-fuchsia-400">T-Shirts &amp; Hoodies</span>
                    </h2>
                    <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed">
                      Upload independent Front &amp; Back artwork onto heavyweight plain black Half Sleeve T-Shirts and Fleece Hoodies. Position, scale, rotate, and preview both sides live before adding to your unified cart.
                    </p>
                  </div>

                  <Link
                    href="/merchandise"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-violet-900/40 transition-all hover:scale-[1.02] self-start lg:self-auto"
                  >
                    Open Apparel Studio
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>

                <div className="relative grid grid-cols-1 md:grid-cols-2 gap-6">
                  {activeMerch.slice(0, 2).map((item) => {
                    const lowestPricing = item.sizes.reduce(
                      (best, s) => {
                        const res = resolveMerchandiseSizePricing(
                          s,
                          pricingConfig.isFestivalPricingActive
                        );
                        if (!best || res.effectivePrice < best.effectivePrice) return res;
                        return best;
                      },
                      null as ReturnType<typeof resolveMerchandiseSizePricing> | null
                    );

                    const queryType = item.type === 'HOODIE' ? 'hoodie' : 'tshirt';

                    return (
                      <Link
                        key={item.id}
                        href={`/merchandise?type=${queryType}`}
                        className="group rounded-2xl bg-[#101018]/90 border border-white/10 hover:border-violet-400/50 p-5 flex flex-col sm:flex-row items-center gap-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-violet-950/30"
                      >
                        <div className="w-36 h-36 sm:w-40 sm:h-40 rounded-xl bg-[#111116] border border-white/10 overflow-hidden shrink-0 relative">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.frontMockupUrl}
                            alt={item.name}
                            className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-500"
                          />
                          <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/75 border border-white/10 text-[9px] font-bold uppercase tracking-wider text-neutral-300">
                            Front &amp; Back
                          </span>
                        </div>

                        <div className="flex-1 min-w-0 space-y-2.5 text-center sm:text-left">
                          <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                            <span className="px-2.5 py-0.5 rounded-full bg-violet-500/15 border border-violet-400/30 text-violet-300 text-[10px] font-black uppercase tracking-wider">
                              {GARMENT_TYPE_LABELS[item.type]}
                            </span>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                              Sizes {item.sizes[0]?.sizeCode}–{item.sizes[item.sizes.length - 1]?.sizeCode}
                            </span>
                          </div>

                          <h3 className="text-lg font-black uppercase tracking-tight text-white group-hover:text-violet-300 transition-colors">
                            {item.name}
                          </h3>

                          <p className="text-xs text-neutral-400 line-clamp-2">
                            {item.description}
                          </p>

                          {lowestPricing && (
                            <div className="pt-1 flex items-center justify-center sm:justify-between gap-3 flex-wrap">
                              <div className="flex items-baseline gap-2">
                                <span className="text-xs text-neutral-400 font-semibold">From</span>
                                <span className="text-xl font-black text-white">
                                  ₹{lowestPricing.effectivePrice}
                                </span>
                                {lowestPricing.retailMrp > lowestPricing.effectivePrice && (
                                  <span className="text-xs text-neutral-500 line-through">
                                    ₹{lowestPricing.retailMrp}
                                  </span>
                                )}
                                {lowestPricing.mrpDiscountPercentage > 0 && (
                                  <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400">
                                    {lowestPricing.mrpDiscountPercentage}% OFF
                                  </span>
                                )}
                              </div>
                              <span className="inline-flex items-center gap-1 text-xs font-black uppercase tracking-wider text-violet-300 group-hover:text-violet-200">
                                Customize
                                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                              </span>
                            </div>
                          )}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
          </>
        )}

        {/* Dedicated Hellfire Prints Family & Customer Appreciation Section */}
        <HellfireFamilySection familySection={marketingConfig.familySection} />
      </main>

      {/* Footer */}
      <Footer />
    </div>
  );
}
