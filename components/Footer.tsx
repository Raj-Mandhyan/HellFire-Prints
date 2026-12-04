'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Flame, MapPin } from 'lucide-react';
import { DEFAULT_STORE_MARKETING_STATE, StoreMarketingState } from '@/lib/marketing';

export default function Footer() {
  const [marketingConfig, setMarketingConfig] = useState<StoreMarketingState>(
    DEFAULT_STORE_MARKETING_STATE
  );

  useEffect(() => {
    let active = true;
    fetch('/api/marketing')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.config) {
          setMarketingConfig(data.config);
        }
      })
      .catch(() => {
        // Fallback to default marketing state
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <footer className="bg-neutral-950 border-t border-neutral-900/80 pt-10 pb-24 md:py-16 text-xs text-neutral-500 mt-auto select-none">
      <div className="max-w-7xl mx-auto px-4 md:px-6 grid grid-cols-1 md:grid-cols-4 gap-7 md:gap-10 text-left">
        {/* Brand Column */}
        <div className="space-y-4 md:col-span-2">
          <Link href="/" className="flex items-center gap-2.5 group w-fit">
            <div className="bg-[#C1121F]/15 p-1.5 rounded-lg border border-[#C1121F]/20 group-hover:scale-105 transition-all">
              <Flame className="w-5 h-5 text-[#C1121F]" />
            </div>
            <span className="font-black tracking-widest text-white text-[12px] uppercase">
              HELLFIRE <span className="text-[#C1121F]">PRINTS</span>
            </span>
          </Link>
          <p className="text-white/90 text-xs font-bold tracking-wide max-w-md">
            {marketingConfig.sectionTaglines.footerStatement}
          </p>
          <p className="text-neutral-450 text-[11px] leading-relaxed max-w-sm">
            Premium high-contrast poster art &amp; custom apparel crafted for anime fans, gamers, movie buffs, car enthusiasts, and creators.
          </p>

          {marketingConfig.delivery.campusOnlyEnabled && (
            <Link
              href="/shipping-policy"
              className="inline-flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-amber-950/25 border border-amber-500/35 hover:border-amber-400/60 transition-colors max-w-md"
            >
              <MapPin className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="text-[10px] font-black uppercase tracking-widest text-amber-200 leading-snug">
                  {marketingConfig.delivery.announcementHeadline}
                </p>
                <p className="text-[10px] text-neutral-400 font-medium leading-snug">
                  {marketingConfig.delivery.announcementSubtext}
                </p>
              </div>
            </Link>
          )}
        </div>

        {/* Shop Column */}
        <div className="space-y-4">
          <h4 className="font-black uppercase text-white tracking-widest text-[11px] border-l-2 border-[#C1121F] pl-2">
            Shop
          </h4>
          <ul className="space-y-2.5 text-[11px] font-semibold">
            <li>
              <Link href="/" className="hover:text-white hover:underline decoration-[#C1121F]/40 underline-offset-4 transition-colors">
                Home / Collection
              </Link>
            </li>
            <li>
              <Link href="/#catalog" className="hover:text-white hover:underline decoration-[#C1121F]/40 underline-offset-4 transition-colors">
                Posters Catalog
              </Link>
            </li>
            <li>
              <Link href="/merchandise" className="hover:text-violet-300 hover:underline decoration-violet-500/40 underline-offset-4 transition-colors text-violet-400 font-bold">
                T-Shirts &amp; Hoodies
              </Link>
            </li>
            <li>
              <Link href="/custom-poster" className="hover:text-[#FF4D4D] hover:underline decoration-[#C1121F]/40 underline-offset-4 transition-colors text-[#C1121F] font-bold">
                Custom Poster Studio
              </Link>
            </li>
          </ul>
        </div>

        {/* Company & Legal Column */}
        <div className="space-y-4">
          <h4 className="font-black uppercase text-white tracking-widest text-[11px] border-l-2 border-[#C1121F] pl-2">
            Support &amp; Legal
          </h4>
          <ul className="space-y-2.5 text-[11px] font-semibold">
            <li>
              <Link href="/about-us" className="hover:text-white hover:underline decoration-[#C1121F]/40 underline-offset-4 transition-colors">
                About Us
              </Link>
            </li>
            <li>
              <Link href="/contact-us" className="hover:text-white hover:underline decoration-[#C1121F]/40 underline-offset-4 transition-colors">
                Contact Us
              </Link>
            </li>
            <li>
              <Link href="/terms-and-conditions" className="hover:text-white hover:underline decoration-[#C1121F]/40 underline-offset-4 transition-colors">
                Terms &amp; Conditions
              </Link>
            </li>
            <li>
              <Link href="/privacy-policy" className="hover:text-white hover:underline decoration-[#C1121F]/40 underline-offset-4 transition-colors">
                Privacy Policy
              </Link>
            </li>
            <li>
              <Link href="/shipping-policy" className="hover:text-white hover:underline decoration-[#C1121F]/40 underline-offset-4 transition-colors">
                Shipping Policy
              </Link>
            </li>
            <li>
              <Link href="/cancellation-and-refund-policy" className="hover:text-white hover:underline decoration-[#C1121F]/40 underline-offset-4 transition-colors">
                Cancellation &amp; Refund Policy
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-neutral-900/60 mt-12 pt-8 text-center">
        <p className="text-[10px] text-neutral-600">
          © 2026 Hellfire Prints. All rights reserved. Premium Cinematic Poster Art. Engineered with heavy-duty construction.
        </p>
      </div>
    </footer>
  );
}
