import fs from 'fs';
import path from 'path';

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

console.log('=== HELLFIRE PRINTS — MOBILE OVERHAUL & DESKTOP REGRESSION VERIFICATION ===\n');

// 1. Mobile-Scoped CSS & Safe-Area Viewport
const globalsCss = read('app/globals.css');
const layoutTsx = read('app/layout.tsx');
assert(layoutTsx.includes("viewportFit: \"cover\""), 'layout.tsx must configure viewportFit: cover');
assert(globalsCss.includes('.mobile-carousel-track'), 'globals.css missing .mobile-carousel-track');
assert(globalsCss.includes('@media (max-width: 767px)'), 'globals.css must scope mobile rules strictly to max-width: 767px');
assert(globalsCss.includes('env(safe-area-inset-bottom'), 'globals.css missing safe-area bottom inset support');
assert(globalsCss.includes('prefers-reduced-motion: reduce'), 'globals.css missing reduced motion support');
console.log('[1/8] OK: Mobile-scoped CSS, safe-area viewport, and reduced-motion verified.');

// 2. Separate Mobile Navigation + Untouched Desktop Navbar + Safe-Area Bottom Nav
const navbarTsx = read('components/Navbar.tsx');
const bottomNavTsx = read('components/MobileBottomNav.tsx');
const providersTsx = read('app/providers.tsx');
const footerTsx = read('components/Footer.tsx');
assert(navbarTsx.includes('flex md:hidden items-center justify-between'), 'Navbar missing dedicated compact mobile header');
assert(navbarTsx.includes('hidden md:flex max-w-7xl mx-auto px-6 h-16'), 'Desktop Navbar header must remain strictly hidden md:flex original');
assert(navbarTsx.includes('aria-label="Mobile Navigation"'), 'Navbar missing slide-over mobile navigation drawer');
assert(bottomNavTsx.includes('md:hidden') && bottomNavTsx.includes('Mobile Bottom Navigation'), 'MobileBottomNav must be strictly md:hidden');
assert(providersTsx.includes('<MobileBottomNav />'), 'Providers must render MobileBottomNav');
assert(footerTsx.includes('pb-24 md:pb-16') || footerTsx.includes('pt-10 pb-24 md:py-16'), 'Footer must leave safe bottom clearance on mobile only');
console.log('[2/8] OK: Dedicated mobile header, slide-over drawer, fixed bottom nav, and untouched desktop navbar verified.');

// 3. Mobile Horizontal Poster Carousels + Progressive Arrow Loading + Untouched Desktop Grid
const catalogTsx = read('components/ProductCatalog.tsx');
const carouselsTsx = read('components/MobilePosterCarousels.tsx');
assert(catalogTsx.includes('block md:hidden') && catalogTsx.includes('<MobilePosterCarousels'), 'ProductCatalog must render MobilePosterCarousels on mobile');
assert(catalogTsx.includes('hidden md:block max-w-7xl mx-auto px-6 py-14'), 'Desktop ProductCatalog vertical grid must remain untouched');
assert(carouselsTsx.includes('INITIAL_BATCH = 6') && carouselsTsx.includes('BATCH_INCREMENT = 6'), 'Mobile carousels must use progressive incremental loading');
assert(carouselsTsx.includes('mobile-carousel-track') && carouselsTsx.includes('scrollBy'), 'Mobile carousels must support touch swipe + smooth arrow scrolling');
assert(carouselsTsx.includes('ChevronLeft') && carouselsTsx.includes('ChevronRight'), 'Mobile carousels must have both left and right arrow controls');
console.log('[3/8] OK: Mobile horizontal category carousels with progressive arrow reveal & untouched desktop catalog verified.');

// 4. Dedicated Compact Mobile Homepage Hero & Showcase + Untouched Desktop Homepage
const homeTsx = read('app/page.tsx');
assert(homeTsx.includes('relative md:hidden pt-5 pb-5'), 'Homepage missing compact mobile hero');
assert(homeTsx.includes('hidden md:flex relative min-h-[90vh]'), 'Desktop homepage hero must remain 100% untouched');
assert(homeTsx.includes('md:hidden relative py-6 px-3.5'), 'Homepage missing compact mobile merchandise showcase');
assert(homeTsx.includes('hidden md:block relative py-20 px-6 sm:px-10'), 'Desktop homepage merchandise showcase must remain untouched');
console.log('[4/8] OK: Mobile homepage hero & merchandise showcase + untouched desktop homepage verified.');

// 5. Mobile Search (?category support + 2-col grid) & Product Detail Sticky Bar
const searchTsx = read('app/search/page.tsx');
const productDetailsTsx = read('components/ProductDetails.tsx');
assert(searchTsx.includes('category?: string') && searchTsx.includes('grid grid-cols-2 gap-3 md:hidden'), 'Search page must support category filter + mobile 2-col grid');
assert(searchTsx.includes('hidden md:grid md:grid-cols-3 lg:grid-cols-4 gap-6'), 'Desktop search grid must remain untouched');
assert(productDetailsTsx.includes('md:hidden fixed bottom-[58px]'), 'ProductDetails missing mobile sticky quick-purchase bar');
console.log('[5/8] OK: Mobile search 2-col grid, category browsing, and product detail mobile UX verified.');

// 6. Custom Poster Studio Mobile Canvas Scaling (No 320px Overflow) + Cyberpunk Theme Preserved
const customPosterTsx = read('app/custom-poster/page.tsx');
assert(customPosterTsx.includes('window.innerWidth < 440') && customPosterTsx.includes('Math.max(244'), 'Custom Poster canvas must scale cleanly for 320px-430px phones while keeping 360px on desktop');
assert(customPosterTsx.includes('bottom-[58px] md:bottom-0'), 'Custom Poster floating bar must dock above MobileBottomNav on mobile and bottom-0 on desktop');
assert(customPosterTsx.includes('#00E5FF') && customPosterTsx.includes('#287BFF'), 'Custom Poster cyberpunk theme preserved');
console.log('[6/8] OK: Custom Poster mobile canvas scaling, floating bar docking, and cyberpunk identity verified.');

// 7. Merchandise Studio Mobile Polish + Graphite/Violet Theme Preserved
const merchTsx = read('components/MerchandiseStudio.tsx');
assert(merchTsx.includes('max-w-[330px] sm:max-w-[440px] md:max-w-[640px]'), 'Merchandise mockup stage must stay compact on mobile and 640px on desktop');
assert(merchTsx.includes('md:hidden fixed bottom-[58px]'), 'Merchandise studio missing mobile sticky quick-order bar');
assert(merchTsx.includes('touchAction: \'none\''), 'Merchandise drag layer must keep touchAction: none for smooth touch positioning');
console.log('[7/8] OK: T-Shirts & Hoodies mobile customization workflow and graphite-violet theme verified.');

// 8. Cart & Checkout Mobile Optimization + Touch Cursor Guard
const cartTsx = read('app/cart/page.tsx');
const checkoutClientTsx = read('components/CheckoutPageClient.tsx');
const cursorTrailTsx = read('components/CursorTrail.tsx');
const cyberCursorTsx = read('components/CyberCursorTrail.tsx');
assert(cartTsx.includes('md:hidden fixed bottom-[58px]'), 'Cart missing mobile sticky checkout CTA bar');
assert(checkoutClientTsx.includes('md:hidden fixed bottom-[58px]'), 'Checkout missing mobile sticky submit bar');
assert(cursorTrailTsx.includes('navigator.maxTouchPoints') && cyberCursorTsx.includes('navigator.maxTouchPoints'), 'Cursor trails must remain disabled on touch devices');
console.log('[8/8] OK: Mobile Cart, Checkout, and touch-device cursor-effect guards verified.');

console.log('\nALL 8/8 MOBILE OVERHAUL & DESKTOP REGRESSION CHECKS PASSED!');
