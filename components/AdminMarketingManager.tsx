'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  Save,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Megaphone,
  Sparkles,
  Heart,
  MapPin,
  Tag,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import {
  DEFAULT_STORE_MARKETING_STATE,
  KITKAT_CAMPAIGN_PRESETS,
  KitKatCampaignVariant,
  StoreMarketingState,
  formatSavingsClaim,
} from '@/lib/marketing';
import { updateMarketingConfigAction } from '@/app/admin/actions';

export default function AdminMarketingManager({
  initialConfig,
}: {
  initialConfig: StoreMarketingState;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [state, setState] = useState<StoreMarketingState>(initialConfig);
  const [pincodesInput, setPincodesInput] = useState(
    (initialConfig.delivery.allowedPincodes || ['711103']).join(', ')
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const applyKitKatPreset = (variant: KitKatCampaignVariant) => {
    const preset = KITKAT_CAMPAIGN_PRESETS[variant];
    setState((prev) => ({
      ...prev,
      kitkatCampaign: {
        ...prev.kitkatCampaign,
        activeVariant: variant,
        eyebrow: preset.eyebrow,
        headline: preset.headline,
        body: preset.body,
        ctaLabel: preset.ctaLabel,
      },
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);

    const parsedPins = pincodesInput
      .split(/[,\s]+/)
      .map((s) => s.replace(/\D/g, '').trim())
      .filter((s) => s.length >= 5);

    const payload: StoreMarketingState = {
      ...state,
      delivery: {
        ...state.delivery,
        allowedPincodes: parsedPins.length > 0 ? parsedPins : ['711103'],
      },
    };

    try {
      const res = await updateMarketingConfigAction(payload);
      if (res.error) {
        setFeedback({ type: 'error', text: res.error });
      } else {
        setFeedback({
          type: 'success',
          text: res.message || 'Marketing & delivery settings saved.',
        });
        startTransition(() => router.refresh());
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save configuration.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setState(DEFAULT_STORE_MARKETING_STATE);
    setPincodesInput(DEFAULT_STORE_MARKETING_STATE.delivery.allowedPincodes.join(', '));
    setFeedback({
      type: 'success',
      text: 'Loaded default copy into form. Click "Save All Settings" to publish.',
    });
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Top Action Bar */}
      <div className="bg-[#111] border border-white/10 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs text-neutral-400">
          Edit promotional headlines, toggle sections ON/OFF, manage verified affordability claims, and control IIEST Shibpur delivery validation from one place.
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold uppercase tracking-wider text-neutral-300 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
          <button
            type="submit"
            disabled={saving || isPending}
            className="px-5 py-2 rounded-lg bg-[#C1121F] hover:bg-[#a30f1a] text-white text-xs font-black uppercase tracking-wider inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save All Settings
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
              : 'bg-red-500/10 border-red-500/30 text-red-400'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 1. IIEST SHIBPUR DELIVERY ANNOUNCEMENT & CHECKOUT RESTRICTION */}
      <section className="bg-[#111] border border-white/10 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3.5">
          <div className="flex items-center gap-2.5">
            <MapPin className="w-4 h-4 text-[#C1121F]" />
            <h2 className="text-sm font-black uppercase tracking-wider text-white">
              Campus Delivery Announcement &amp; Checkout Eligibility
            </h2>
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer px-3 py-1.5 rounded-lg bg-black border border-white/10">
            <input
              type="checkbox"
              checked={state.delivery.campusOnlyEnabled}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  delivery: { ...prev.delivery, campusOnlyEnabled: e.target.checked },
                }))
              }
              className="accent-[#C1121F] w-4 h-4"
            />
            <span
              className={`text-xs font-bold uppercase tracking-wider ${
                state.delivery.campusOnlyEnabled ? 'text-emerald-400' : 'text-neutral-500'
              }`}
            >
              {state.delivery.campusOnlyEnabled ? 'IIEST Shibpur Only: ACTIVE' : 'Campus Restriction OFF'}
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
              Announcement Headline
            </label>
            <input
              type="text"
              value={state.delivery.announcementHeadline}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  delivery: { ...prev.delivery, announcementHeadline: e.target.value },
                }))
              }
              className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
              Allowed Campus PIN Code(s) (comma-separated)
            </label>
            <input
              type="text"
              value={pincodesInput}
              onChange={(e) => setPincodesInput(e.target.value)}
              placeholder="711103"
              className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-xs font-mono text-white"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
              Supporting Delivery Message
            </label>
            <textarea
              rows={2}
              value={state.delivery.announcementSubtext}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  delivery: { ...prev.delivery, announcementSubtext: e.target.value },
                }))
              }
              className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-xs text-neutral-200"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
              Checkout Address Helper Note
            </label>
            <input
              type="text"
              value={state.delivery.checkoutHelperText}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  delivery: { ...prev.delivery, checkoutHelperText: e.target.value },
                }))
              }
              className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-xs text-neutral-200"
            />
          </div>
        </div>
      </section>

      {/* 2. AFFORDABILITY & VERIFIED SAVINGS CLAIM */}
      <section className="bg-[#111] border border-white/10 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3.5">
          <div className="flex items-center gap-2.5">
            <Tag className="w-4 h-4 text-[#C1121F]" />
            <h2 className="text-sm font-black uppercase tracking-wider text-white">
              Affordability Messaging &amp; Savings Claim
            </h2>
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer px-3 py-1.5 rounded-lg bg-black border border-white/10">
            <input
              type="checkbox"
              checked={state.affordability.enabled}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  affordability: { ...prev.affordability, enabled: e.target.checked },
                }))
              }
              className="accent-[#C1121F] w-4 h-4"
            />
            <span className="text-xs font-bold uppercase tracking-wider text-neutral-200">
              Show Section
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
              Headline
            </label>
            <input
              type="text"
              value={state.affordability.headline}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  affordability: { ...prev.affordability, headline: e.target.value },
                }))
              }
              className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
              Max Savings Percentage Claim (%)
            </label>
            <input
              type="number"
              min={5}
              max={60}
              value={state.affordability.maxSavingsPercent}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  affordability: {
                    ...prev.affordability,
                    maxSavingsPercent: Number(e.target.value) || 35,
                  },
                }))
              }
              className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-xs font-mono text-white"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
              Supporting Copy
            </label>
            <textarea
              rows={2}
              value={state.affordability.subheadline}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  affordability: { ...prev.affordability, subheadline: e.target.value },
                }))
              }
              className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-xs text-neutral-200"
            />
          </div>
          <div className="md:col-span-2 bg-amber-950/20 border border-amber-800/40 rounded-xl p-3.5 space-y-2.5">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={state.affordability.showSavingsClaim}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    affordability: { ...prev.affordability, showSavingsClaim: e.target.checked },
                  }))
                }
                className="accent-[#C1121F] w-4 h-4 mt-0.5 shrink-0"
              />
              <div className="space-y-1">
                <span className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Display Verified &ldquo;Up to {state.affordability.maxSavingsPercent}% Less&rdquo; Comparison Claim
                </span>
                <p className="text-[11px] text-neutral-400 leading-relaxed">
                  Only enable after verifying current prices against comparable poster printing services and identical paper/size specifications. Preview:{' '}
                  <strong className="text-white">
                    &ldquo;{formatSavingsClaim(state.affordability.savingsClaimText, state.affordability.maxSavingsPercent)}&rdquo;
                  </strong>
                </p>
              </div>
            </label>
          </div>
        </div>
      </section>

      {/* 3. KITKAT-INSPIRED CAMPAIGN */}
      <section className="bg-[#111] border border-white/10 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3.5">
          <div className="flex items-center gap-2.5">
            <Megaphone className="w-4 h-4 text-[#C1121F]" />
            <h2 className="text-sm font-black uppercase tracking-wider text-white">
              KitKat-Inspired Everyday Price Campaign
            </h2>
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer px-3 py-1.5 rounded-lg bg-black border border-white/10">
            <input
              type="checkbox"
              checked={state.kitkatCampaign.enabled}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  kitkatCampaign: { ...prev.kitkatCampaign, enabled: e.target.checked },
                }))
              }
              className="accent-[#C1121F] w-4 h-4"
            />
            <span className="text-xs font-bold uppercase tracking-wider text-neutral-200">
              Show Campaign
            </span>
          </label>
        </div>

        {/* Campaign Preset Switcher */}
        <div className="flex flex-wrap gap-2">
          {(['break', 'treat', 'happiness'] as KitKatCampaignVariant[]).map((variant) => (
            <button
              key={variant}
              type="button"
              onClick={() => applyKitKatPreset(variant)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                state.kitkatCampaign.activeVariant === variant
                  ? 'bg-[#C1121F]/20 border-[#C1121F] text-white'
                  : 'bg-black border-white/10 text-neutral-400 hover:text-white'
              }`}
            >
              {KITKAT_CAMPAIGN_PRESETS[variant].label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
              Campaign Headline
            </label>
            <input
              type="text"
              value={state.kitkatCampaign.headline}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  kitkatCampaign: { ...prev.kitkatCampaign, headline: e.target.value },
                }))
              }
              className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
              Max Starting Poster Price Threshold (₹)
            </label>
            <input
              type="number"
              min={10}
              max={100}
              value={state.kitkatCampaign.maxEligiblePosterPrice}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  kitkatCampaign: {
                    ...prev.kitkatCampaign,
                    maxEligiblePosterPrice: Number(e.target.value) || 35,
                  },
                }))
              }
              className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-xs font-mono text-white"
            />
            <p className="text-[10px] text-neutral-500 mt-1">
              Campaign displays automatically only when lowest active poster price is &le; this value.
            </p>
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
              Campaign Story Copy
            </label>
            <textarea
              rows={3}
              value={state.kitkatCampaign.body}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  kitkatCampaign: { ...prev.kitkatCampaign, body: e.target.value },
                }))
              }
              className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-xs text-neutral-200"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
              Independent Comparison Disclaimer
            </label>
            <input
              type="text"
              value={state.kitkatCampaign.disclaimer}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  kitkatCampaign: { ...prev.kitkatCampaign, disclaimer: e.target.value },
                }))
              }
              className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-[11px] text-neutral-400"
            />
          </div>
        </div>
      </section>

      {/* 4. EMOTIONAL BRAND STATEMENT & HELLFIRE FAMILY */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Emotional Statement */}
        <section className="bg-[#111] border border-white/10 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#C1121F]" />
              <h2 className="text-sm font-black uppercase tracking-wider text-white">
                Emotional Brand Statement
              </h2>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-neutral-300">
              <input
                type="checkbox"
                checked={state.emotionalBrand.enabled}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    emotionalBrand: { ...prev.emotionalBrand, enabled: e.target.checked },
                  }))
                }
                className="accent-[#C1121F] w-4 h-4"
              />
              Show
            </label>
          </div>
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
                Headline
              </label>
              <input
                type="text"
                value={state.emotionalBrand.headline}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    emotionalBrand: { ...prev.emotionalBrand, headline: e.target.value },
                  }))
                }
                className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
                Supporting Statement
              </label>
              <textarea
                rows={2}
                value={state.emotionalBrand.subheadline}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    emotionalBrand: { ...prev.emotionalBrand, subheadline: e.target.value },
                  }))
                }
                className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-xs text-neutral-200"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
                Motivation Accent Line
              </label>
              <input
                type="text"
                value={state.emotionalBrand.motivationLine}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    emotionalBrand: { ...prev.emotionalBrand, motivationLine: e.target.value },
                  }))
                }
                className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-xs text-neutral-200"
              />
            </div>
          </div>
        </section>

        {/* Hellfire Family Appreciation */}
        <section className="bg-[#111] border border-white/10 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-2">
              <Heart className="w-4 h-4 text-[#C1121F]" />
              <h2 className="text-sm font-black uppercase tracking-wider text-white">
                Hellfire Family Appreciation
              </h2>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-neutral-300">
              <input
                type="checkbox"
                checked={state.familySection.enabled}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    familySection: { ...prev.familySection, enabled: e.target.checked },
                  }))
                }
                className="accent-[#C1121F] w-4 h-4"
              />
              Show
            </label>
          </div>
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
                Section Headline
              </label>
              <input
                type="text"
                value={state.familySection.headline}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    familySection: { ...prev.familySection, headline: e.target.value },
                  }))
                }
                className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
                Appreciation Message
              </label>
              <textarea
                rows={2}
                value={state.familySection.body}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    familySection: { ...prev.familySection, body: e.target.value },
                  }))
                }
                className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-xs text-neutral-200"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
                Returning Customer Greeting (for logged-in buyers)
              </label>
              <input
                type="text"
                value={state.familySection.returningGreeting}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    familySection: { ...prev.familySection, returningGreeting: e.target.value },
                  }))
                }
                className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-xs text-neutral-200"
              />
            </div>
          </div>
        </section>
      </div>

      {/* 5. SECTION TAGLINES (Studios, Cart/Checkout, Footer) */}
      <section className="bg-[#111] border border-white/10 rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-black uppercase tracking-wider text-white border-b border-white/10 pb-3">
          Storefront Section Taglines
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
              Custom Poster Tagline
            </label>
            <input
              type="text"
              value={state.sectionTaglines.customPosterHeadline}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  sectionTaglines: { ...prev.sectionTaglines, customPosterHeadline: e.target.value },
                }))
              }
              className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
              T-Shirts &amp; Hoodies Tagline
            </label>
            <input
              type="text"
              value={state.sectionTaglines.merchandiseHeadline}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  sectionTaglines: { ...prev.sectionTaglines, merchandiseHeadline: e.target.value },
                }))
              }
              className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
              Cart &amp; Checkout Reassurance Line
            </label>
            <input
              type="text"
              value={state.sectionTaglines.cartCheckoutNote}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  sectionTaglines: { ...prev.sectionTaglines, cartCheckoutNote: e.target.value },
                }))
              }
              className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
              Footer Brand Statement
            </label>
            <input
              type="text"
              value={state.sectionTaglines.footerStatement}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  sectionTaglines: { ...prev.sectionTaglines, footerStatement: e.target.value },
                }))
              }
              className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-xs text-white"
            />
          </div>
        </div>
      </section>
    </form>
  );
}
