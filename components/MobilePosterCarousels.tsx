'use client';

import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import Link from 'next/link';
import Image from './SafeImage';
import {
  ChevronLeft,
  ChevronRight,
  Search,
  X,
  Sparkles,
  Star,
  ArrowRight,
  SlidersHorizontal,
} from 'lucide-react';
import { Prisma } from '@prisma/client';
import { getVariantPricing, StorePricingState } from '@/lib/pricing';
import { getCategoryContextualLine } from '@/lib/marketing';
import { useCart } from '@/context/CartContext';

export type CatalogProductWithRelations = Prisma.ProductGetPayload<{
  include: {
    category: true;
    inventory: true;
    images: true;
    reviews: {
      select: {
        rating: true;
      };
    };
  };
}> & {
  festivalPrice?: number | null;
  variants?: Array<{
    price?: number | null;
    retailMrp?: number | null;
    baseSellingPrice?: number | null;
    festivalSellingPrice?: number | null;
    size?: {
      name: string;
    } | null;
  }>;
};

interface MobilePosterCardProps {
  product: CatalogProductWithRelations;
  pricingConfig: StorePricingState;
  compactGrid?: boolean;
}

export function MobilePosterCard({
  product,
  pricingConfig,
  compactGrid = false,
}: MobilePosterCardProps) {
  const isFestivalActive = pricingConfig.isFestivalPricingActive;
  const festivalLabel = pricingConfig.festivalLabel || 'Festival';
  const sizeDefaults = pricingConfig.sizePricingDefaults;

  const a4Variant = product.variants?.find((v) => v.size?.name === 'A4');
  const a4Pricing = getVariantPricing(
    a4Variant,
    product.price,
    isFestivalActive,
    product.MRP,
    product.festivalPrice,
    sizeDefaults
  );

  const primaryImage = useMemo(() => {
    if (!product.images || product.images.length === 0) {
      return 'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=400&q=80';
    }
    const sorted = [...product.images].sort((a, b) => a.sortOrder - b.sortOrder);
    return sorted[0].url;
  }, [product.images]);

  const ratingAverage = useMemo(() => {
    const list = product.reviews || [];
    if (list.length === 0) return null;
    const sum = list.reduce((acc, r) => acc + r.rating, 0);
    return (sum / list.length).toFixed(1);
  }, [product.reviews]);

  const stock = product.inventory?.quantity ?? 0;

  return (
    <Link
      href={`/product/${product.slug}`}
      className={`group relative flex flex-col bg-[#11080a]/90 border border-white/[0.08] rounded-2xl overflow-hidden shadow-md mobile-pressable ${
        compactGrid
          ? 'w-full'
          : 'w-[148px] min-[360px]:w-[158px] min-[400px]:w-[168px] shrink-0 snap-start'
      }`}
    >
      {/* Crisp 3:4 Poster Image */}
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-neutral-950">
        <Image
          src={primaryImage}
          alt={product.title}
          fill
          sizes="(max-width: 767px) 180px, 250px"
          loading="lazy"
          className="object-cover"
        />

        {/* Subtle bottom scrim for legibility */}
        <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/75 via-black/25 to-transparent pointer-events-none" />

        {/* Compact Discount Badge */}
        {a4Pricing.mrpDiscountPercentage > 0 && (
          <span className="absolute top-2 left-2 z-10 inline-flex items-center gap-0.5 bg-gradient-to-r from-[#C1121F] to-[#FF4D4D] text-white text-[8.5px] font-black uppercase px-1.5 py-0.5 rounded-md tracking-wider shadow">
            {isFestivalActive && <Sparkles className="w-2 h-2" />}
            {a4Pricing.mrpDiscountPercentage}% OFF
          </span>
        )}

        {/* Rating Pill (only when reviews exist) */}
        {ratingAverage && (
          <span className="absolute bottom-2 left-2 z-10 inline-flex items-center gap-0.5 bg-black/75 backdrop-blur-sm border border-white/10 px-1.5 py-0.5 rounded-md text-[8.5px] font-mono font-bold text-neutral-200">
            <Star className="w-2.5 h-2.5 text-amber-400 fill-amber-400" />
            {ratingAverage}
          </span>
        )}

        {/* Out of stock indicator (only when out of stock to avoid visual clutter) */}
        {stock <= 0 && (
          <span className="absolute bottom-2 right-2 z-10 bg-red-950/90 border border-red-800/70 text-red-300 text-[8px] font-black uppercase px-1.5 py-0.5 rounded-md">
            Sold Out
          </span>
        )}
      </div>

      {/* Compact Card Details */}
      <div className="p-2.5 flex-1 flex flex-col justify-between gap-1.5">
        <div>
          {isFestivalActive && a4Pricing.festivalSavings > 0 && (
            <span className="text-[8px] font-black uppercase tracking-wider text-emerald-400 block mb-0.5 truncate">
              {festivalLabel}
            </span>
          )}
          <h3 className="font-extrabold text-white text-[12px] leading-snug line-clamp-1">
            {product.title}
          </h3>
        </div>

        <div className="flex items-center justify-between gap-1 pt-1 border-t border-white/[0.06]">
          <div className="flex items-baseline gap-1 min-w-0">
            <span className="text-[14px] font-mono font-black text-white leading-none">
              ₹{a4Pricing.effectivePrice}
            </span>
            {a4Pricing.retailMrp > a4Pricing.effectivePrice && (
              <span className="text-[9.5px] font-mono text-neutral-500 line-through truncate">
                ₹{a4Pricing.retailMrp}
              </span>
            )}
          </div>
          <span className="px-2 py-1 rounded-lg bg-[#C1121F]/20 border border-[#C1121F]/40 text-[#FF4D4D] text-[9px] font-black uppercase tracking-wider shrink-0">
            View
          </span>
        </div>
      </div>
    </Link>
  );
}

interface CategoryCarouselRowProps {
  categoryName: string;
  products: CatalogProductWithRelations[];
  pricingConfig: StorePricingState;
}

const INITIAL_BATCH = 6;
const BATCH_INCREMENT = 6;

function CategoryCarouselRow({
  categoryName,
  products,
  pricingConfig,
}: CategoryCarouselRowProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [visibleCount, setVisibleCount] = useState(() =>
    Math.min(INITIAL_BATCH, products.length)
  );
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(products.length > 2);

  const hasHiddenMore = visibleCount < products.length;
  const remainingHidden = Math.max(0, products.length - visibleCount);

  const visibleProducts = useMemo(
    () => products.slice(0, visibleCount),
    [products, visibleCount]
  );

  const syncScrollState = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const left = el.scrollLeft;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    setCanScrollLeft(left > 8);
    setCanScrollRight(left < maxScroll - 8 || visibleCount < products.length);

    // Progressive touch-swipe reveal: when user swipes near right edge, reveal next batch smoothly
    if (maxScroll > 0 && maxScroll - left < 180 && visibleCount < products.length) {
      setVisibleCount((prev) => Math.min(products.length, prev + BATCH_INCREMENT));
    }
  }, [visibleCount, products.length]);

  useEffect(() => {
    const frame = requestAnimationFrame(syncScrollState);
    return () => cancelAnimationFrame(frame);
  }, [syncScrollState, visibleProducts.length]);

  const handlePrev = () => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(220, Math.round(el.clientWidth * 0.78));
    el.scrollBy({ left: -step, behavior: 'smooth' });
  };

  const handleNext = () => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(220, Math.round(el.clientWidth * 0.78));
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);

    // If approaching end of currently loaded items, expand batch first, then slide smoothly
    if (el.scrollLeft + step >= maxScroll - 40 && visibleCount < products.length) {
      setVisibleCount((prev) => Math.min(products.length, prev + BATCH_INCREMENT));
      requestAnimationFrame(() => {
        trackRef.current?.scrollBy({ left: step, behavior: 'smooth' });
      });
    } else {
      el.scrollBy({ left: step, behavior: 'smooth' });
    }
  };

  return (
    <div className="space-y-2.5">
      {/* Category Header Row */}
      <div className="flex items-center justify-between px-3.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-1 h-4 rounded-full bg-gradient-to-b from-[#C1121F] to-[#FF4D4D] shrink-0" />
          <h3 className="text-[14px] font-black uppercase tracking-wide text-white truncate">
            {categoryName}
          </h3>
          <span className="text-[10px] font-mono font-bold text-neutral-500 shrink-0">
            ({products.length})
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Inline Compact Prev/Next Arrow Controls */}
          <button
            type="button"
            onClick={handlePrev}
            disabled={!canScrollLeft}
            aria-label={`Scroll ${categoryName} left`}
            className={`w-7 h-7 rounded-full border flex items-center justify-center transition-all cursor-pointer active:scale-90 ${
              canScrollLeft
                ? 'bg-[#17090b] border-[#C1121F]/40 text-white shadow-sm'
                : 'bg-neutral-950/60 border-white/8 text-neutral-600 opacity-45 cursor-not-allowed'
            }`}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleNext}
            disabled={!canScrollRight}
            aria-label={`Scroll ${categoryName} right`}
            className={`w-7 h-7 rounded-full border flex items-center justify-center transition-all cursor-pointer active:scale-90 ${
              canScrollRight
                ? 'bg-gradient-to-r from-[#C1121F] to-[#FF4D4D] border-transparent text-white shadow-[0_0_12px_rgba(193,18,31,0.45)]'
                : 'bg-neutral-950/60 border-white/8 text-neutral-600 opacity-45 cursor-not-allowed'
            }`}
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <Link
            href={`/search?category=${encodeURIComponent(categoryName)}`}
            className="ml-1 inline-flex items-center gap-0.5 text-[10px] font-black uppercase tracking-wider text-[#FF4D4D] active:opacity-75"
          >
            View All
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      </div>

      {/* Subtle Contextual Category Personality Line */}
      <p className="px-3.5 -mt-1.5 text-[10.5px] text-neutral-400 font-medium leading-snug line-clamp-1">
        {getCategoryContextualLine(categoryName)}
      </p>

      {/* Horizontal Carousel Stage with Subtle Edge Arrow Overlay */}
      <div className="relative">
        <div
          ref={trackRef}
          onScroll={syncScrollState}
          className="mobile-carousel-track gap-3 px-3.5 pb-1.5"
        >
          {visibleProducts.map((product) => (
            <MobilePosterCard
              key={product.id}
              product={product}
              pricingConfig={pricingConfig}
            />
          ))}

          {/* Progressive Reveal or End-of-Collection Action Tile */}
          {hasHiddenMore ? (
            <button
              type="button"
              onClick={handleNext}
              className="w-[118px] shrink-0 snap-start rounded-2xl bg-[#140709]/85 border border-[#C1121F]/35 flex flex-col items-center justify-center gap-2 p-3 text-center active:scale-95 transition-transform cursor-pointer"
            >
              <div className="w-10 h-10 rounded-full bg-gradient-to-r from-[#C1121F] to-[#FF4D4D] flex items-center justify-center text-white shadow-[0_0_16px_rgba(193,18,31,0.45)]">
                <ChevronRight className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[11px] font-black uppercase tracking-wider text-white block">
                  More Prints
                </span>
                <span className="text-[9.5px] font-mono text-[#FF4D4D] font-bold">
                  +{remainingHidden} more
                </span>
              </div>
            </button>
          ) : (
            <Link
              href={`/search?category=${encodeURIComponent(categoryName)}`}
              className="w-[110px] shrink-0 snap-start rounded-2xl bg-[#11080a]/75 border border-white/10 flex flex-col items-center justify-center gap-2 p-3 text-center active:scale-95 transition-transform"
            >
              <div className="w-9 h-9 rounded-full bg-white/5 border border-white/15 flex items-center justify-center text-neutral-300">
                <ArrowRight className="w-4 h-4 text-[#FF4D4D]" />
              </div>
              <div>
                <span className="text-[10.5px] font-black uppercase tracking-wider text-white block">
                  View All
                </span>
                <span className="text-[9px] text-neutral-500 font-semibold">
                  {products.length} items
                </span>
              </div>
            </Link>
          )}
        </div>

        {/* Floating Subtle Right Edge Arrow Pill when more posters can scroll */}
        {canScrollRight && (
          <button
            type="button"
            onClick={handleNext}
            aria-label={`Reveal more ${categoryName} posters`}
            className="absolute right-1.5 top-[40%] -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-[#0d0406]/90 backdrop-blur-md border border-[#C1121F]/55 text-white flex items-center justify-center shadow-[0_4px_18px_rgba(0,0,0,0.85)] active:scale-90 transition-all cursor-pointer"
          >
            <ChevronRight className="w-4 h-4 text-[#FF4D4D]" />
          </button>
        )}

        {/* Floating Subtle Left Edge Arrow Pill once scrolled right */}
        {canScrollLeft && (
          <button
            type="button"
            onClick={handlePrev}
            aria-label={`Previous ${categoryName} posters`}
            className="absolute left-1.5 top-[40%] -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-[#0d0406]/90 backdrop-blur-md border border-white/20 text-white flex items-center justify-center shadow-[0_4px_18px_rgba(0,0,0,0.85)] active:scale-90 transition-all cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4 text-neutral-200" />
          </button>
        )}
      </div>
    </div>
  );
}

interface MobilePosterCarouselsProps {
  products: CatalogProductWithRelations[];
  initialPricingConfig?: StorePricingState;
}

export default function MobilePosterCarousels({
  products,
  initialPricingConfig,
}: MobilePosterCarouselsProps) {
  const { pricingConfig: ctxPricingConfig } = useCart();
  const activeConfig =
    ctxPricingConfig.updatedAt !== undefined
      ? ctxPricingConfig
      : initialPricingConfig ?? ctxPricingConfig;

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchVisibleCount, setSearchVisibleCount] = useState<number>(8);

  // Group products by category preserving meaningful category ordering
  const categoryGroups = useMemo(() => {
    const map = new Map<string, CatalogProductWithRelations[]>();
    for (const p of products) {
      const cat = p.category?.name?.trim() || 'Featured';
      const existing = map.get(cat);
      if (existing) {
        existing.push(p);
      } else {
        map.set(cat, [p]);
      }
    }
    return Array.from(map.entries())
      .map(([name, items]) => ({ name, items }))
      .sort((a, b) => b.items.length - a.items.length);
  }, [products]);

  const categoryNames = useMemo(
    () => ['All', ...categoryGroups.map((g) => g.name)],
    [categoryGroups]
  );

  const visibleGroups = useMemo(() => {
    if (selectedCategory === 'All') return categoryGroups;
    return categoryGroups.filter((g) => g.name === selectedCategory);
  }, [categoryGroups, selectedCategory]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return products.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.SKU.toLowerCase().includes(q) ||
        (p.category?.name || '').toLowerCase().includes(q)
    );
  }, [products, searchQuery]);

  const isSearching = searchQuery.trim().length > 0;

  return (
    <section id="mobile-catalog" className="py-5 space-y-5 scroll-mt-20">
      {/* Compact Catalog Heading + Inline Search */}
      <div className="px-3.5 space-y-3">
        <div className="flex items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-black uppercase tracking-tight text-white leading-none">
              Explore <span className="text-[#C1121F]">Posters</span>
            </h2>
            <p className="text-[11px] text-neutral-400 font-medium mt-1">
              Swipe rows or tap arrows to browse collections.
            </p>
          </div>
          <span className="text-[10px] font-mono font-bold text-[#FF4D4D] bg-[#160608] border border-[#C1121F]/25 px-2.5 py-1 rounded-full shrink-0">
            {products.length} Prints
          </span>
        </div>

        {/* Compact Search Input */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-neutral-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchVisibleCount(8);
            }}
            placeholder="Filter posters by title, theme, SKU..."
            className="w-full bg-[#110709] border border-white/10 rounded-xl pl-9 pr-8 py-2.5 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-[#C1121F]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear filter"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Compact Horizontal Category Quick Pills */}
        {!isSearching && (
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none -mx-3.5 px-3.5 pb-0.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-neutral-500 shrink-0 mr-0.5" />
            {categoryNames.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-wider shrink-0 border transition-all active:scale-95 cursor-pointer ${
                    active
                      ? 'bg-gradient-to-r from-[#C1121F] to-[#FF4D4D] border-transparent text-white shadow-sm'
                      : 'bg-[#120709] border-white/10 text-neutral-400'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Search Results (Compact 2-Column Grid, Paginated) OR Category Horizontal Carousels */}
      {isSearching ? (
        <div className="px-3.5 space-y-3">
          <div className="flex items-center justify-between text-[11px] font-bold text-neutral-400">
            <span>
              {searchResults.length} result{searchResults.length === 1 ? '' : 's'} for &ldquo;
              <span className="text-white">{searchQuery}</span>&rdquo;
            </span>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-[#FF4D4D] font-black uppercase text-[10px]"
            >
              Reset
            </button>
          </div>

          {searchResults.length > 0 ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                {searchResults.slice(0, searchVisibleCount).map((product) => (
                  <MobilePosterCard
                    key={product.id}
                    product={product}
                    pricingConfig={activeConfig}
                    compactGrid
                  />
                ))}
              </div>
              {searchVisibleCount < searchResults.length && (
                <button
                  type="button"
                  onClick={() => setSearchVisibleCount((c) => c + 8)}
                  className="w-full py-2.5 rounded-xl bg-[#160709] border border-[#C1121F]/35 text-[11px] font-black uppercase tracking-wider text-white active:scale-[0.98]"
                >
                  Show More ({searchResults.length - searchVisibleCount} remaining)
                </button>
              )}
            </>
          ) : (
            <div className="text-center py-10 bg-[#110709]/80 border border-white/10 rounded-2xl space-y-2.5 px-4">
              <p className="text-xs font-bold text-neutral-400">No posters match your filter.</p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="px-4 py-2 rounded-xl bg-[#C1121F]/20 border border-[#C1121F]/40 text-[10px] font-black uppercase tracking-wider text-[#FF4D4D]"
              >
                Show All Collections
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {visibleGroups.map((group) => (
            <CategoryCarouselRow
              key={group.name}
              categoryName={group.name}
              products={group.items}
              pricingConfig={activeConfig}
            />
          ))}
        </div>
      )}
    </section>
  );
}
