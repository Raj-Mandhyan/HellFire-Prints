'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Home,
  Compass,
  Sparkles,
  ShoppingCart,
  User,
  Image as ImageIcon,
  Shirt,
  X,
} from 'lucide-react';
import { useCart } from '@/context/CartContext';

/**
 * Fixed safe-area Mobile Bottom Navigation Bar (< 768px ONLY).
 * Completely hidden on md: (>= 768px) desktop/laptop viewports and admin/auth routes.
 */
export default function MobileBottomNav() {
  const pathname = usePathname() || '/';
  const { cartCount } = useCart();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [showCustomSheet, setShowCustomSheet] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/session')
      .then((res) => res.json())
      .then((data) => {
        if (active && data) {
          setIsAuthenticated(Boolean(data.authenticated));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pathname]);

  useEffect(() => {
    if (!showCustomSheet) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (sheetRef.current && !sheetRef.current.contains(e.target as Node)) {
        setShowCustomSheet(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowCustomSheet(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [showCustomSheet]);

  // Hide on admin dashboard and auth pages
  if (
    pathname.startsWith('/admin') ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/signup')
  ) {
    return null;
  }

  const isHome = pathname === '/';
  const isExplore = pathname.startsWith('/search') || pathname.startsWith('/product/');
  const isCustom =
    pathname.startsWith('/custom-poster') || pathname.startsWith('/merchandise');
  const isCart = pathname.startsWith('/cart') || pathname.startsWith('/checkout');
  const isAccount = pathname.startsWith('/account');

  return (
    <div ref={sheetRef} className="md:hidden">
      {/* Quick Studio Chooser Popover (Custom Poster vs T-Shirts & Hoodies) */}
      {showCustomSheet && (
        <div className="fixed bottom-[68px] inset-x-3 z-[55] animate-mobile-sheet">
          <div className="bg-[#0e0709]/95 backdrop-blur-2xl border border-white/12 rounded-2xl p-3 shadow-[0_-10px_40px_rgba(0,0,0,0.85)] space-y-2">
            <div className="flex items-center justify-between px-1 pb-1 border-b border-white/8">
              <span className="text-[10px] font-black uppercase tracking-widest text-neutral-400">
                Choose Customization Studio
              </span>
              <button
                type="button"
                onClick={() => setShowCustomSheet(false)}
                className="p-1 text-neutral-400 hover:text-white rounded-lg"
                aria-label="Close studio selector"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href="/custom-poster"
                onClick={() => setShowCustomSheet(false)}
                className={`flex flex-col gap-1.5 p-3 rounded-xl border transition-all active:scale-[0.97] ${
                  pathname.startsWith('/custom-poster')
                    ? 'bg-[#00E5FF]/15 border-[#00E5FF]/50 text-white'
                    : 'bg-[#081024]/90 border-[#287BFF]/30 text-neutral-200'
                }`}
              >
                <div className="w-8 h-8 rounded-lg bg-[#287BFF]/20 border border-[#00E5FF]/35 flex items-center justify-center text-[#00E5FF]">
                  <ImageIcon className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[11px] font-black uppercase tracking-wider text-white block leading-tight">
                    Custom Poster
                  </span>
                  <span className="text-[9.5px] text-sky-300/80 block mt-0.5">
                    A3–A6 Wall Art
                  </span>
                </div>
              </Link>

              <Link
                href="/merchandise"
                onClick={() => setShowCustomSheet(false)}
                className={`flex flex-col gap-1.5 p-3 rounded-xl border transition-all active:scale-[0.97] ${
                  pathname.startsWith('/merchandise')
                    ? 'bg-violet-600/25 border-violet-400/60 text-white'
                    : 'bg-[#120e1e]/90 border-violet-500/30 text-neutral-200'
                }`}
              >
                <div className="w-8 h-8 rounded-lg bg-violet-600/25 border border-violet-400/40 flex items-center justify-center text-violet-300">
                  <Shirt className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[11px] font-black uppercase tracking-wider text-white block leading-tight">
                    T-Shirts &amp; Hoodies
                  </span>
                  <span className="text-[9.5px] text-violet-300/80 block mt-0.5">
                    Front &amp; Back Print
                  </span>
                </div>
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Compact Fixed Bottom Bar */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="fixed bottom-0 inset-x-0 z-50 bg-[#0b0406]/92 backdrop-blur-xl border-t border-white/10 shadow-[0_-6px_28px_rgba(0,0,0,0.75)] mobile-safe-bottom"
      >
        <div className="grid grid-cols-5 h-[58px] max-w-md mx-auto px-1">
          {/* Home */}
          <Link
            href="/"
            onClick={() => setShowCustomSheet(false)}
            className={`relative flex flex-col items-center justify-center gap-0.5 transition-colors active:scale-95 ${
              isHome ? 'text-white' : 'text-neutral-400'
            }`}
          >
            {isHome && (
              <span className="absolute top-0 w-7 h-[2px] rounded-full bg-gradient-to-r from-[#C1121F] to-[#FF4D4D]" />
            )}
            <Home className={`w-[19px] h-[19px] ${isHome ? 'text-[#FF4D4D]' : ''}`} />
            <span className="text-[9.5px] font-extrabold tracking-wide">Home</span>
          </Link>

          {/* Explore / Search */}
          <Link
            href="/search"
            onClick={() => setShowCustomSheet(false)}
            className={`relative flex flex-col items-center justify-center gap-0.5 transition-colors active:scale-95 ${
              isExplore ? 'text-white' : 'text-neutral-400'
            }`}
          >
            {isExplore && (
              <span className="absolute top-0 w-7 h-[2px] rounded-full bg-gradient-to-r from-[#C1121F] to-[#FF4D4D]" />
            )}
            <Compass className={`w-[19px] h-[19px] ${isExplore ? 'text-[#FF4D4D]' : ''}`} />
            <span className="text-[9.5px] font-extrabold tracking-wide">Explore</span>
          </Link>

          {/* Custom Studios Trigger */}
          <button
            type="button"
            onClick={() => setShowCustomSheet((prev) => !prev)}
            className={`relative flex flex-col items-center justify-center gap-0.5 transition-colors active:scale-95 cursor-pointer ${
              isCustom || showCustomSheet ? 'text-white' : 'text-neutral-400'
            }`}
            aria-expanded={showCustomSheet}
          >
            {(isCustom || showCustomSheet) && (
              <span className="absolute top-0 w-7 h-[2px] rounded-full bg-gradient-to-r from-violet-400 to-cyan-400" />
            )}
            <Sparkles
              className={`w-[19px] h-[19px] ${
                pathname.startsWith('/merchandise')
                  ? 'text-violet-400'
                  : pathname.startsWith('/custom-poster')
                    ? 'text-[#00E5FF]'
                    : showCustomSheet
                      ? 'text-[#FF4D4D]'
                      : ''
              }`}
            />
            <span className="text-[9.5px] font-extrabold tracking-wide">Custom</span>
          </button>

          {/* Cart */}
          <Link
            href="/cart"
            onClick={() => setShowCustomSheet(false)}
            className={`relative flex flex-col items-center justify-center gap-0.5 transition-colors active:scale-95 ${
              isCart ? 'text-white' : 'text-neutral-400'
            }`}
          >
            {isCart && (
              <span className="absolute top-0 w-7 h-[2px] rounded-full bg-gradient-to-r from-[#C1121F] to-[#FF4D4D]" />
            )}
            <div className="relative">
              <ShoppingCart className={`w-[19px] h-[19px] ${isCart ? 'text-[#FF4D4D]' : ''}`} />
              {cartCount > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-gradient-to-r from-[#C1121F] to-[#FF4D4D] text-white text-[9px] font-black flex items-center justify-center border border-[#0b0406]">
                  {cartCount > 99 ? '99+' : cartCount}
                </span>
              )}
            </div>
            <span className="text-[9.5px] font-extrabold tracking-wide">Cart</span>
          </Link>

          {/* Account */}
          <Link
            href={isAuthenticated ? '/account' : '/login'}
            onClick={() => setShowCustomSheet(false)}
            className={`relative flex flex-col items-center justify-center gap-0.5 transition-colors active:scale-95 ${
              isAccount ? 'text-white' : 'text-neutral-400'
            }`}
          >
            {isAccount && (
              <span className="absolute top-0 w-7 h-[2px] rounded-full bg-gradient-to-r from-[#C1121F] to-[#FF4D4D]" />
            )}
            <User className={`w-[19px] h-[19px] ${isAccount ? 'text-[#FF4D4D]' : ''}`} />
            <span className="text-[9.5px] font-extrabold tracking-wide">Account</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
