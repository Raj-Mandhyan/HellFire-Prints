'use client';

import Link from 'next/link';
import { useCart } from '@/context/CartContext';
import {
  ShoppingCart,
  User,
  Flame,
  Search,
  X,
  MoreVertical,
  ChevronRight,
  ChevronDown,
  Menu,
  Home,
  LayoutGrid,
  Image as ImageIcon,
  Shirt,
  Package,
  Shield,
  LogIn,
  Layers,
  MapPin,
} from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import UpdatesStrip from '@/components/UpdatesStrip';
import { MINIMUM_ORDER_VALUE } from '@/lib/pricing';
import { DEFAULT_STORE_MARKETING_STATE, StoreMarketingState } from '@/lib/marketing';

const MOBILE_DRAWER_CATEGORIES = [
  { label: 'Gaming', query: 'Gaming' },
  { label: 'Anime', query: 'Anime' },
  { label: 'Supercars', query: 'Supercars' },
  { label: 'Movies', query: 'Movies' },
  { label: 'Bauhaus', query: 'Bauhaus' },
  { label: 'Minimalist', query: 'Minimalist' },
];

export default function Navbar() {
  const { cartCount } = useCart();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const pathname = usePathname() || '/';
  const router = useRouter();

  const [isScrolled, setIsScrolled] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchVal, setSearchVal] = useState('');

  // Desktop three-dot popover menu state
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Mobile-only compact search & slide-over drawer states
  const [showMobileSearch, setShowMobileSearch] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [isCategoriesExpanded, setIsCategoriesExpanded] = useState(false);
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

  const handleSearchClick = () => {
    if (showSearch) {
      if (searchVal.trim()) {
        router.push(`/search?q=${encodeURIComponent(searchVal.trim())}`);
      } else {
        setShowSearch(false);
      }
    } else {
      setShowSearch(true);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchVal.trim()) {
      setShowMobileSearch(false);
      setIsMobileDrawerOpen(false);
      router.push(`/search?q=${encodeURIComponent(searchVal.trim())}`);
    }
  };

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 15) {
        setIsScrolled(true);
      } else {
        setIsScrolled(false);
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const fetchSession = () => {
    fetch('/api/auth/session')
      .then((res) => res.json())
      .then((data) => {
        if (data && data.authenticated) {
          setIsAuthenticated(true);
          if (data.user?.role === 'ADMIN') {
            setIsAdmin(true);
          }
        } else {
          setIsAuthenticated(false);
          setIsAdmin(false);
        }
      })
      .catch((err) => console.error('Session fetch error:', err));
  };

  useEffect(() => {
    fetchSession();
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMenuOpen(false);
        setIsMobileDrawerOpen(false);
        setShowMobileSearch(false);
      }
    };

    if (isMenuOpen || isMobileDrawerOpen || showMobileSearch) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleEscape);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isMenuOpen, isMobileDrawerOpen, showMobileSearch]);

  // Prevent background body scroll only while mobile slide-over drawer is open
  useEffect(() => {
    if (!isMobileDrawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isMobileDrawerOpen]);

  return (
    <>
      <header
        className={`sticky top-0 z-50 w-full transition-all duration-500 ${
          isScrolled
            ? 'premium-glass shadow-xl shadow-black/80 border-b border-neutral-900/80 bg-neutral-950/80'
            : 'border-b border-white/[0.04] md:border-transparent bg-[#0a0305]/80 md:bg-transparent backdrop-blur-md md:backdrop-blur-none'
        }`}
      >
        <UpdatesStrip
          updates={
            marketingConfig.delivery.campusOnlyEnabled
              ? [
                  marketingConfig.delivery.announcementHeadline,
                  `Orders will be placed for a minimum total of ₹${MINIMUM_ORDER_VALUE}. Below which, no orders will be accepted.`,
                ]
              : [
                  `Orders will be placed for a minimum total of ₹${MINIMUM_ORDER_VALUE}. Below which, no orders will be accepted.`,
                ]
          }
          variant="top-notice"
        />

        {/* ================================================================= */}
        {/* COMPACT MOBILE HEADER (< 768px ONLY)                              */}
        {/* ================================================================= */}
        <div className="flex md:hidden items-center justify-between px-3.5 h-[52px]">
          {/* Left: Compact Brand Logo */}
          <Link href="/" className="flex items-center gap-2 min-w-0">
            <div className="bg-gradient-to-br from-[#C1121F] to-[#FF4D4D] p-1.5 rounded-lg shrink-0 shadow-[0_0_12px_rgba(193,18,31,0.45)]">
              <Flame className="w-4 h-4 text-white animate-pulse-fire" />
            </div>
            <span className="font-extrabold tracking-[0.14em] text-[13px] text-white truncate">
              HELLFIRE <span className="text-[#C1121F] font-black">PRINTS</span>
            </span>
          </Link>

          {/* Right: Search, Cart (with count), Hamburger Menu */}
          <div className="flex items-center gap-0.5 text-neutral-300 shrink-0">
            <button
              type="button"
              onClick={() => setShowMobileSearch((prev) => !prev)}
              className={`p-2 rounded-xl transition-colors active:scale-90 cursor-pointer ${
                showMobileSearch ? 'text-white bg-white/10' : 'text-neutral-300'
              }`}
              aria-label="Search"
              aria-expanded={showMobileSearch}
            >
              {showMobileSearch ? (
                <X className="w-[19px] h-[19px]" />
              ) : (
                <Search className="w-[19px] h-[19px]" />
              )}
            </button>

            <Link
              href="/cart"
              className="p-2 rounded-xl relative text-neutral-300 active:scale-90 transition-transform"
              aria-label="Cart"
            >
              <ShoppingCart className="w-[19px] h-[19px]" />
              {cartCount > 0 && (
                <span className="absolute top-0.5 right-0.5 min-w-[16px] h-[16px] px-1 bg-gradient-to-r from-[#C1121F] to-[#FF4D4D] text-white text-[9px] font-black rounded-full flex items-center justify-center border border-[#0b0406]">
                  {cartCount > 99 ? '99+' : cartCount}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={() => setIsMobileDrawerOpen(true)}
              className="p-2 rounded-xl text-neutral-200 hover:text-white active:scale-90 transition-transform cursor-pointer"
              aria-label="Open Navigation Menu"
              aria-expanded={isMobileDrawerOpen}
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Mobile Expandable Compact Search Bar */}
        {showMobileSearch && (
          <div className="md:hidden px-3.5 pb-3 pt-1 border-t border-white/8 bg-[#0c0406]/95 backdrop-blur-xl animate-fade-in">
            <form onSubmit={handleSearchSubmit} className="relative flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                <input
                  type="text"
                  value={searchVal}
                  onChange={(e) => setSearchVal(e.target.value)}
                  placeholder="Search posters, anime, cars, movies..."
                  autoFocus
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl pl-9 pr-8 py-2 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-[#C1121F]"
                />
                {searchVal && (
                  <button
                    type="button"
                    onClick={() => setSearchVal('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#C1121F] to-[#FF4D4D] text-white text-[10px] font-black uppercase tracking-wider shrink-0 active:scale-95"
              >
                Go
              </button>
            </form>
          </div>
        )}

        {/* ================================================================= */}
        {/* DESKTOP / LAPTOP HEADER (>= 768px) — 100% UNCHANGED ORIGINAL      */}
        {/* ================================================================= */}
        <div className="hidden md:flex max-w-7xl mx-auto px-6 h-16 items-center justify-between">
          {/* Left Side: Brand Logo */}
          <Link href="/" className="flex items-center gap-2 group">
            <div className="bg-gradient-to-br from-[#C1121F] to-[#FF4D4D] p-1.5 rounded-xl transition-all duration-300 group-hover:scale-110 group-hover:shadow-[0_0_16px_rgba(193,18,31,0.7)] group-active:scale-95">
              <Flame className="w-5 h-5 text-white animate-pulse-fire" />
            </div>
            <span className="font-extrabold tracking-widest text-lg sm:text-xl text-white transition-all duration-300 group-hover:text-transparent group-hover:bg-clip-text group-hover:bg-gradient-to-r group-hover:from-white group-hover:to-neutral-400">
              HELLFIRE{' '}
              <span className="text-[#C1121F] transition-colors duration-300 group-hover:text-[#FF4D4D] fiery-text-glow font-black">
                PRINTS
              </span>
            </span>
          </Link>

          {/* Center: Primary Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 text-xs sm:text-sm text-neutral-400 font-extrabold uppercase tracking-widest">
            <Link
              href="/"
              className={`hover:text-white transition-colors relative py-1.5 group ${
                pathname === '/' ? 'text-white font-bold' : ''
              }`}
            >
              Home
              <span
                className={`absolute bottom-0 left-0 h-[2px] bg-gradient-to-r from-[#C1121F] to-[#FF4D4D] transition-all duration-300 rounded-full ${
                  pathname === '/' ? 'w-full' : 'w-0 group-hover:w-full'
                }`}
              />
            </Link>
            <Link
              href="/#catalog"
              className="hover:text-white transition-colors relative py-1.5 group"
            >
              Posters
              <span className="absolute bottom-0 left-0 w-0 h-[2px] bg-gradient-to-r from-[#C1121F] to-[#FF4D4D] group-hover:w-full transition-all duration-300 rounded-full" />
            </Link>
            <Link
              href="/merchandise"
              className={`hover:text-white transition-colors relative py-1.5 group ${
                pathname.startsWith('/merchandise') ? 'text-violet-300 font-bold' : ''
              }`}
            >
              T-Shirts &amp; Hoodies
              <span
                className={`absolute bottom-0 left-0 h-[2px] bg-gradient-to-r from-violet-500 to-purple-400 transition-all duration-300 rounded-full ${
                  pathname.startsWith('/merchandise') ? 'w-full' : 'w-0 group-hover:w-full'
                }`}
              />
            </Link>
            <Link
              href="/custom-poster"
              className={`hover:text-white transition-colors relative py-1.5 group ${
                pathname === '/custom-poster' ? 'text-white font-bold' : ''
              }`}
            >
              Custom Poster Studio
              <span
                className={`absolute bottom-0 left-0 h-[2px] bg-gradient-to-r from-[#C1121F] to-[#FF4D4D] transition-all duration-300 rounded-full ${
                  pathname === '/custom-poster' ? 'w-full' : 'w-0 group-hover:w-full'
                }`}
              />
            </Link>
          </nav>

          {/* Right Side: Quick Action Icons */}
          <div className="flex items-center gap-3 sm:gap-4 text-neutral-400">
            <div className="flex items-center gap-1.5">
              {showSearch && (
                <form onSubmit={handleSearchSubmit} className="relative flex items-center animate-fade-in">
                  <input
                    type="text"
                    value={searchVal}
                    onChange={(e) => setSearchVal(e.target.value)}
                    placeholder="Search posters..."
                    className="bg-neutral-900 border border-neutral-800 text-white rounded-xl px-3 py-1.5 text-xs w-32 sm:w-44 placeholder-neutral-500 focus:outline-none focus:border-[#C1121F] transition-all"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setShowSearch(false);
                      setSearchVal('');
                    }}
                    className="absolute right-2 text-neutral-500 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </form>
              )}
              <button
                type="button"
                onClick={handleSearchClick}
                className="p-2.5 hover:text-white transition-all hover:scale-110 active:scale-90 cursor-pointer"
                aria-label="Search"
              >
                <Search className="w-4.5 h-4.5" />
              </button>
            </div>

            <Link
              href="/cart"
              className="p-2.5 hover:text-white transition-all hover:scale-110 active:scale-90 relative"
              aria-label="Cart"
            >
              <ShoppingCart className="w-4.5 h-4.5" />
              {cartCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-gradient-to-r from-[#C1121F] to-[#FF4D4D] text-white text-[9px] font-black w-5 h-5 rounded-full flex items-center justify-center shadow-md shadow-black/50 border border-neutral-950">
                  {cartCount}
                </span>
              )}
            </Link>

            <Link
              href={isAuthenticated ? '/account' : '/login'}
              className="p-2.5 hover:text-white transition-all hover:scale-110 active:scale-90"
              aria-label="Account"
            >
              <User className="w-4.5 h-4.5" />
            </Link>

            {/* Three-Dot Popover Menu */}
            <div className="relative flex items-center" ref={menuRef}>
              <button
                type="button"
                onClick={() => setIsMenuOpen(!isMenuOpen)}
                className={`p-2.5 transition-all hover:scale-110 active:scale-90 cursor-pointer ${
                  isMenuOpen ? 'text-white scale-110' : 'hover:text-white text-neutral-400'
                }`}
                aria-label="Toggle Navigation Menu"
                aria-expanded={isMenuOpen}
              >
                <MoreVertical className="w-4.5 h-4.5" />
              </button>

              {isMenuOpen && (
                <div className="absolute right-0 top-11 w-72 bg-neutral-950/95 backdrop-blur-xl rounded-2xl p-4.5 shadow-[0_20px_50px_rgba(0,0,0,0.85)] border border-neutral-800/80 z-50 animate-fade-in text-left space-y-4">
                  {/* Category: Shop Studios */}
                  <div className="space-y-1.5">
                    <h4 className="text-[9px] text-neutral-500 font-extrabold uppercase tracking-widest border-b border-neutral-900/60 pb-1.5 pl-1 select-none">
                      Shop Sections
                    </h4>
                    <ul className="space-y-1 text-xs font-semibold uppercase tracking-wider text-neutral-300">
                      <li>
                        <Link
                          href="/merchandise"
                          onClick={() => setIsMenuOpen(false)}
                          className={`flex items-center justify-between px-2.5 py-2 rounded-xl transition-all ${
                            pathname.startsWith('/merchandise')
                              ? 'bg-violet-600/20 border border-violet-500/40 text-violet-200 font-bold'
                              : 'hover:bg-neutral-900/40 border border-transparent hover:text-white'
                          }`}
                        >
                          <span>T-Shirts &amp; Hoodies</span>
                          <ChevronRight className="w-3.5 h-3.5 text-violet-400" />
                        </Link>
                      </li>
                      <li>
                        <Link
                          href="/custom-poster"
                          onClick={() => setIsMenuOpen(false)}
                          className={`flex items-center justify-between px-2.5 py-2 rounded-xl transition-all ${
                            pathname === '/custom-poster'
                              ? 'bg-[#C1121F]/15 border border-[#C1121F]/30 text-white font-bold'
                              : 'hover:bg-neutral-900/40 border border-transparent hover:text-white'
                          }`}
                        >
                          <span>Custom Poster Studio</span>
                          <ChevronRight className="w-3.5 h-3.5 opacity-40" />
                        </Link>
                      </li>
                    </ul>
                  </div>

                  {/* Category: Account */}
                  <div className="space-y-1.5">
                    <h4 className="text-[9px] text-neutral-500 font-extrabold uppercase tracking-widest border-b border-neutral-900/60 pb-1.5 pl-1 select-none">
                      My Account
                    </h4>
                    <ul className="space-y-1 text-xs font-semibold uppercase tracking-wider text-neutral-300">
                      {isAuthenticated ? (
                        <li>
                          <Link
                            href="/account"
                            onClick={() => setIsMenuOpen(false)}
                            className={`flex items-center justify-between px-2.5 py-2 rounded-xl transition-all ${
                              pathname === '/account'
                                ? 'bg-[#C1121F]/15 border border-[#C1121F]/30 text-white font-bold'
                                : 'hover:bg-neutral-900/40 border border-transparent hover:text-white'
                            }`}
                          >
                            <span>Dashboard &amp; Orders</span>
                            <ChevronRight className="w-3.5 h-3.5 opacity-40" />
                          </Link>
                        </li>
                      ) : (
                        <>
                          <li>
                            <Link
                              href="/login"
                              onClick={() => setIsMenuOpen(false)}
                              className={`flex items-center justify-between px-2.5 py-2 rounded-xl transition-all ${
                                pathname === '/login'
                                  ? 'bg-[#C1121F]/15 border border-[#C1121F]/30 text-white font-bold'
                                  : 'hover:bg-neutral-900/40 border border-transparent hover:text-white'
                              }`}
                            >
                              <span>Sign In</span>
                              <ChevronRight className="w-3.5 h-3.5 opacity-40" />
                            </Link>
                          </li>
                          <li>
                            <Link
                              href="/signup"
                              onClick={() => setIsMenuOpen(false)}
                              className={`flex items-center justify-between px-2.5 py-2 rounded-xl transition-all ${
                                pathname === '/signup'
                                  ? 'bg-[#C1121F]/15 border border-[#C1121F]/30 text-white font-bold'
                                  : 'hover:bg-neutral-900/40 border border-transparent hover:text-white'
                              }`}
                            >
                              <span>Register</span>
                              <ChevronRight className="w-3.5 h-3.5 opacity-40" />
                            </Link>
                          </li>
                        </>
                      )}
                    </ul>
                  </div>

                  {/* Category: Admin (Conditional) */}
                  {isAdmin && (
                    <div className="space-y-1.5">
                      <h4 className="text-[9px] text-neutral-500 font-extrabold uppercase tracking-widest border-b border-neutral-900/60 pb-1.5 pl-1 select-none">
                        Admin Clearance
                      </h4>
                      <ul className="space-y-1 text-xs font-semibold uppercase tracking-wider text-neutral-300">
                        <li>
                          <Link
                            href="/admin"
                            onClick={() => setIsMenuOpen(false)}
                            className={`flex items-center justify-between px-2.5 py-2 rounded-xl transition-all ${
                              pathname.startsWith('/admin')
                                ? 'bg-[#C1121F]/15 border border-[#C1121F]/30 text-[#FF4D4D] font-bold'
                                : 'hover:bg-neutral-900/40 border border-transparent hover:text-white'
                            }`}
                          >
                            <span>Admin Control Panel</span>
                            <ChevronRight className="w-3.5 h-3.5 text-[#C1121F]" />
                          </Link>
                        </li>
                        <li>
                          <Link
                            href="/test-db"
                            onClick={() => setIsMenuOpen(false)}
                            className={`flex items-center justify-between px-2.5 py-2 rounded-xl transition-all ${
                              pathname === '/test-db'
                                ? 'bg-[#C1121F]/15 border border-[#C1121F]/30 text-[#FF4D4D] font-bold'
                                : 'hover:bg-neutral-900/40 border border-transparent hover:text-white'
                            }`}
                          >
                            <span>Live Database Test</span>
                            <ChevronRight className="w-3.5 h-3.5 text-[#C1121F]" />
                          </Link>
                        </li>
                      </ul>
                    </div>
                  )}

                  {/* Category: Company Info */}
                  <div className="space-y-1.5">
                    <h4 className="text-[9px] text-neutral-500 font-extrabold uppercase tracking-widest border-b border-neutral-900/60 pb-1.5 pl-1 select-none">
                      Information
                    </h4>
                    <ul className="space-y-1 text-[11px] font-semibold text-neutral-400">
                      <li>
                        <Link
                          href="/about-us"
                          onClick={() => setIsMenuOpen(false)}
                          className={`flex items-center justify-between px-2 py-1.5 rounded-lg transition-all ${
                            pathname === '/about-us'
                              ? 'bg-neutral-900 text-white font-bold'
                              : 'hover:bg-neutral-900/30 hover:text-neutral-200'
                          }`}
                        >
                          <span>About Us</span>
                          <ChevronRight className="w-3.5 h-3.5 opacity-25" />
                        </Link>
                      </li>
                      <li>
                        <Link
                          href="/contact-us"
                          onClick={() => setIsMenuOpen(false)}
                          className={`flex items-center justify-between px-2 py-1.5 rounded-lg transition-all ${
                            pathname === '/contact-us'
                              ? 'bg-neutral-900 text-white font-bold'
                              : 'hover:bg-neutral-900/30 hover:text-neutral-200'
                          }`}
                        >
                          <span>Contact Us</span>
                          <ChevronRight className="w-3.5 h-3.5 opacity-25" />
                        </Link>
                      </li>
                      <li>
                        <Link
                          href="/terms-and-conditions"
                          onClick={() => setIsMenuOpen(false)}
                          className={`flex items-center justify-between px-2 py-1.5 rounded-lg transition-all ${
                            pathname === '/terms-and-conditions'
                              ? 'bg-neutral-900 text-white font-bold'
                              : 'hover:bg-neutral-900/30 hover:text-neutral-200'
                          }`}
                        >
                          <span>Terms &amp; Conditions</span>
                          <ChevronRight className="w-3.5 h-3.5 opacity-25" />
                        </Link>
                      </li>
                      <li>
                        <Link
                          href="/privacy-policy"
                          onClick={() => setIsMenuOpen(false)}
                          className={`flex items-center justify-between px-2 py-1.5 rounded-lg transition-all ${
                            pathname === '/privacy-policy'
                              ? 'bg-neutral-900 text-white font-bold'
                              : 'hover:bg-neutral-900/30 hover:text-neutral-200'
                          }`}
                        >
                          <span>Privacy Policy</span>
                          <ChevronRight className="w-3.5 h-3.5 opacity-25" />
                        </Link>
                      </li>
                      <li>
                        <Link
                          href="/shipping-policy"
                          onClick={() => setIsMenuOpen(false)}
                          className={`flex items-center justify-between px-2 py-1.5 rounded-lg transition-all ${
                            pathname === '/shipping-policy'
                              ? 'bg-neutral-900 text-white font-bold'
                              : 'hover:bg-neutral-900/30 hover:text-neutral-200'
                          }`}
                        >
                          <span>Shipping Policy</span>
                          <ChevronRight className="w-3.5 h-3.5 opacity-25" />
                        </Link>
                      </li>
                      <li>
                        <Link
                          href="/cancellation-and-refund-policy"
                          onClick={() => setIsMenuOpen(false)}
                          className={`flex items-center justify-between px-2 py-1.5 rounded-lg transition-all ${
                            pathname === '/cancellation-and-refund-policy'
                              ? 'bg-neutral-900 text-white font-bold'
                              : 'hover:bg-neutral-900/30 hover:text-neutral-200'
                          }`}
                        >
                          <span>Refund Policy</span>
                          <ChevronRight className="w-3.5 h-3.5 opacity-25" />
                        </Link>
                      </li>
                    </ul>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* =================================================================== */}
      {/* MOBILE SLIDE-OVER NAVIGATION DRAWER (< 768px ONLY)                  */}
      {/* =================================================================== */}
      {isMobileDrawerOpen && (
        <div className="fixed inset-0 z-[70] md:hidden flex justify-end">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm animate-fade-in"
            onClick={() => setIsMobileDrawerOpen(false)}
            aria-hidden="true"
          />

          {/* Slide-over Panel */}
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Mobile Navigation"
            className="relative z-10 w-[84vw] max-w-[320px] h-full bg-[#0b0406] border-l border-[#C1121F]/25 shadow-[-16px_0_48px_rgba(0,0,0,0.9)] flex flex-col animate-mobile-drawer overflow-hidden"
          >
            {/* Drawer Header */}
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/10 bg-[#120508]">
              <Link
                href="/"
                onClick={() => setIsMobileDrawerOpen(false)}
                className="flex items-center gap-2"
              >
                <div className="bg-gradient-to-br from-[#C1121F] to-[#FF4D4D] p-1.5 rounded-lg">
                  <Flame className="w-4 h-4 text-white" />
                </div>
                <span className="font-extrabold tracking-[0.14em] text-xs text-white">
                  HELLFIRE <span className="text-[#C1121F] font-black">PRINTS</span>
                </span>
              </Link>
              <button
                type="button"
                onClick={() => setIsMobileDrawerOpen(false)}
                className="p-2 rounded-xl bg-white/5 border border-white/10 text-neutral-300 hover:text-white active:scale-90 cursor-pointer"
                aria-label="Close Navigation Menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Drawer Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-5">
              {/* Primary Navigation */}
              <div className="space-y-1">
                <p className="px-2.5 text-[9.5px] font-black uppercase tracking-widest text-neutral-500 mb-1.5">
                  Explore
                </p>

                <Link
                  href="/"
                  onClick={() => setIsMobileDrawerOpen(false)}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-colors ${
                    pathname === '/'
                      ? 'bg-[#C1121F]/15 border border-[#C1121F]/35 text-white'
                      : 'text-neutral-300 hover:bg-white/5 border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Home className="w-4 h-4 text-[#FF4D4D]" />
                    Home
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 opacity-40" />
                </Link>

                <Link
                  href="/#mobile-catalog"
                  onClick={() => setIsMobileDrawerOpen(false)}
                  className="flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-extrabold uppercase tracking-wider text-neutral-300 hover:bg-white/5 border border-transparent"
                >
                  <span className="flex items-center gap-2.5">
                    <LayoutGrid className="w-4 h-4 text-[#FF4D4D]" />
                    Posters
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 opacity-40" />
                </Link>

                <Link
                  href="/custom-poster"
                  onClick={() => setIsMobileDrawerOpen(false)}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-colors ${
                    pathname.startsWith('/custom-poster')
                      ? 'bg-[#287BFF]/15 border border-[#00E5FF]/40 text-white'
                      : 'text-neutral-300 hover:bg-white/5 border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <ImageIcon className="w-4 h-4 text-[#00E5FF]" />
                    Custom Posters
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-[#00E5FF]/60" />
                </Link>

                <Link
                  href="/merchandise"
                  onClick={() => setIsMobileDrawerOpen(false)}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-colors ${
                    pathname.startsWith('/merchandise')
                      ? 'bg-violet-600/20 border border-violet-500/40 text-violet-200'
                      : 'text-neutral-300 hover:bg-white/5 border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Shirt className="w-4 h-4 text-violet-400" />
                    T-Shirts &amp; Hoodies
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-violet-400/70" />
                </Link>

                {/* Collapsible Categories */}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setIsCategoriesExpanded((v) => !v)}
                    className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-extrabold uppercase tracking-wider text-neutral-300 hover:bg-white/5 cursor-pointer"
                    aria-expanded={isCategoriesExpanded}
                  >
                    <span className="flex items-center gap-2.5">
                      <Layers className="w-4 h-4 text-[#C1121F]" />
                      Categories
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-neutral-400 transition-transform duration-200 ${
                        isCategoriesExpanded ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {isCategoriesExpanded && (
                    <div className="mt-1 ml-3 pl-3 border-l border-[#C1121F]/25 grid grid-cols-2 gap-1.5 py-1">
                      {MOBILE_DRAWER_CATEGORIES.map((cat) => (
                        <Link
                          key={cat.query}
                          href={`/search?category=${encodeURIComponent(cat.query)}`}
                          onClick={() => setIsMobileDrawerOpen(false)}
                          className="px-2.5 py-2 rounded-lg bg-white/[0.03] border border-white/8 text-[11px] font-bold text-neutral-300 hover:text-white hover:border-[#C1121F]/40"
                        >
                          {cat.label}
                        </Link>
                      ))}
                      <Link
                        href="/search"
                        onClick={() => setIsMobileDrawerOpen(false)}
                        className="col-span-2 px-2.5 py-2 rounded-lg bg-[#C1121F]/10 border border-[#C1121F]/30 text-[10px] font-black uppercase tracking-wider text-[#FF4D4D] text-center"
                      >
                        Search Full Catalog
                      </Link>
                    </div>
                  )}
                </div>
              </div>

              {/* Account & Orders */}
              <div className="space-y-1 pt-2 border-t border-white/8">
                <p className="px-2.5 text-[9.5px] font-black uppercase tracking-widest text-neutral-500 mb-1.5">
                  Account
                </p>

                {isAuthenticated ? (
                  <>
                    <Link
                      href="/account"
                      onClick={() => setIsMobileDrawerOpen(false)}
                      className="flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-extrabold uppercase tracking-wider text-neutral-200 hover:bg-white/5"
                    >
                      <span className="flex items-center gap-2.5">
                        <Package className="w-4 h-4 text-[#FF4D4D]" />
                        My Orders
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 opacity-40" />
                    </Link>
                    <Link
                      href="/account"
                      onClick={() => setIsMobileDrawerOpen(false)}
                      className="flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-extrabold uppercase tracking-wider text-neutral-300 hover:bg-white/5"
                    >
                      <span className="flex items-center gap-2.5">
                        <User className="w-4 h-4 text-neutral-400" />
                        My Account
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 opacity-40" />
                    </Link>
                  </>
                ) : (
                  <div className="grid grid-cols-2 gap-2 px-1 pt-1">
                    <Link
                      href="/login"
                      onClick={() => setIsMobileDrawerOpen(false)}
                      className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-gradient-to-r from-[#C1121F] to-[#FF4D4D] text-white text-[11px] font-black uppercase tracking-wider"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      Sign In
                    </Link>
                    <Link
                      href="/signup"
                      onClick={() => setIsMobileDrawerOpen(false)}
                      className="flex items-center justify-center py-2.5 rounded-xl bg-white/5 border border-white/15 text-neutral-200 text-[11px] font-black uppercase tracking-wider"
                    >
                      Register
                    </Link>
                  </div>
                )}

                {isAdmin && (
                  <Link
                    href="/admin"
                    onClick={() => setIsMobileDrawerOpen(false)}
                    className="mt-1 flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-extrabold uppercase tracking-wider bg-[#C1121F]/12 border border-[#C1121F]/35 text-[#FF4D4D]"
                  >
                    <span className="flex items-center gap-2.5">
                      <Shield className="w-4 h-4" />
                      Admin Panel
                    </span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>

              {/* IIEST Shibpur Campus Delivery Notice */}
              {marketingConfig.delivery.campusOnlyEnabled && (
                <Link
                  href="/shipping-policy"
                  onClick={() => setIsMobileDrawerOpen(false)}
                  className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-950/30 border border-amber-500/35 text-left"
                >
                  <MapPin className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="text-[10px] font-black uppercase tracking-wider text-amber-200 leading-snug">
                      {marketingConfig.delivery.announcementHeadline}
                    </p>
                    <p className="text-[9.5px] text-neutral-400 leading-snug">
                      Hostels, Halls &amp; Campus • PIN {marketingConfig.delivery.allowedPincodes.join(', ')}
                    </p>
                  </div>
                </Link>
              )}

              {/* Support & Policies */}
              <div className="pt-2 border-t border-white/8">
                <p className="px-2.5 text-[9.5px] font-black uppercase tracking-widest text-neutral-500 mb-2">
                  Support &amp; Info
                </p>
                <div className="grid grid-cols-2 gap-1.5 px-1 text-[11px] font-semibold text-neutral-400">
                  <Link
                    href="/about-us"
                    onClick={() => setIsMobileDrawerOpen(false)}
                    className="px-2.5 py-2 rounded-lg hover:bg-white/5 hover:text-white"
                  >
                    About Us
                  </Link>
                  <Link
                    href="/contact-us"
                    onClick={() => setIsMobileDrawerOpen(false)}
                    className="px-2.5 py-2 rounded-lg hover:bg-white/5 hover:text-white"
                  >
                    Contact Us
                  </Link>
                  <Link
                    href="/shipping-policy"
                    onClick={() => setIsMobileDrawerOpen(false)}
                    className="px-2.5 py-2 rounded-lg hover:bg-white/5 hover:text-white"
                  >
                    Shipping
                  </Link>
                  <Link
                    href="/cancellation-and-refund-policy"
                    onClick={() => setIsMobileDrawerOpen(false)}
                    className="px-2.5 py-2 rounded-lg hover:bg-white/5 hover:text-white"
                  >
                    Refund Policy
                  </Link>
                  <Link
                    href="/terms-and-conditions"
                    onClick={() => setIsMobileDrawerOpen(false)}
                    className="px-2.5 py-2 rounded-lg hover:bg-white/5 hover:text-white"
                  >
                    Terms
                  </Link>
                  <Link
                    href="/privacy-policy"
                    onClick={() => setIsMobileDrawerOpen(false)}
                    className="px-2.5 py-2 rounded-lg hover:bg-white/5 hover:text-white"
                  >
                    Privacy
                  </Link>
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
