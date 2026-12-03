'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import {
  Save,
  AlertCircle,
  CheckCircle2,
  Power,
  IndianRupee,
  Sparkles,
  Layers,
  Edit2,
  ShieldCheck,
} from 'lucide-react';
import {
  POSTER_SIZE_DIMENSIONS,
  STANDARD_POSTER_SIZES,
  PosterSizeCode,
  SizePricingDefaultsMap,
  StorePricingState,
  validateThreeTierPriceHierarchy,
  getSizePricing,
} from '@/lib/pricing';
import {
  toggleFestivalPricingAction,
  updateStorePricingDefaultsAction,
} from '@/app/admin/actions';

interface ProductPricingSummary {
  id: string;
  title: string;
  SKU: string;
  MRP: number;
  price: number;
  festivalPrice: number | null;
  categoryName: string;
}

interface AdminPricingManagerProps {
  initialConfig: StorePricingState;
  products: ProductPricingSummary[];
}

export default function AdminPricingManager({
  initialConfig,
  products,
}: AdminPricingManagerProps) {
  const [isFestivalActive, setIsFestivalActive] = useState<boolean>(
    initialConfig.isFestivalPricingActive
  );
  const [festivalLabel, setFestivalLabel] = useState<string>(
    initialConfig.festivalLabel || 'Festival Offer'
  );
  const [sizeDefaults, setSizeDefaults] = useState<SizePricingDefaultsMap>(
    initialConfig.sizePricingDefaults
  );
  const [applyToStandardProducts, setApplyToStandardProducts] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');

  const [isToggling, startToggleTransition] = useTransition();
  const [isSaving, startSaveTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const handleToggleFestivalPricing = () => {
    const nextState = !isFestivalActive;
    setFeedback(null);

    startToggleTransition(async () => {
      const res = await toggleFestivalPricingAction(nextState, festivalLabel);
      if (res.success) {
        setIsFestivalActive(Boolean(res.isFestivalPricingActive));
        if (res.festivalLabel) setFestivalLabel(res.festivalLabel);
        setFeedback({
          type: 'success',
          message: res.message || 'Festival Pricing status updated.',
        });
      } else {
        setFeedback({
          type: 'error',
          message: res.error || 'Failed to update Festival Pricing status.',
        });
      }
    });
  };

  const handlePriceInputChange = (
    sizeCode: PosterSizeCode,
    field: 'retailMrp' | 'baseSellingPrice' | 'festivalSellingPrice',
    rawValue: string
  ) => {
    const parsed = rawValue === '' ? 0 : Number(rawValue);
    setSizeDefaults((prev) => ({
      ...prev,
      [sizeCode]: {
        ...prev[sizeCode],
        [field]: Number.isNaN(parsed) ? 0 : parsed,
      },
    }));
    if (feedback) setFeedback(null);
  };

  const handleSavePricing = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    // Client-side Three-Tier hierarchy validation
    for (const code of STANDARD_POSTER_SIZES) {
      const tier = sizeDefaults[code];
      const check = validateThreeTierPriceHierarchy(
        tier.retailMrp,
        tier.baseSellingPrice,
        tier.festivalSellingPrice,
        `Size ${code}`
      );
      if (!check.valid) {
        setFeedback({
          type: 'error',
          message: check.error || `Invalid pricing values for size ${code}.`,
        });
        return;
      }
    }

    startSaveTransition(async () => {
      const res = await updateStorePricingDefaultsAction({
        sizePricingDefaults: sizeDefaults,
        festivalLabel,
        applyToStandardProducts,
      });

      if (res.success) {
        if (res.sizePricingDefaults) {
          setSizeDefaults(res.sizePricingDefaults);
        }
        setFeedback({
          type: 'success',
          message: res.message || 'Pricing updated successfully.',
        });
      } else {
        setFeedback({
          type: 'error',
          message: res.error || 'Failed to save pricing configuration.',
        });
      }
    });
  };

  const filteredProducts = products.filter((p) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      p.title.toLowerCase().includes(q) ||
      p.SKU.toLowerCase().includes(q) ||
      p.categoryName.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Feedback Banner */}
      {feedback && (
        <div
          role="alert"
          className={`p-4 rounded-2xl border flex items-start gap-3 text-xs font-bold ${
            feedback.type === 'success'
              ? 'bg-emerald-950/30 border-emerald-800/60 text-emerald-200'
              : 'bg-red-950/35 border-red-800/70 text-red-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-[#FF4D4D] shrink-0 mt-0.5" />
          )}
          <div>
            <p className="uppercase tracking-wider text-[10px] font-black mb-0.5">
              {feedback.type === 'success' ? 'Pricing Saved' : 'Validation Error'}
            </p>
            <p>{feedback.message}</p>
          </div>
        </div>
      )}

      {/* 1. Master Festival Pricing Activation Control */}
      <div
        className={`rounded-3xl border p-6 sm:p-8 transition-all duration-300 relative overflow-hidden ${
          isFestivalActive
            ? 'bg-emerald-950/15 border-emerald-700/50 shadow-[0_0_30px_rgba(16,185,129,0.08)]'
            : 'bg-[#0F0F0F] border-neutral-900 shadow-sm'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-[10px] font-black uppercase tracking-widest text-neutral-400">
                Festival Pricing Status:
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border ${
                  isFestivalActive
                    ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'
                    : 'bg-neutral-950 border-neutral-800 text-neutral-300'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    isFestivalActive ? 'bg-emerald-400 animate-pulse' : 'bg-neutral-500'
                  }`}
                />
                {isFestivalActive ? 'ACTIVE — FESTIVAL PRICING LIVE' : 'INACTIVE — NORMAL BASE PRICING LIVE'}
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-white">
              Master Festival Pricing Control
            </h2>

            <p className="text-xs text-neutral-400 leading-relaxed font-medium">
              {isFestivalActive ? (
                <>
                  Customers across the catalog, product pages, Custom Poster Studio, cart, and checkout are currently seeing and paying the{' '}
                  <span className="text-emerald-300 font-bold">Festival Selling Price</span>. Toggle OFF at any time to immediately restore normal{' '}
                  <span className="text-white font-bold">Base Selling Prices</span>.
                </>
              ) : (
                <>
                  Festival pricing is currently <span className="text-white font-bold">OFF</span>. Customers are seeing and paying the normal{' '}
                  <span className="text-white font-bold">Base Selling Price</span> (with Retail MRP as reference). Entering or updating Festival Selling Prices below will never activate festival pricing until you explicitly turn this toggle ON.
                </>
              )}
            </p>
          </div>

          {/* Master Toggle Button */}
          <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-3 shrink-0">
            <button
              type="button"
              role="switch"
              aria-checked={isFestivalActive}
              disabled={isToggling}
              onClick={handleToggleFestivalPricing}
              className={`inline-flex items-center justify-center gap-3 px-6 py-4 rounded-2xl border font-black uppercase tracking-widest text-xs transition-all cursor-pointer active:scale-95 disabled:opacity-60 ${
                isFestivalActive
                  ? 'bg-neutral-950 hover:bg-red-950/40 border-red-800/60 text-red-300 hover:text-white'
                  : 'bg-emerald-600 hover:bg-emerald-500 border-emerald-400/40 text-white shadow-lg shadow-emerald-950/40'
              }`}
            >
              <Power className="w-4 h-4" />
              {isToggling
                ? 'Updating Status...'
                : isFestivalActive
                ? 'Deactivate Festival Pricing'
                : 'Activate Festival Pricing'}
            </button>
            <span className="text-[10px] font-mono text-neutral-500 text-center lg:text-right">
              Changes apply immediately across storefront &amp; checkout
            </span>
          </div>
        </div>
      </div>

      {/* 2. Three-Tier Poster Size Pricing Table (A3, A4, A5, A6) */}
      <form
        onSubmit={handleSavePricing}
        className="bg-[#0F0F0F] border border-neutral-900 rounded-3xl p-6 sm:p-8 space-y-6 shadow-sm"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-900 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#C1121F]" />
              <h3 className="text-sm font-black uppercase tracking-widest text-white">
                Poster Size Three-Tier Pricing Matrix
              </h3>
            </div>
            <p className="text-xs text-neutral-400 font-medium">
              Configure Retail MRP, Base Selling Price, and Festival Selling Price independently for each poster size.
            </p>
          </div>
          <span className="self-start sm:self-auto text-[9.5px] text-[#FF4D4D] bg-[#C1121F]/10 border border-[#C1121F]/30 px-3 py-1 rounded-lg font-black uppercase tracking-wider">
            Rule: Retail MRP ≥ Base Price ≥ Festival Price
          </span>
        </div>

        {/* Optional Generic Campaign Badge Label */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-neutral-950/60 border border-neutral-900 p-4 rounded-2xl">
          <div className="space-y-1.5">
            <label
              htmlFor="festivalLabel"
              className="text-[10px] text-neutral-400 font-black uppercase tracking-widest block"
            >
              Festival Campaign Badge Label (shown only when ACTIVE)
            </label>
            <input
              id="festivalLabel"
              type="text"
              maxLength={60}
              value={festivalLabel}
              onChange={(e) => setFestivalLabel(e.target.value)}
              placeholder="Festival Offer"
              className="w-full px-4 py-2.5 bg-neutral-900 border border-neutral-800 rounded-xl text-xs text-white focus:outline-none focus:border-[#C1121F] font-semibold"
            />
          </div>
          <div className="flex items-center">
            <label className="flex items-start gap-3 cursor-pointer text-xs text-neutral-300 font-semibold">
              <input
                type="checkbox"
                checked={applyToStandardProducts}
                onChange={(e) => setApplyToStandardProducts(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#C1121F] cursor-pointer"
              />
              <span>
                <span className="block font-black uppercase tracking-wider text-white text-[10px]">
                  Sync to all standard single-poster products
                </span>
                <span className="text-[10px] text-neutral-400">
                  Applies these size prices to standard catalog posters &amp; Custom Poster Studio while preserving custom multi-piece set pricing.
                </span>
              </span>
            </label>
          </div>
        </div>

        {/* Editable Per-Size Pricing Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-900 text-neutral-400 uppercase font-black tracking-widest text-[9.5px] bg-neutral-950/50">
                <th className="py-3.5 px-4">Poster Size</th>
                <th className="py-3.5 px-4">
                  Retail MRP (₹)
                  <span className="block text-[8px] font-semibold text-neutral-500 normal-case tracking-normal">
                    Reference price (strikethrough)
                  </span>
                </th>
                <th className="py-3.5 px-4">
                  <span className="inline-flex items-center gap-1.5">
                    Base Selling Price (₹)
                    {!isFestivalActive && (
                      <span className="px-1.5 py-0.5 rounded bg-[#C1121F]/20 border border-[#C1121F]/40 text-[#FF4D4D] text-[8px]">
                        LIVE
                      </span>
                    )}
                  </span>
                  <span className="block text-[8px] font-semibold text-neutral-500 normal-case tracking-normal">
                    Normal days selling price
                  </span>
                </th>
                <th className="py-3.5 px-4">
                  <span className="inline-flex items-center gap-1.5">
                    Festival Selling Price (₹)
                    {isFestivalActive && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-950/70 border border-emerald-500/50 text-emerald-300 text-[8px]">
                        LIVE
                      </span>
                    )}
                  </span>
                  <span className="block text-[8px] font-semibold text-neutral-500 normal-case tracking-normal">
                    Active only when toggled ON
                  </span>
                </th>
                <th className="py-3.5 px-4 text-right">Live Customer Preview</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-900/60">
              {STANDARD_POSTER_SIZES.map((code) => {
                const tier = sizeDefaults[code];
                const preview = getSizePricing(code, isFestivalActive, tier, sizeDefaults);

                return (
                  <tr key={code} className="hover:bg-neutral-900/20 transition-colors">
                    <td className="py-4 px-4">
                      <span className="font-black text-white text-sm uppercase tracking-wider block">
                        {code}
                      </span>
                      <span className="text-[10px] text-neutral-500 font-mono">
                        {POSTER_SIZE_DIMENSIONS[code]}
                      </span>
                    </td>

                    {/* Retail MRP */}
                    <td className="py-4 px-4">
                      <div className="relative max-w-[130px]">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500 text-xs font-bold">
                          ₹
                        </span>
                        <input
                          type="number"
                          aria-label={`${code} Retail MRP`}
                          min="1"
                          step="0.01"
                          required
                          value={tier.retailMrp || ''}
                          onChange={(e) =>
                            handlePriceInputChange(code, 'retailMrp', e.target.value)
                          }
                          className="w-full pl-7 pr-3 py-2.5 bg-neutral-950 border border-neutral-800 focus:border-[#C1121F] rounded-xl text-xs font-mono font-bold text-neutral-200 focus:outline-none"
                        />
                      </div>
                    </td>

                    {/* Base Selling Price */}
                    <td className="py-4 px-4">
                      <div className="relative max-w-[130px]">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500 text-xs font-bold">
                          ₹
                        </span>
                        <input
                          type="number"
                          aria-label={`${code} Base Selling Price`}
                          min="1"
                          step="0.01"
                          required
                          value={tier.baseSellingPrice || ''}
                          onChange={(e) =>
                            handlePriceInputChange(code, 'baseSellingPrice', e.target.value)
                          }
                          className={`w-full pl-7 pr-3 py-2.5 bg-neutral-950 border rounded-xl text-xs font-mono font-bold text-white focus:outline-none ${
                            !isFestivalActive
                              ? 'border-[#C1121F]/60 ring-1 ring-[#C1121F]/20'
                              : 'border-neutral-800 focus:border-[#C1121F]'
                          }`}
                        />
                      </div>
                    </td>

                    {/* Festival Selling Price */}
                    <td className="py-4 px-4">
                      <div className="relative max-w-[130px]">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500 text-xs font-bold">
                          ₹
                        </span>
                        <input
                          type="number"
                          aria-label={`${code} Festival Selling Price`}
                          min="1"
                          step="0.01"
                          required
                          value={tier.festivalSellingPrice || ''}
                          onChange={(e) =>
                            handlePriceInputChange(code, 'festivalSellingPrice', e.target.value)
                          }
                          className={`w-full pl-7 pr-3 py-2.5 bg-neutral-950 border rounded-xl text-xs font-mono font-bold focus:outline-none ${
                            isFestivalActive
                              ? 'border-emerald-500/60 text-emerald-300 ring-1 ring-emerald-500/20'
                              : 'border-neutral-800 text-neutral-300 focus:border-[#C1121F]'
                          }`}
                        />
                      </div>
                    </td>

                    {/* Live Customer Display Preview */}
                    <td className="py-4 px-4 text-right font-mono">
                      <div className="inline-flex flex-col items-end">
                        <div className="flex items-baseline gap-2">
                          <span className="text-[11px] text-neutral-500 line-through">
                            ₹{preview.retailMrp}
                          </span>
                          <span
                            className={`text-sm font-black ${
                              isFestivalActive ? 'text-emerald-400' : 'text-white'
                            }`}
                          >
                            ₹{preview.effectivePrice}
                          </span>
                        </div>
                        <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-400">
                          {preview.mrpDiscountPercentage}% OFF MRP
                          {isFestivalActive && preview.festivalSavings > 0
                            ? ` • Extra ₹${preview.festivalSavings} Festival Off`
                            : ''}
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-2 border-t border-neutral-900">
          <div className="flex items-center gap-2 text-[10px] text-neutral-400 font-semibold">
            <ShieldCheck className="w-4 h-4 text-[#C1121F] shrink-0" />
            <span>
              Backend cart, checkout, Razorpay, and COD calculations enforce these exact database prices server-side.
            </span>
          </div>
          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex items-center gap-2 bg-[#C1121F] hover:bg-[#A00F19] disabled:bg-red-950/60 text-white px-6 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all shadow-lg shadow-red-950/20 cursor-pointer active:scale-95 shrink-0"
          >
            <Save className="w-4 h-4" />
            {isSaving ? 'Saving Prices...' : 'Save & Update Pricing'}
          </button>
        </div>
      </form>

      {/* 3. Individual Product Pricing Directory */}
      <div className="bg-[#0F0F0F] border border-neutral-900 rounded-3xl p-6 sm:p-8 space-y-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-900 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <IndianRupee className="w-4 h-4 text-[#C1121F]" />
              <h3 className="text-sm font-black uppercase tracking-widest text-white">
                Individual Product Pricing Overrides
              </h3>
            </div>
            <p className="text-xs text-neutral-400 font-medium">
              Need custom pricing for a specific poster or multi-piece set? Click Edit on any product to configure per-size Retail MRP, Base Price, and Festival Price independently.
            </p>
          </div>
          <input
            type="text"
            placeholder="Filter by product title, SKU, category..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="px-4 py-2.5 bg-neutral-950 border border-neutral-900 rounded-xl text-xs text-white placeholder-neutral-600 focus:outline-none focus:border-[#C1121F] min-w-[240px]"
          />
        </div>

        <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-[#0F0F0F] z-10">
              <tr className="border-b border-neutral-900 text-neutral-500 uppercase font-black tracking-widest text-[9px]">
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4 text-right">A4 MRP</th>
                <th className="py-3 px-4 text-right">A4 Base Price</th>
                <th className="py-3 px-4 text-right">A4 Festival Price</th>
                <th className="py-3 px-4 text-right">Active Price</th>
                <th className="py-3 px-4 text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-900/50 text-[11px] font-bold">
              {filteredProducts.map((p) => {
                const festPrice = p.festivalPrice ?? Math.min(p.price, sizeDefaults.A4.festivalSellingPrice);
                const activePrice = isFestivalActive ? festPrice : p.price;
                return (
                  <tr key={p.id} className="hover:bg-neutral-900/20 transition-colors">
                    <td className="py-3 px-4">
                      <span className="text-white font-extrabold uppercase tracking-wide line-clamp-1">
                        {p.title}
                      </span>
                      <span className="text-[9px] text-neutral-500 font-mono">{p.SKU}</span>
                    </td>
                    <td className="py-3 px-4 text-neutral-400 uppercase text-[10px]">
                      {p.categoryName}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-neutral-400">
                      ₹{p.MRP}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono ${
                        !isFestivalActive ? 'text-white font-black' : 'text-neutral-400'
                      }`}
                    >
                      ₹{p.price}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono ${
                        isFestivalActive ? 'text-emerald-400 font-black' : 'text-neutral-400'
                      }`}
                    >
                      ₹{festPrice}
                    </td>
                    <td className="py-3 px-4 text-right font-mono">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-black ${
                          isFestivalActive
                            ? 'bg-emerald-950/50 border-emerald-700/50 text-emerald-300'
                            : 'bg-neutral-950 border-neutral-800 text-white'
                        }`}
                      >
                        {isFestivalActive && <Sparkles className="w-2.5 h-2.5" />}
                        ₹{activePrice}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Link
                        href={`/admin/products/${p.id}/edit`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-neutral-950 hover:bg-neutral-900 border border-neutral-800 hover:border-[#C1121F]/60 text-neutral-300 hover:text-white rounded-xl text-[10px] font-black uppercase tracking-wider transition-all"
                      >
                        <Edit2 className="w-3 h-3" />
                        Edit
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
