'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import OrderCelebration from '@/components/OrderCelebration';
import {
  DEFAULT_STORE_PRICING_STATE,
  StorePricingState,
} from '@/lib/pricing';

export interface CartItem {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  productImage: string;
  variantId: string;
  customPosterId?: string | null;
  customMerchandiseId?: string | null;
  merchandiseDetails?: {
    productType: string;
    productTypeLabel: string;
    color: string;
    frontDesignUrl: string | null;
    backDesignUrl: string | null;
    frontPreviewUrl: string | null;
    backPreviewUrl: string | null;
    frontMockupUrl: string;
    backMockupUrl: string;
  } | null;
  configuration?: unknown;
  orientation?: string | null;
  sizeName: string;
  paperType: string;
  quantity: number;
  retailMrpUnitPrice?: number;
  originalUnitPrice?: number;
  festivalUnitPrice?: number;
  unitPrice: number;
  retailMrpLineTotal?: number;
  originalLineTotal?: number;
  lineTotal: number;
  lineSavings?: number;
  stock: number;
  SKU: string;
}

interface Cart {
  items: CartItem[];
  retailMrpSubtotal?: number;
  originalSubtotal?: number;
  festivalDiscount?: number;
  mrpSavings?: number;
  subtotal: number;
  quantityDiscount?: number;
  couponDiscount?: number;
  totalDiscount?: number;
  totalSavings?: number;
  shippingFee?: number;
  total: number;
  minimumOrderValue?: number;
  isMinimumOrderMet?: boolean;
  shortfallAmount?: number;
  isFestivalPricingActive?: boolean;
  festivalLabel?: string;
  appliedCoupon?: {
    code: string;
    discountType: string;
    discountValue: number;
  } | null;
  couponError?: string;
}

interface CartContextType {
  cart: Cart;
  cartCount: number;
  isLoading: boolean;
  pricingConfig: StorePricingState;
  refreshPricing: () => Promise<void>;
  addToCart: (
    productId: string | null,
    variantId: string | null,
    quantity: number,
    customPoster?: unknown,
    customPosterId?: string,
    productTitle?: string,
    customMerchandise?: unknown
  ) => Promise<{ success: boolean; error?: string }>;
  updateQuantity: (cartItemId: string, quantity: number) => Promise<{ success: boolean; error?: string }>;
  removeFromCart: (cartItemId: string) => Promise<{ success: boolean; error?: string }>;
  refreshCart: () => Promise<void>;
  triggerOrderConfirmed: (orderId: string, paymentMethod?: 'RAZORPAY' | 'COD') => void;
}

// Anchor CartContext on globalThis so HMR or multi-chunk client evaluation never creates duplicate context instances
const globalForCartContext = globalThis as unknown as {
  __hellfireCartContext?: React.Context<CartContextType | undefined>;
};

const CartContext =
  globalForCartContext.__hellfireCartContext ??
  createContext<CartContextType | undefined>(undefined);

globalForCartContext.__hellfireCartContext = CartContext;

function playTingSound() {
  try {
    const AudioContextClass = window.AudioContext || (window as unknown as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();

    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();

    osc.connect(gainNode);
    gainNode.connect(ctx.destination);

    osc.type = 'sine';
    osc.frequency.setValueAtTime(1318.51, ctx.currentTime); // E6
    osc.frequency.setValueAtTime(1975.53, ctx.currentTime + 0.08); // B6

    gainNode.gain.setValueAtTime(0, ctx.currentTime);
    gainNode.gain.linearRampToValueAtTime(0.12, ctx.currentTime + 0.02);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);

    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.4);
  } catch (error) {
    console.warn('Audio playback blocked or unsupported:', error);
  }
}

function playOrderConfirmedSound() {
  try {
    const AudioContextClass = window.AudioContext || (window as unknown as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();

    const notes = [1046.5, 1318.51, 2093.0];

    notes.forEach((freq, index) => {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();

      osc.connect(gainNode);
      gainNode.connect(ctx.destination);

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + index * 0.08);

      const startTime = ctx.currentTime + index * 0.08;
      gainNode.gain.setValueAtTime(0, startTime);
      gainNode.gain.linearRampToValueAtTime(0.1, startTime + 0.02);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.3);

      osc.start(startTime);
      osc.stop(startTime + 0.35);
    });
  } catch (error) {
    console.warn('Audio playback blocked or unsupported:', error);
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<Cart>({ items: [], subtotal: 0, total: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [pricingConfig, setPricingConfig] = useState<StorePricingState>(DEFAULT_STORE_PRICING_STATE);

  const [activeNotification, setActiveNotification] = useState<{
    id: number;
    title: string;
    subtitle?: string;
    type: 'cart' | 'order';
    stage: 'below' | 'middle' | 'fading';
  } | null>(null);

  const timeoutIdsRef = React.useRef<NodeJS.Timeout[]>([]);

  const triggerNotification = useCallback((title: string, type: 'cart' | 'order' = 'cart', subtitle?: string) => {
    timeoutIdsRef.current.forEach(clearTimeout);
    timeoutIdsRef.current = [];

    if (type === 'cart') {
      playTingSound();
    } else {
      playOrderConfirmedSound();
    }

    const id = Date.now();
    setActiveNotification({ id, title, subtitle, type, stage: 'below' });

    const t1 = setTimeout(() => {
      setActiveNotification((prev) => (prev && prev.id === id ? { ...prev, stage: 'middle' } : prev));
    }, 50);

    const t2 = setTimeout(() => {
      setActiveNotification((prev) => (prev && prev.id === id ? { ...prev, stage: 'fading' } : prev));
    }, 1600);

    const t3 = setTimeout(() => {
      setActiveNotification((prev) => (prev && prev.id === id ? null : prev));
    }, 2200);

    timeoutIdsRef.current = [t1, t2, t3];
  }, []);

  const triggerOrderConfirmed = useCallback(
    (orderId: string, paymentMethod: 'RAZORPAY' | 'COD' = 'RAZORPAY') => {
      const formattedId = orderId.substring(orderId.length - 6).toUpperCase();
      const subtitle =
        paymentMethod === 'COD'
          ? `Cash on Delivery • Order #${formattedId} placed.`
          : `Payment successful • Order #${formattedId} placed.`;
      triggerNotification(`Order #${formattedId}`, 'order', subtitle);
    },
    [triggerNotification]
  );

  // Fetch authoritative StorePricingConfig from PostgreSQL
  const refreshPricing = useCallback(async () => {
    try {
      const res = await fetch('/api/pricing', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as StorePricingState;
        if (data && typeof data.isFestivalPricingActive === 'boolean') {
          setPricingConfig(data);
        }
      }
    } catch (error) {
      console.error('Failed to fetch store pricing configuration:', error);
    }
  }, []);

  // Fetch the current cart state from the API
  const refreshCart = useCallback(async () => {
    try {
      setIsLoading(true);
      const res = await fetch('/api/cart', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setCart(data);
      }
    } catch (error) {
      console.error('Failed to fetch shopping cart state:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      refreshPricing();
      refreshCart();
    }, 0);
    return () => clearTimeout(timer);
  }, [refreshPricing, refreshCart]);

  const cartCount = useMemo(() => {
    return cart.items.reduce((total, item) => total + item.quantity, 0);
  }, [cart.items]);

  const addToCart = useCallback(
    async (
      productId: string | null,
      variantId: string | null,
      quantity: number,
      customPoster?: unknown,
      customPosterId?: string,
      productTitle?: string,
      customMerchandise?: unknown
    ) => {
      try {
        const res = await fetch('/api/cart', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            productId,
            variantId,
            quantity,
            customPoster,
            customPosterId,
            customMerchandise,
          }),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          await refreshCart();
          const displayTitle =
            productTitle ||
            (customMerchandise
              ? 'Custom Apparel'
              : customPoster
              ? 'Custom Poster'
              : 'Poster');
          triggerNotification(displayTitle);
          return { success: true };
        }
        return { success: false, error: data.error || 'Failed to add item to cart.' };
      } catch (error) {
        console.error('Error adding item to cart:', error);
        return { success: false, error: 'Network error. Please try again.' };
      }
    },
    [refreshCart, triggerNotification]
  );

  const updateQuantity = useCallback(
    async (cartItemId: string, quantity: number) => {
      try {
        const res = await fetch('/api/cart', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cartItemId, quantity }),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          await refreshCart();
          return { success: true };
        }
        return { success: false, error: data.error || 'Failed to update item quantity.' };
      } catch (error) {
        console.error('Error updating item quantity:', error);
        return { success: false, error: 'Network error. Please try again.' };
      }
    },
    [refreshCart]
  );

  const removeFromCart = useCallback(
    async (cartItemId: string) => {
      try {
        const res = await fetch(`/api/cart?cartItemId=${cartItemId}`, {
          method: 'DELETE',
        });
        const data = await res.json();
        if (res.ok && data.success) {
          await refreshCart();
          return { success: true };
        }
        return { success: false, error: data.error || 'Failed to remove item from cart.' };
      } catch (error) {
        console.error('Error removing item from cart:', error);
        return { success: false, error: 'Network error. Please try again.' };
      }
    },
    [refreshCart]
  );

  const contextValue = React.useMemo(
    () => ({
      cart,
      cartCount,
      isLoading,
      pricingConfig,
      refreshPricing,
      addToCart,
      updateQuantity,
      removeFromCart,
      refreshCart,
      triggerOrderConfirmed,
    }),
    [
      cart,
      cartCount,
      isLoading,
      pricingConfig,
      refreshPricing,
      refreshCart,
      addToCart,
      updateQuantity,
      removeFromCart,
      triggerOrderConfirmed,
    ]
  );

  return (
    <CartContext.Provider value={contextValue}>
      {children}
      {activeNotification && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-50 flex items-center gap-3.5 bg-[#0A0A0A] border rounded-2xl shadow-2xl transition-all duration-500 ease-out pointer-events-none ${
            activeNotification.type === 'order'
              ? 'border-[#C1121F]/60 shadow-[0_0_40px_rgba(193,18,31,0.3)] px-7 py-4.5'
              : 'border-[#C1121F]/40 shadow-[0_0_30px_rgba(193,18,31,0.25)] px-6 py-4'
          } ${
            activeNotification.stage === 'below'
              ? 'bottom-0 opacity-0 translate-y-12 scale-90'
              : activeNotification.stage === 'middle'
              ? 'bottom-[45%] opacity-100 translate-y-0 scale-100'
              : 'bottom-[45%] opacity-0 -translate-y-8 scale-95'
          }`}
          style={{ transitionProperty: 'opacity, transform, bottom' }}
        >
          {activeNotification.type === 'order' ? (
            <>
              <div className="bg-emerald-500/15 border border-emerald-500/40 p-2.5 rounded-xl text-emerald-400 flex-shrink-0 animate-pulse">
                <svg className="w-5 h-5" viewBox="0 0 20 20" fill="currentColor">
                  <path
                    fillRule="evenodd"
                    d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                    clipRule="evenodd"
                  />
                </svg>
              </div>
              <div>
                <h4 className="text-sm font-black uppercase tracking-wider text-white">Order Confirmed!</h4>
                <p className="text-[10px] text-neutral-300 font-bold uppercase tracking-widest mt-0.5 line-clamp-1">
                  {activeNotification.subtitle || `Payment successful. ${activeNotification.title} has been placed.`}
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="bg-[#C1121F]/15 border border-[#C1121F]/30 p-2 rounded-xl text-[#FF4D4D] flex-shrink-0">
                <svg className="w-4 h-4" viewBox="0 0 20 20" fill="currentColor">
                  <path
                    fillRule="evenodd"
                    d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                    clipRule="evenodd"
                  />
                </svg>
              </div>
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-white">Added to Cart</h4>
                <p className="text-[10px] text-neutral-450 font-bold uppercase tracking-widest mt-0.5 line-clamp-1 max-w-[200px] sm:max-w-xs">
                  {activeNotification.title} added successfully
                </p>
              </div>
            </>
          )}
        </div>
      )}
      {activeNotification && activeNotification.type === 'order' && <OrderCelebration />}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
}
