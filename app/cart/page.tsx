'use client';

import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import Link from 'next/link';
import Image from '@/components/SafeImage';
import { useCart } from '@/context/CartContext';
import { Trash2, Plus, Minus, ArrowLeft, ShoppingBag, AlertCircle, Tag, Check, Sparkles, MapPin } from 'lucide-react';
import { useState, useEffect } from 'react';
import ScrollReveal from '@/components/ScrollReveal';
import { MINIMUM_ORDER_VALUE } from '@/lib/pricing';
import { DEFAULT_STORE_MARKETING_STATE, StoreMarketingState } from '@/lib/marketing';

export default function CartPage() {
  const { cart, updateQuantity, removeFromCart, isLoading, refreshCart } = useCart();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [updatingItemId, setUpdatingItemId] = useState<string | null>(null);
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
        // Fallback to DEFAULT_STORE_MARKETING_STATE
      });
    return () => {
      active = false;
    };
  }, []);

  // Coupon Form States
  const [couponCodeInput, setCouponCodeInput] = useState('');
  const [couponFormError, setCouponFormError] = useState<string | null>(null);
  const [isProcessingCoupon, setIsProcessingCoupon] = useState(false);

  const isMinimumOrderMet = (cart?.total || 0) >= MINIMUM_ORDER_VALUE;
  const shortfallAmount = Math.max(0, MINIMUM_ORDER_VALUE - (cart?.total || 0));
  const formattedShortfall = shortfallAmount % 1 === 0 ? shortfallAmount.toFixed(0) : shortfallAmount.toFixed(2);

  const retailMrpSubtotal = cart.retailMrpSubtotal ?? cart.subtotal;
  const originalSubtotal = cart.originalSubtotal ?? cart.subtotal;
  const festivalDiscount = cart.festivalDiscount ?? 0;
  const mrpSavings = cart.mrpSavings ?? Math.max(0, retailMrpSubtotal - cart.total);
  const isFestivalPricingActive = Boolean(cart.isFestivalPricingActive);
  const festivalLabel = cart.festivalLabel || 'Festival Offer';

  const handleUpdateQuantity = async (itemId: string, currentQty: number, change: number) => {
    const newQty = currentQty + change;
    if (newQty <= 0) return;

    try {
      setUpdatingItemId(itemId);
      setErrorMsg(null);
      const res = await updateQuantity(itemId, newQty);
      if (!res.success) {
        setErrorMsg(res.error || 'Failed to update item count.');
      }
    } catch (error) {
      console.error(error);
      setErrorMsg('Failed to synchronize quantity with server.');
    } finally {
      setUpdatingItemId(null);
    }
  };

  const handleRemoveItem = async (itemId: string) => {
    try {
      setUpdatingItemId(itemId);
      setErrorMsg(null);
      const res = await removeFromCart(itemId);
      if (!res.success) {
        setErrorMsg(res.error || 'Failed to delete item from cart.');
      }
    } catch (error) {
      console.error(error);
      setErrorMsg('Failed to remove item.');
    } finally {
      setUpdatingItemId(null);
    }
  };

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponCodeInput.trim()) return;

    try {
      setIsProcessingCoupon(true);
      setCouponFormError(null);

      const res = await fetch('/api/cart/coupon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: couponCodeInput.trim() }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        await refreshCart();
        setCouponCodeInput('');
      } else {
        setCouponFormError(data.error || 'Failed to apply coupon.');
      }
    } catch (err) {
      console.error(err);
      setCouponFormError('Failed to apply coupon due to server error.');
    } finally {
      setIsProcessingCoupon(false);
    }
  };

  const handleRemoveCoupon = async () => {
    try {
      setIsProcessingCoupon(true);
      setCouponFormError(null);

      const res = await fetch('/api/cart/coupon', {
        method: 'DELETE',
      });

      const data = await res.json();
      if (res.ok && data.success) {
        await refreshCart();
      } else {
        setCouponFormError(data.error || 'Failed to remove coupon.');
      }
    } catch (err) {
      console.error(err);
      setCouponFormError('Failed to clear coupon.');
    } finally {
      setIsProcessingCoupon(false);
    }
  };

  return (
    <div className="min-h-screen bg-transparent text-[#F5F5F5] flex flex-col font-sans selection:bg-[#C1121F] selection:text-white">
      {/* Navbar */}
      <Navbar />

      <main className="flex-1 max-w-5xl w-full mx-auto px-3.5 pt-5 pb-24 md:px-6 md:py-12 space-y-5 md:space-y-8">
        {/* Header */}
        <div className="border-b border-neutral-900 pb-4 md:pb-6 flex items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl md:text-3xl font-black uppercase tracking-tight text-white leading-none">
              Your <span className="text-[#C1121F] fiery-text-glow font-black">Cart</span>
            </h1>
            <p className="text-neutral-400 mt-1.5 md:mt-2 text-[11px] md:text-xs font-semibold tracking-wide">
              {marketingConfig.sectionTaglines.cartCheckoutNote}
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 md:gap-2 text-[10.5px] md:text-xs font-black uppercase tracking-wider md:tracking-widest text-neutral-400 hover:text-white transition-colors group shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 md:w-4 md:h-4 group-hover:-translate-x-1 transition-transform duration-300" />
            <span className="hidden sm:inline">Continue shopping</span>
            <span className="sm:hidden">Shop</span>
          </Link>
        </div>

        {/* Global Error Banner */}
        {errorMsg && (
          <div className="p-4 bg-red-950/20 border border-red-900 text-red-300 text-xs font-bold uppercase tracking-wider rounded-2xl flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
            {errorMsg}
          </div>
        )}

        {isLoading ? (
          /* Loading State */
          <div className="text-center py-24 space-y-4">
            <div className="w-8 h-8 border-2 border-t-transparent border-[#C1121F] rounded-full animate-spin mx-auto"></div>
            <p className="text-xs text-neutral-500 uppercase tracking-widest font-black">Synchronizing cart state...</p>
          </div>
        ) : cart.items.length > 0 ? (
          /* Cart Items List Grid */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Side: Items Table */}
            <div className="lg:col-span-8 space-y-6">
              <ScrollReveal fiery={false}>
                <div className="space-y-4">
                  {isFestivalPricingActive && festivalDiscount > 0 && (
                    <div className="bg-emerald-950/20 border border-emerald-800/50 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-emerald-300 text-xs font-black uppercase tracking-widest">
                        <Sparkles className="w-4 h-4 text-emerald-400" />
                        <span>{festivalLabel} Active — Saving ₹{festivalDiscount.toFixed(0)} off base prices</span>
                      </div>
                      <span className="text-[10px] font-mono font-bold text-emerald-400">
                        Free Delivery Unlocked
                      </span>
                    </div>
                  )}

                  {/* Items List */}
                  <div className="space-y-4">
                    {cart.items.map((item) => {
                      const origUnit = item.originalUnitPrice ?? item.unitPrice;
                      const mrpUnit = item.retailMrpUnitPrice ?? Math.max(origUnit, item.unitPrice);
                      const isFestivalDiscounted = isFestivalPricingActive && item.unitPrice < origUnit;

                      return (
                        <div
                          key={item.id}
                          className={`flex flex-col sm:flex-row items-start sm:items-center justify-between bg-[#0F0F0F] p-3.5 md:p-5.5 rounded-2xl md:rounded-3xl border border-neutral-900 gap-3 md:gap-4 transition-all duration-300 shadow-sm hover:border-[#C1121F]/40 ${
                            updatingItemId === item.id ? 'opacity-40 pointer-events-none' : ''
                          }`}
                        >
                          {/* Left: Poster Details */}
                          <div className="flex items-center gap-3 md:gap-4.5 min-w-0 w-full sm:w-auto">
                            <div className="relative w-14 h-[70px] md:w-16 md:h-20 rounded-xl overflow-hidden bg-neutral-950 border border-neutral-900 flex-shrink-0 shadow-md">
                              <Image
                                src={item.productImage}
                                alt={item.productName}
                                fill
                                className="object-cover"
                                sizes="64px"
                              />
                            </div>
                            <div className="space-y-1">
                              {item.customMerchandiseId && item.merchandiseDetails ? (
                                <>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-extrabold text-sm sm:text-base text-white leading-tight uppercase tracking-wide">
                                      {item.productName}
                                    </span>
                                    <span className="text-[8.5px] font-black uppercase tracking-widest px-2 py-0.5 rounded bg-violet-950/60 border border-violet-500/40 text-violet-300">
                                      {item.merchandiseDetails.productTypeLabel}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-neutral-400 uppercase tracking-widest font-semibold space-y-0.5">
                                    <p>
                                      Size: <span className="text-white font-bold">{item.sizeName}</span> • Color:{' '}
                                      <span className="text-white font-bold">{item.merchandiseDetails.color}</span>
                                    </p>
                                    <p className="text-violet-300 font-bold">
                                      Front: {item.merchandiseDetails.frontDesignUrl ? 'Custom Design' : 'Plain Black'} • Back:{' '}
                                      {item.merchandiseDetails.backDesignUrl ? 'Custom Design' : 'Plain Black'}
                                    </p>
                                    <p className="text-neutral-500 font-bold">SKU: {item.SKU}</p>
                                  </div>
                                  <div className="flex items-center gap-2 pt-1.5 flex-wrap">
                                    {item.merchandiseDetails.frontPreviewUrl && (
                                      <a
                                        href={item.merchandiseDetails.frontPreviewUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-[9px] font-black uppercase tracking-wider text-violet-300 hover:text-white border border-violet-500/35 bg-violet-950/30 px-2 py-0.5 rounded-lg"
                                      >
                                        Front Preview
                                      </a>
                                    )}
                                    {item.merchandiseDetails.backPreviewUrl && (
                                      <a
                                        href={item.merchandiseDetails.backPreviewUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-[9px] font-black uppercase tracking-wider text-violet-300 hover:text-white border border-violet-500/35 bg-violet-950/30 px-2 py-0.5 rounded-lg"
                                      >
                                        Back Preview
                                      </a>
                                    )}
                                  </div>
                                </>
                              ) : item.productSlug === 'custom-poster' ? (
                                <>
                                  <span className="font-extrabold text-sm sm:text-base text-white leading-tight uppercase block tracking-wide">
                                    CUSTOM POSTER
                                  </span>
                                  <div className="text-[10px] text-neutral-400 uppercase tracking-widest font-semibold space-y-0.5">
                                    <p>
                                      Size: <span className="text-white font-bold">{item.sizeName}</span>
                                    </p>
                                    <p className="text-neutral-500 font-bold">SKU: {item.SKU}</p>
                                  </div>
                                  <Link
                                    href={`/custom-poster?edit=${item.id}`}
                                    className="inline-block mt-2 text-[9px] font-black text-[#FF4D4D] hover:text-white uppercase tracking-widest border border-[#C1121F]/40 hover:border-[#C1121F] px-3 py-1 rounded-xl bg-[#C1121F]/10 hover:bg-[#C1121F] transition-all text-center active:scale-95"
                                  >
                                    Edit Customization
                                  </Link>
                                </>
                              ) : (
                                <>
                                  <Link
                                    href={`/product/${item.productSlug}`}
                                    className="font-extrabold text-sm sm:text-base text-white hover:text-[#FF4D4D] transition-colors duration-300 leading-tight uppercase block line-clamp-1 tracking-wide"
                                  >
                                    {item.productName}
                                  </Link>
                                  <div className="text-[10px] text-neutral-400 uppercase tracking-widest font-semibold space-y-0.5">
                                    <p>
                                      Size: <span className="text-white font-bold">{item.sizeName}</span>
                                    </p>
                                    <p className="text-neutral-500 font-bold">SKU: {item.SKU}</p>
                                  </div>
                                </>
                              )}

                              {/* Price Reference */}
                              <div className="pt-1 flex items-center gap-2 flex-wrap">
                                {isFestivalDiscounted ? (
                                  <span className="text-[9px] font-mono font-bold text-emerald-400 bg-emerald-950/40 border border-emerald-500/30 px-2 py-0.5 rounded">
                                    MRP <span className="line-through">₹{mrpUnit}</span> • Base{' '}
                                    <span className="line-through">₹{origUnit}</span> → ₹{item.unitPrice}/unit
                                  </span>
                                ) : (
                                  <span className="text-[9px] font-mono font-bold text-neutral-400 bg-neutral-900/60 border border-neutral-800 px-2 py-0.5 rounded">
                                    {mrpUnit > item.unitPrice ? (
                                      <>
                                        MRP <span className="line-through">₹{mrpUnit}</span> → ₹{item.unitPrice}/unit
                                      </>
                                    ) : (
                                      <>₹{item.unitPrice}/unit</>
                                    )}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Right: Quantity controls & pricing */}
                          <div className="w-full sm:w-auto flex items-center justify-between sm:justify-end gap-3 sm:gap-8 border-t sm:border-t-0 border-neutral-900/60 pt-3 sm:pt-0">
                            {/* Quantity Selector */}
                            <div className="flex items-center bg-neutral-950 border border-neutral-900 rounded-2xl overflow-hidden shadow-inner">
                              <button
                                type="button"
                                onClick={() => handleUpdateQuantity(item.id, item.quantity, -1)}
                                disabled={item.quantity <= 1}
                                className="px-3.5 py-2 text-neutral-400 hover:text-white disabled:text-neutral-700 transition-colors disabled:cursor-not-allowed cursor-pointer font-bold"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="px-3 py-1.5 text-xs font-mono font-black text-white bg-neutral-950 w-11 text-center border-x border-neutral-900">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleUpdateQuantity(item.id, item.quantity, 1)}
                                className="px-3 py-2 text-neutral-400 hover:text-white transition-colors cursor-pointer font-bold"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {/* Price Snapshot */}
                            <div className="text-right flex flex-col justify-center min-w-[95px]">
                              {mrpUnit > item.unitPrice && (
                                <span className="text-[11px] font-mono text-neutral-500 line-through">
                                  ₹{(mrpUnit * item.quantity).toFixed(2)}
                                </span>
                              )}
                              <span className="font-mono font-extrabold text-white text-base">
                                ₹{item.lineTotal.toFixed(2)}
                              </span>
                              <span className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider mt-0.5">
                                ₹{item.unitPrice.toFixed(0)} ea
                              </span>
                            </div>

                            {/* Remove Action */}
                            <button
                              onClick={() => handleRemoveItem(item.id)}
                              className="p-3 bg-neutral-950 border border-neutral-900 rounded-2xl text-neutral-500 hover:text-red-400 hover:border-red-950/60 transition-all active:scale-90 cursor-pointer"
                              aria-label="Remove item"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </ScrollReveal>
            </div>

            {/* Right Side: Order Summary Panel */}
            <div className="lg:col-span-4 space-y-6">
              <ScrollReveal fiery={false}>
                <div className="space-y-6">
                  {/* Order Calculations Summary */}
                  <div className="bg-[#0F0F0F] p-4 sm:p-6 md:p-8 border border-neutral-900 rounded-2xl md:rounded-3xl space-y-4 md:space-y-5 shadow-md relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-24 h-24 rounded-full bg-[#C1121F]/5 blur-2xl pointer-events-none"></div>
                    <div className="flex items-center justify-between border-b border-neutral-900 pb-3">
                      <h3 className="text-[10px] text-neutral-400 font-black uppercase tracking-widest">
                        Order Summary
                      </h3>
                      {isFestivalPricingActive && (
                        <span className="text-[9px] font-mono font-black uppercase px-2 py-0.5 rounded-md border bg-emerald-950/50 border-emerald-500/40 text-emerald-300">
                          {festivalLabel}
                        </span>
                      )}
                    </div>

                    <div className="space-y-3.5 text-xs font-extrabold uppercase tracking-widest">
                      {retailMrpSubtotal > cart.subtotal && (
                        <div className="flex justify-between">
                          <span className="text-neutral-500">Retail MRP Total</span>
                          <span className="font-mono text-neutral-500 line-through">
                            ₹{retailMrpSubtotal.toFixed(2)}
                          </span>
                        </div>
                      )}

                      {isFestivalPricingActive && festivalDiscount > 0 && (
                        <>
                          <div className="flex justify-between">
                            <span className="text-neutral-400">Base Price Subtotal</span>
                            <span className="font-mono text-neutral-400 line-through">
                              ₹{originalSubtotal.toFixed(2)}
                            </span>
                          </div>
                          <div className="flex justify-between text-emerald-400">
                            <span>Festival Discount</span>
                            <span className="font-mono font-black">-₹{festivalDiscount.toFixed(2)}</span>
                          </div>
                        </>
                      )}

                      <div className="flex justify-between border-t border-neutral-900/80 pt-3">
                        <span className="text-neutral-300">Subtotal</span>
                        <span className="font-mono text-white">₹{cart.subtotal.toFixed(2)}</span>
                      </div>

                      {/* Applied Coupon Discount */}
                      {cart.couponDiscount && cart.couponDiscount > 0 ? (
                        <div className="flex justify-between text-emerald-400">
                          <span>Coupon ({cart.appliedCoupon?.code})</span>
                          <span className="font-mono font-black">-₹{cart.couponDiscount.toFixed(2)}</span>
                        </div>
                      ) : null}

                      <div className="flex justify-between items-center">
                        <span className="text-neutral-400">Delivery Charges</span>
                        <span
                          className={`font-black uppercase tracking-widest text-[9px] px-2.5 py-1 rounded-lg ${
                            cart.shippingFee === 0 || cart.shippingFee === undefined
                              ? 'text-emerald-400 bg-emerald-950/40 border border-emerald-900/60'
                              : 'text-neutral-300 bg-neutral-950 border border-neutral-900'
                          }`}
                        >
                          {cart.shippingFee === 0 || cart.shippingFee === undefined
                            ? '₹0 (FREE)'
                            : `₹${cart.shippingFee}`}
                        </span>
                      </div>

                      <div className="flex justify-between border-t border-neutral-900 pt-4 text-sm sm:text-base font-black text-white">
                        <span>Total Payable</span>
                        <span className="text-[#FF4D4D] font-mono">₹{cart.total.toFixed(2)}</span>
                      </div>

                      {mrpSavings > 0 && (
                        <div className="p-2.5 rounded-xl bg-emerald-950/30 border border-emerald-800/40 flex items-center justify-between text-[10px] text-emerald-300 font-mono">
                          <span>TOTAL SAVINGS OFF MRP</span>
                          <span className="font-black">₹{mrpSavings.toFixed(2)}</span>
                        </div>
                      )}
                    </div>

                    {/* Minimum Order Value Status Banner (₹30) */}
                    {!isMinimumOrderMet ? (
                      <div className="p-3.5 bg-red-950/25 border border-red-900/50 rounded-xl space-y-1">
                        <p className="text-[10px] font-bold text-[#FF4D4D] flex items-center gap-1.5 uppercase tracking-wider">
                          <AlertCircle className="w-3.5 h-3.5 text-[#C1121F] shrink-0" />
                          Minimum Order Value: ₹{MINIMUM_ORDER_VALUE}
                        </p>
                        <p className="text-[10px] text-neutral-300 font-semibold leading-normal">
                          Minimum order value is ₹{MINIMUM_ORDER_VALUE}. Add{' '}
                          <span className="text-white font-black">₹{formattedShortfall}</span> more to place your order.
                        </p>
                      </div>
                    ) : (
                      <div className="p-3 bg-emerald-950/25 border border-emerald-800/40 rounded-xl flex items-center gap-2 text-[10px] font-bold text-emerald-300 uppercase tracking-wider">
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>Minimum Order Value (₹{MINIMUM_ORDER_VALUE}) Satisfied</span>
                      </div>
                    )}

                    {/* Campus Delivery Notice (Minimal & Non-Distracting) */}
                    {marketingConfig.delivery.campusOnlyEnabled && (
                      <div className="p-3 bg-amber-950/20 border border-amber-500/30 rounded-xl flex items-start gap-2 text-[10px] text-amber-200 leading-snug">
                        <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                        <span className="font-bold uppercase tracking-wider">
                          {marketingConfig.delivery.announcementHeadline}
                        </span>
                      </div>
                    )}

                    {/* Action Buttons */}
                    <div className="space-y-3 pt-4 border-t border-neutral-900">
                      {isMinimumOrderMet ? (
                        <Link
                          href="/checkout"
                          className="w-full inline-flex items-center justify-center gap-2.5 bg-gradient-to-r from-[#C1121F] to-[#FF4D4D] text-white py-4 rounded-2xl font-black uppercase text-[10px] tracking-widest transition-all shadow-lg text-center active:scale-98 cursor-pointer fiery-button-glow"
                        >
                          <ShoppingBag className="w-4 h-4 text-white" />
                          Proceed to Checkout
                        </Link>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="w-full inline-flex items-center justify-center gap-2 bg-neutral-900 border border-neutral-800 text-neutral-500 py-4 rounded-2xl font-black uppercase text-[10px] tracking-widest cursor-not-allowed select-none"
                        >
                          <ShoppingBag className="w-4 h-4 text-neutral-600" />
                          ADD ₹{formattedShortfall} MORE TO CHECKOUT
                        </button>
                      )}
                      <Link
                        href="/"
                        className="w-full inline-flex items-center justify-center border border-neutral-900 bg-neutral-950/40 hover:bg-neutral-900 text-neutral-400 hover:text-white py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all text-center active:scale-98"
                      >
                        Continue shopping
                      </Link>
                    </div>
                  </div>

                  {/* Coupon Engine Application Card */}
                  <div className="bg-[#0F0F0F] p-6 border border-neutral-900 rounded-3xl space-y-4 shadow-md">
                    <h3 className="text-[10px] text-neutral-300 font-black uppercase tracking-widest border-b border-neutral-900 pb-3.5 flex items-center gap-2">
                      <Tag className="w-4 h-4 text-[#C1121F]" />
                      Have a Coupon?
                    </h3>

                    {cart.appliedCoupon ? (
                      <div className="bg-emerald-950/15 border border-emerald-900/60 p-4.5 rounded-2xl flex items-center justify-between text-xs font-bold uppercase tracking-wider">
                        <div className="space-y-1">
                          <p className="font-black text-emerald-400 flex items-center gap-1.5">
                            <Check className="w-4 h-4" />
                            {cart.appliedCoupon.code} APPLIED
                          </p>
                          <p className="text-[9px] text-neutral-500 leading-normal font-semibold">
                            {cart.appliedCoupon.discountType === 'PERCENTAGE'
                              ? `${cart.appliedCoupon.discountValue}% Off coupon discount applied.`
                              : `Flat ₹${cart.appliedCoupon.discountValue} discount applied.`}
                          </p>
                        </div>
                        <button
                          onClick={handleRemoveCoupon}
                          disabled={isProcessingCoupon}
                          className="text-neutral-400 hover:text-red-400 font-black uppercase text-[9px] tracking-widest cursor-pointer ml-3 active:scale-95 transition-transform"
                        >
                          Remove
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={handleApplyCoupon} className="space-y-3">
                        <div className="flex gap-2">
                          <input
                            type="text"
                            placeholder="COUPON CODE"
                            value={couponCodeInput}
                            onChange={(e) => setCouponCodeInput(e.target.value)}
                            className="flex-1 bg-neutral-950 border border-neutral-900 rounded-xl px-3.5 py-2.5 text-xs font-bold uppercase font-mono text-white focus:outline-none focus:border-[#C1121F] placeholder-neutral-700"
                          />
                          <button
                            type="submit"
                            disabled={isProcessingCoupon || !couponCodeInput.trim()}
                            className="bg-[#C1121F] hover:bg-[#A00F19] disabled:bg-neutral-950 border border-transparent disabled:border-neutral-900 text-white disabled:text-neutral-600 font-black px-4 py-2.5 rounded-xl text-[10px] uppercase tracking-widest cursor-pointer transition-colors"
                          >
                            Apply
                          </button>
                        </div>

                        {couponFormError && (
                          <p className="text-[10px] text-[#FF4D4D] flex items-center gap-1.5 font-bold uppercase tracking-wider leading-relaxed">
                            <AlertCircle className="w-3.5 h-3.5 text-[#C1121F] shrink-0" />
                            {couponFormError}
                          </p>
                        )}
                      </form>
                    )}
                  </div>
                </div>
              </ScrollReveal>
            </div>
          </div>
        ) : (
          /* Empty State */
          <div className="text-center py-24 bg-[#0F0F0F]/40 border border-neutral-900 rounded-3xl max-w-lg mx-auto space-y-6 shadow-sm">
            <ShoppingBag className="w-14 h-14 text-[#C1121F] mx-auto animate-pulse-fire" />
            <div className="space-y-2">
              <h3 className="text-lg font-black text-white uppercase tracking-wider leading-none">
                Your Cart is Empty
              </h3>
              <p className="text-xs text-neutral-400 font-bold uppercase tracking-wider">
                Explore our premium poster collection and custom studio.
              </p>
            </div>
            <Link
              href="/"
              className="inline-flex items-center gap-2 bg-gradient-to-r from-[#C1121F] to-[#FF4D4D] text-white px-7 py-3.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all shadow-lg active:scale-95 fiery-button-glow cursor-pointer"
            >
              Browse Collection
            </Link>
          </div>
        )}
      </main>

      {/* Mobile-Only Sticky Checkout Bar (sits cleanly above MobileBottomNav) */}
      {!isLoading && cart.items.length > 0 && (
        <div className="md:hidden fixed bottom-[58px] inset-x-0 z-40 bg-[#0d0507]/95 backdrop-blur-xl border-t border-[#C1121F]/30 px-3.5 py-2.5 shadow-[0_-6px_24px_rgba(0,0,0,0.8)]">
          <div className="flex items-center justify-between gap-3 max-w-md mx-auto">
            <div className="min-w-0">
              <span className="text-[9.5px] font-bold uppercase tracking-wider text-neutral-400 block">
                Total Payable
              </span>
              <div className="flex items-baseline gap-1.5">
                <span className="text-base font-mono font-black text-white leading-none">
                  ₹{cart.total.toFixed(2)}
                </span>
                {mrpSavings > 0 && (
                  <span className="text-[9.5px] font-mono font-bold text-emerald-400 truncate">
                    Save ₹{mrpSavings.toFixed(0)}
                  </span>
                )}
              </div>
            </div>

            {isMinimumOrderMet ? (
              <Link
                href="/checkout"
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#C1121F] to-[#FF4D4D] text-white font-black uppercase text-[10.5px] tracking-wider inline-flex items-center gap-1.5 shadow-md shadow-red-950/40 active:scale-95 shrink-0"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                Checkout
              </Link>
            ) : (
              <span className="px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-800 text-[9.5px] font-black uppercase text-neutral-400 shrink-0">
                Add ₹{formattedShortfall} more
              </span>
            )}
          </div>
        </div>
      )}

      {/* Footer */}
      <Footer />
    </div>
  );
}
