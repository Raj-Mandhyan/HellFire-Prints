'use client';

import React, { useState, useRef, useMemo, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Shirt,
  Upload,
  RotateCcw,
  Trash2,
  ShoppingBag,
  Sparkles,
  Check,
  AlertCircle,
  Loader2,
  Move,
  ZoomIn,
  ZoomOut,
  Eye,
  EyeOff,
  RefreshCw,
  ShieldCheck,
  Truck,
  ArrowRight,
  Layers,
} from 'lucide-react';
import { useCart } from '@/context/CartContext';
import {
  DEFAULT_DESIGN_PLACEMENT,
  DesignPlacement,
  GARMENT_PRINT_ZONES,
  GARMENT_TYPE_LABELS,
  MerchandiseProductDTO,
  resolveMerchandiseSizePricing,
} from '@/lib/merchandise';
import { StorePricingState, MINIMUM_ORDER_VALUE } from '@/lib/pricing';
import { DEFAULT_STORE_MARKETING_STATE, StoreMarketingState } from '@/lib/marketing';

interface SideDesignState {
  url: string;
  publicId: string | null;
  fileName: string;
  placement: DesignPlacement;
}

interface MerchandiseStudioProps {
  initialProducts: MerchandiseProductDTO[];
  initialPricingConfig: StorePricingState;
  marketingConfig?: StoreMarketingState;
}

/**
 * Generates a high-resolution composite PNG preview of the black garment mockup
 * with the customer's uploaded artwork accurately positioned, scaled, and rotated
 * inside the calibrated print zone, then uploads it to Cloudinary.
 */
async function generateAndUploadCompositePreview(
  mockupUrl: string,
  design: SideDesignState,
  zone: { topPct: number; leftPct: number; widthPct: number; heightPct: number }
): Promise<string | null> {
  try {
    const loadImage = (src: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new window.Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = (err) => reject(err);
        img.src = src;
      });

    const [mockupImg, designImg] = await Promise.all([
      loadImage(mockupUrl),
      loadImage(design.url),
    ]);

    const canvasSize = 1000;
    const canvas = document.createElement('canvas');
    canvas.width = canvasSize;
    canvas.height = canvasSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // 1. Draw plain black garment mockup
    ctx.fillStyle = '#111116';
    ctx.fillRect(0, 0, canvasSize, canvasSize);
    ctx.drawImage(mockupImg, 0, 0, canvasSize, canvasSize);

    // 2. Compute print zone rect in canvas pixels
    const zoneLeft = (zone.leftPct / 100) * canvasSize;
    const zoneTop = (zone.topPct / 100) * canvasSize;
    const zoneWidth = (zone.widthPct / 100) * canvasSize;
    const zoneHeight = (zone.heightPct / 100) * canvasSize;

    // 3. Clip to print zone & render positioned/scaled/rotated artwork preserving transparency
    ctx.save();
    ctx.beginPath();
    ctx.rect(zoneLeft, zoneTop, zoneWidth, zoneHeight);
    ctx.clip();

    const targetWidth = (design.placement.scalePct / 100) * zoneWidth;
    const aspect = designImg.naturalHeight / Math.max(1, designImg.naturalWidth);
    const targetHeight = targetWidth * aspect;

    const centerX = zoneLeft + zoneWidth / 2 + (design.placement.xPct / 100) * zoneWidth;
    const centerY = zoneTop + zoneHeight / 2 + (design.placement.yPct / 100) * zoneHeight;

    ctx.translate(centerX, centerY);
    ctx.rotate((design.placement.rotation * Math.PI) / 180);
    ctx.drawImage(designImg, -targetWidth / 2, -targetHeight / 2, targetWidth, targetHeight);
    ctx.restore();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png', 0.92)
    );
    if (!blob) return null;

    const formData = new FormData();
    formData.append('file', new File([blob], 'garment-preview.png', { type: 'image/png' }));
    formData.append('folder', 'merchandise-previews');

    const res = await fetch('/api/upload', {
      method: 'POST',
      body: formData,
    });
    const data = await res.json();
    if (res.ok && data.success && data.url) {
      return data.url as string;
    }
    return null;
  } catch (err) {
    console.warn('Composite preview generation fallback:', err);
    return null;
  }
}

export default function MerchandiseStudio({
  initialProducts,
  initialPricingConfig,
  marketingConfig = DEFAULT_STORE_MARKETING_STATE,
}: MerchandiseStudioProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { addToCart, pricingConfig: ctxPricingConfig } = useCart();

  // Synchronize live Festival Pricing state from context or server props
  const activePricingConfig =
    ctxPricingConfig.updatedAt !== undefined
      ? ctxPricingConfig
      : initialPricingConfig;
  const isFestivalActive = activePricingConfig.isFestivalPricingActive;
  const festivalLabel = activePricingConfig.festivalLabel || 'Festival Offer';

  const requestedType = searchParams.get('type')?.toLowerCase();
  const initialProductId = useMemo(() => {
    if (requestedType === 'hoodie') {
      const hoodie = initialProducts.find((p) => p.type === 'HOODIE');
      if (hoodie) return hoodie.id;
    } else if (requestedType === 'tshirt' || requestedType === 't-shirt') {
      const tshirt = initialProducts.find((p) => p.type === 'HALF_SLEEVE_TSHIRT');
      if (tshirt) return tshirt.id;
    }
    return initialProducts[0]?.id || '';
  }, [initialProducts, requestedType]);

  const [selectedProductId, setSelectedProductId] = useState<string>(initialProductId);
  const selectedProduct = useMemo(
    () => initialProducts.find((p) => p.id === selectedProductId) || initialProducts[0],
    [initialProducts, selectedProductId]
  );

  // Active editing side: Front or Back
  const [activeSide, setActiveSide] = useState<'front' | 'back'>('front');
  const [showPrintGuide, setShowPrintGuide] = useState<boolean>(true);

  // Independent Front & Back design states (preserved cleanly across side switching)
  const [frontDesign, setFrontDesign] = useState<SideDesignState | null>(null);
  const [backDesign, setBackDesign] = useState<SideDesignState | null>(null);

  // Selected garment size & quantity
  const enabledSizes = useMemo(
    () => (selectedProduct?.sizes || []).filter((s) => s.enabled),
    [selectedProduct]
  );
  const [chosenSizeCode, setSelectedSizeCode] = useState<string>(
    enabledSizes.find((s) => s.sizeCode === 'M')?.sizeCode || enabledSizes[0]?.sizeCode || 'M'
  );
  const [quantity, setQuantity] = useState<number>(1);

  const selectedSizeRow = useMemo(
    () =>
      enabledSizes.find((s) => s.sizeCode === chosenSizeCode) ||
      enabledSizes.find((s) => s.sizeCode === 'M') ||
      enabledSizes[0],
    [enabledSizes, chosenSizeCode]
  );

  const activePriceDetails = useMemo(() => {
    if (!selectedSizeRow) return null;
    return resolveMerchandiseSizePricing(selectedSizeRow, isFestivalActive);
  }, [selectedSizeRow, isFestivalActive]);

  // Upload & cart states
  const [uploadingSide, setUploadingSide] = useState<'front' | 'back' | null>(null);
  const [isDragOverZone, setIsDragOverZone] = useState<boolean>(false);
  const [isSubmittingCart, setIsSubmittingCart] = useState<boolean>(false);
  const [isBuyingNow, setIsBuyingNow] = useState<boolean>(false);
  const [addedSuccess, setAddedSuccess] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null
  );

  const frontFileInputRef = useRef<HTMLInputElement>(null);
  const backFileInputRef = useRef<HTMLInputElement>(null);
  const printZoneRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startClientX: number;
    startClientY: number;
    origXPct: number;
    origYPct: number;
  }>({
    active: false,
    startClientX: 0,
    startClientY: 0,
    origXPct: 0,
    origYPct: 0,
  });

  const activeDesign = activeSide === 'front' ? frontDesign : backDesign;
  const setActiveDesign = activeSide === 'front' ? setFrontDesign : setBackDesign;

  const printZone = useMemo(() => {
    const garmentType = selectedProduct?.type || 'HALF_SLEEVE_TSHIRT';
    return GARMENT_PRINT_ZONES[garmentType][activeSide];
  }, [selectedProduct, activeSide]);

  const currentMockupUrl =
    activeSide === 'front'
      ? selectedProduct?.frontMockupUrl || '/mockups/black-tshirt-front.jpg'
      : selectedProduct?.backMockupUrl || '/mockups/black-tshirt-back.jpg';

  // Upload handler for a specific side (Front or Back) -> Cloudinary permanent storage
  const handleUploadFile = useCallback(async (file: File, side: 'front' | 'back') => {
    setFeedback(null);

    if (file.size > 15 * 1024 * 1024) {
      setFeedback({ type: 'error', text: 'File exceeds the 15MB maximum size limit.' });
      return;
    }

    const validMimes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!validMimes.includes(file.type)) {
      setFeedback({
        type: 'error',
        text: 'Invalid file format. Please upload PNG, JPG, JPEG, or WebP artwork.',
      });
      return;
    }

    try {
      setUploadingSide(side);
      const formData = new FormData();
      formData.append('file', file);
      formData.append('folder', 'merchandise-designs');

      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();

      if (!res.ok || !data.success || !data.url) {
        setFeedback({
          type: 'error',
          text: data.error || 'Failed to upload design file. Please try again.',
        });
        return;
      }

      const nextDesign: SideDesignState = {
        url: data.url,
        publicId: data.publicId || null,
        fileName: file.name,
        placement: { ...DEFAULT_DESIGN_PLACEMENT },
      };

      if (side === 'front') {
        setFrontDesign(nextDesign);
      } else {
        setBackDesign(nextDesign);
      }
      setActiveSide(side);
      setFeedback({
        type: 'success',
        text: `${side === 'front' ? 'Front' : 'Back'} design uploaded securely. Drag or resize it on the mockup.`,
      });
    } catch (err) {
      console.error('Merchandise design upload error:', err);
      setFeedback({
        type: 'error',
        text: 'Network error while uploading design. Please check your connection and retry.',
      });
    } finally {
      setUploadingSide(null);
      if (frontFileInputRef.current) frontFileInputRef.current.value = '';
      if (backFileInputRef.current) backFileInputRef.current.value = '';
    }
  }, []);

  // Pointer drag positioning inside print zone (supports mouse & touch)
  const handleDesignPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeDesign || !printZoneRef.current) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      active: true,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origXPct: activeDesign.placement.xPct,
      origYPct: activeDesign.placement.yPct,
    };
  };

  const handleDesignPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active || !printZoneRef.current) return;
    const rect = printZoneRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dxPct = ((e.clientX - dragStateRef.current.startClientX) / rect.width) * 100;
    const dyPct = ((e.clientY - dragStateRef.current.startClientY) / rect.height) * 100;

    const nextX = Math.max(-45, Math.min(45, Math.round((dragStateRef.current.origXPct + dxPct) * 10) / 10));
    const nextY = Math.max(-45, Math.min(45, Math.round((dragStateRef.current.origYPct + dyPct) * 10) / 10));

    setActiveDesign((prev) =>
      prev
        ? {
            ...prev,
            placement: {
              ...prev.placement,
              xPct: nextX,
              yPct: nextY,
            },
          }
        : null
    );
  };

  const handleDesignPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current.active) {
      dragStateRef.current.active = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if pointer already released
      }
    }
  };

  const updatePlacementField = (field: keyof DesignPlacement, value: number) => {
    setActiveDesign((prev) =>
      prev
        ? {
            ...prev,
            placement: {
              ...prev.placement,
              [field]: value,
            },
          }
        : null
    );
  };

  const handleResetPlacement = () => {
    setActiveDesign((prev) =>
      prev
        ? {
            ...prev,
            placement: { ...DEFAULT_DESIGN_PLACEMENT },
          }
        : null
    );
  };

  const handleRemoveSideDesign = (side: 'front' | 'back') => {
    if (side === 'front') {
      setFrontDesign(null);
    } else {
      setBackDesign(null);
    }
    setFeedback(null);
  };

  // Add to cart or Buy Now (generates composite previews & sends permanent Cloudinary URLs to backend)
  const submitMerchandiseToCart = async (redirectToCheckout: boolean) => {
    if (!selectedProduct || !selectedSizeRow) {
      setFeedback({ type: 'error', text: 'Please select a valid garment and size.' });
      return;
    }

    if (selectedSizeRow.stock < quantity) {
      setFeedback({
        type: 'error',
        text: `Only ${selectedSizeRow.stock} units available in stock for size ${selectedSizeRow.sizeCode}.`,
      });
      return;
    }

    if (uploadingSide) {
      setFeedback({ type: 'error', text: 'Please wait for your artwork upload to finish.' });
      return;
    }

    try {
      if (redirectToCheckout) {
        setIsBuyingNow(true);
      } else {
        setIsSubmittingCart(true);
      }
      setFeedback(null);

      const zones = GARMENT_PRINT_ZONES[selectedProduct.type];

      // Generate composite preview images concurrently for whichever sides have custom artwork
      const [frontPreviewUrl, backPreviewUrl] = await Promise.all([
        frontDesign
          ? generateAndUploadCompositePreview(
              selectedProduct.frontMockupUrl,
              frontDesign,
              zones.front
            )
          : Promise.resolve(null),
        backDesign
          ? generateAndUploadCompositePreview(
              selectedProduct.backMockupUrl,
              backDesign,
              zones.back
            )
          : Promise.resolve(null),
      ]);

      const res = await addToCart(
        null,
        null,
        quantity,
        undefined,
        undefined,
        `${selectedProduct.name} (${selectedSizeRow.sizeCode})`,
        {
          merchandiseId: selectedProduct.id,
          sizeCode: selectedSizeRow.sizeCode,
          frontDesignUrl: frontDesign?.url || null,
          frontDesignPublicId: frontDesign?.publicId || null,
          backDesignUrl: backDesign?.url || null,
          backDesignPublicId: backDesign?.publicId || null,
          frontPreviewUrl,
          backPreviewUrl,
          frontConfig: frontDesign?.placement || null,
          backConfig: backDesign?.placement || null,
        }
      );

      if (res.success) {
        if (redirectToCheckout) {
          router.push('/checkout');
          return;
        }
        setAddedSuccess(true);
        setFeedback({
          type: 'success',
          text: `${selectedProduct.name} (Size ${selectedSizeRow.sizeCode}) added to your cart!`,
        });
        setTimeout(() => setAddedSuccess(false), 3000);
      } else {
        setFeedback({
          type: 'error',
          text: res.error || 'Could not add customized garment to cart.',
        });
      }
    } catch (err) {
      console.error('Add custom merchandise failed:', err);
      setFeedback({
        type: 'error',
        text: 'An unexpected error occurred while saving your custom garment.',
      });
    } finally {
      setIsSubmittingCart(false);
      setIsBuyingNow(false);
    }
  };

  if (!selectedProduct) {
    return (
      <div className="max-w-3xl mx-auto my-20 p-10 bg-[#12121A] border border-violet-500/20 rounded-3xl text-center space-y-4">
        <Shirt className="w-12 h-12 text-violet-400 mx-auto" />
        <h2 className="text-xl font-black uppercase tracking-wider text-white">
          Merchandise Studio Unavailable
        </h2>
        <p className="text-xs text-neutral-400">
          No active T-Shirts or Hoodies are currently enabled. Check back soon!
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-black uppercase tracking-widest transition-colors"
        >
          Back to Storefront
        </Link>
      </div>
    );
  }

  const lineTotal = (activePriceDetails?.effectivePrice || 0) * quantity;

  return (
    <div className="relative min-h-screen text-neutral-100">
      {/* Studio Ambient Dark Graphite + Electric Violet Backdrop */}
      <div
        className="fixed inset-0 pointer-events-none z-[-10] overflow-hidden"
        aria-hidden="true"
      >
        <div className="absolute inset-0 bg-gradient-to-b from-[#0A0A0F] via-[#0E0D16] to-[#09090D]" />
        <div className="absolute top-[-10%] left-[12%] w-[520px] h-[520px] rounded-full bg-violet-700/12 blur-[150px]" />
        <div className="absolute bottom-[5%] right-[10%] w-[560px] h-[560px] rounded-full bg-purple-600/10 blur-[165px]" />
        <div
          className="absolute inset-0 opacity-[0.03]"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(167,139,250,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(167,139,250,0.6) 1px, transparent 1px)',
            backgroundSize: '42px 42px',
          }}
        />
      </div>

      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 pt-4 pb-24 md:py-12 space-y-4 md:space-y-8">
        {/* Studio Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3.5 md:gap-6 border-b border-violet-500/15 pb-4 md:pb-6">
          <div className="space-y-1.5 md:space-y-2.5">
            <div className="inline-flex items-center gap-1.5 md:gap-2 px-3 md:px-3.5 py-1 md:py-1.5 rounded-full bg-violet-950/50 border border-violet-500/30 text-[9.5px] md:text-[10px] font-black uppercase tracking-widest text-violet-300">
              <Shirt className="w-3 h-3 md:w-3.5 md:h-3.5 text-violet-400" />
              Hellfire Apparel Studio • Matte Black
            </div>
            <h1 className="text-2xl sm:text-4xl md:text-5xl font-black uppercase tracking-tight text-white leading-none">
              T-SHIRTS &amp;{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-violet-400 via-purple-400 to-fuchsia-400">
                HOODIES
              </span>
            </h1>
            <p className="text-xs md:text-sm font-bold text-violet-200 tracking-wide">
              {marketingConfig.sectionTaglines.merchandiseHeadline}
            </p>
            <p className="text-[11.5px] md:text-xs text-neutral-400 max-w-2xl font-medium leading-snug md:leading-relaxed">
              {marketingConfig.sectionTaglines.merchandiseSubtext}{' '}
              Customize plain matte black Half Sleeve T-Shirts &amp; Pullover Hoodies with independent Front and Back artwork.
            </p>
          </div>

          {/* Garment Selector Pills */}
          <div className="grid grid-cols-2 w-full md:w-auto md:flex items-center gap-1.5 md:gap-2.5 bg-[#12121A] p-1 md:p-1.5 rounded-xl md:rounded-2xl border border-violet-500/20 self-start lg:self-auto">
            {initialProducts.map((prod) => {
              const isSelected = prod.id === selectedProduct.id;
              return (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => {
                    setSelectedProductId(prod.id);
                    setFeedback(null);
                  }}
                  className={`px-3 md:px-5 py-2 md:py-2.5 rounded-lg md:rounded-xl text-[10.5px] md:text-[11px] font-black uppercase tracking-wider md:tracking-widest transition-all cursor-pointer flex items-center justify-center gap-1.5 md:gap-2 ${
                    isSelected
                      ? 'bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-lg shadow-violet-950/50'
                      : 'text-neutral-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Shirt className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{GARMENT_TYPE_LABELS[prod.type]}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Feedback Alert */}
        {feedback && (
          <div
            role="alert"
            className={`p-4 rounded-2xl border flex items-center gap-3 text-xs font-bold ${
              feedback.type === 'success'
                ? 'bg-emerald-950/30 border-emerald-700/50 text-emerald-200'
                : 'bg-red-950/35 border-red-800/60 text-red-200'
            }`}
          >
            {feedback.type === 'success' ? (
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Main Studio Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 md:gap-8 items-start">
          {/* LEFT COLUMN (7 cols): Interactive Black Garment Preview Canvas */}
          <div className="lg:col-span-7 space-y-3 md:space-y-5">
            {/* Front / Back Switcher + Print Guide Toggle */}
            <div className="flex items-center justify-between gap-2 md:gap-3 bg-[#12121A]/90 backdrop-blur-md border border-violet-500/20 rounded-xl md:rounded-2xl p-1.5 md:p-2.5">
              <div className="flex flex-1 md:flex-initial items-center gap-1.5 md:gap-2">
                <button
                  type="button"
                  onClick={() => setActiveSide('front')}
                  className={`flex-1 md:flex-initial justify-center px-3 md:px-4 py-2 rounded-lg md:rounded-xl text-[11px] md:text-xs font-black uppercase tracking-wider md:tracking-widest transition-all cursor-pointer flex items-center gap-1.5 md:gap-2 ${
                    activeSide === 'front'
                      ? 'bg-violet-600 text-white shadow-md shadow-violet-950/50'
                      : 'text-neutral-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <span>Front</span>
                  <span className="hidden md:inline">Side</span>
                  <span
                    className={`w-2 h-2 rounded-full ${
                      frontDesign ? 'bg-emerald-400' : 'bg-neutral-500'
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSide('back')}
                  className={`flex-1 md:flex-initial justify-center px-3 md:px-4 py-2 rounded-lg md:rounded-xl text-[11px] md:text-xs font-black uppercase tracking-wider md:tracking-widest transition-all cursor-pointer flex items-center gap-1.5 md:gap-2 ${
                    activeSide === 'back'
                      ? 'bg-violet-600 text-white shadow-md shadow-violet-950/50'
                      : 'text-neutral-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <span>Back</span>
                  <span className="hidden md:inline">Side</span>
                  <span
                    className={`w-2 h-2 rounded-full ${
                      backDesign ? 'bg-emerald-400' : 'bg-neutral-500'
                    }`}
                  />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowPrintGuide((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-2.5 md:px-3 py-2 rounded-lg md:rounded-xl text-[9.5px] md:text-[10px] font-bold uppercase tracking-wider text-neutral-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-colors cursor-pointer shrink-0"
              >
                {showPrintGuide ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5 text-violet-400" />
                    <span className="hidden sm:inline">Hide Print Guide</span>
                    <span className="sm:hidden">Guide</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5 text-violet-400" />
                    <span className="hidden sm:inline">Show Print Guide</span>
                    <span className="sm:hidden">Guide</span>
                  </>
                )}
              </button>
            </div>

            {/* Interactive Mockup Canvas Stage */}
            <div className="relative bg-[#111116] border border-violet-500/25 rounded-2xl md:rounded-3xl overflow-hidden shadow-[0_25px_70px_rgba(0,0,0,0.65)]">
              <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-violet-500/80 to-transparent z-20" />

              {/* Side Status Floating Pill */}
              <div className="absolute top-2.5 left-2.5 md:top-4 md:left-4 z-20 flex flex-wrap items-center gap-1.5 md:gap-2">
                <span className="px-2.5 md:px-3 py-0.5 md:py-1 rounded-full bg-black/75 backdrop-blur-md border border-violet-500/30 text-[9px] md:text-[10px] font-black uppercase tracking-widest text-violet-200">
                  {activeSide === 'front' ? 'Front View' : 'Back View'} • Matte Black
                </span>
                {activeDesign && (
                  <span className="px-2 md:px-2.5 py-0.5 md:py-1 rounded-full bg-emerald-950/80 border border-emerald-500/40 text-[9px] md:text-[9.5px] font-black uppercase tracking-wider text-emerald-300">
                    Drag to Position
                  </span>
                )}
              </div>

              {/* Square 1:1 Studio Mockup Stage matching our 1024x1024 studio photographs */}
              <div className="relative aspect-square w-full max-w-[330px] sm:max-w-[440px] md:max-w-[640px] mx-auto select-none">
                {/* Base Plain Black Garment Photograph */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  key={`${selectedProduct.id}-${activeSide}`}
                  src={currentMockupUrl}
                  alt={`${selectedProduct.name} - ${activeSide} view`}
                  className="w-full h-full object-contain transition-opacity duration-300 pointer-events-none"
                  draggable={false}
                />

                {/* Calibrated Printable Zone Overlay */}
                <div
                  ref={printZoneRef}
                  style={{
                    top: `${printZone.topPct}%`,
                    left: `${printZone.leftPct}%`,
                    width: `${printZone.widthPct}%`,
                    height: `${printZone.heightPct}%`,
                  }}
                  className={`absolute overflow-hidden transition-all duration-300 ${
                    showPrintGuide
                      ? 'border border-dashed border-violet-400/55 bg-violet-500/[0.04] rounded-lg'
                      : 'border border-transparent'
                  }`}
                >
                  {showPrintGuide && !activeDesign && (
                    <div className="w-full h-full flex flex-col items-center justify-center text-center p-3 pointer-events-none">
                      <Upload className="w-5 h-5 text-violet-400/70 mb-1.5" />
                      <span className="text-[9.5px] font-black uppercase tracking-widest text-violet-200/75">
                        {printZone.label}
                      </span>
                      <span className="text-[8.5px] text-neutral-400 mt-0.5">
                        Plain Black (Upload optional)
                      </span>
                    </div>
                  )}

                  {/* Interactive Draggable & Resizable Artwork Layer */}
                  {activeDesign && (
                    <div
                      onPointerDown={handleDesignPointerDown}
                      onPointerMove={handleDesignPointerMove}
                      onPointerUp={handleDesignPointerUp}
                      onPointerCancel={handleDesignPointerUp}
                      style={{
                        left: `${50 + activeDesign.placement.xPct}%`,
                        top: `${50 + activeDesign.placement.yPct}%`,
                        width: `${activeDesign.placement.scalePct}%`,
                        transform: `translate(-50%, -50%) rotate(${activeDesign.placement.rotation}deg)`,
                        touchAction: 'none',
                      }}
                      className={`absolute cursor-grab active:cursor-grabbing group ${
                        showPrintGuide
                          ? 'ring-1 ring-violet-400/80 ring-offset-2 ring-offset-transparent rounded-sm'
                          : ''
                      }`}
                      title="Drag to reposition your design"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={activeDesign.url}
                        alt={`Uploaded ${activeSide} custom design`}
                        className="w-full h-auto block pointer-events-none drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]"
                        draggable={false}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Dual-Side At-a-Glance Preview Strip */}
            <div className="grid grid-cols-2 gap-2.5 md:gap-4">
              {(['front', 'back'] as const).map((side) => {
                const design = side === 'front' ? frontDesign : backDesign;
                const mockup =
                  side === 'front'
                    ? selectedProduct.frontMockupUrl
                    : selectedProduct.backMockupUrl;
                const zone = GARMENT_PRINT_ZONES[selectedProduct.type][side];
                const isSelectedSide = activeSide === side;

                return (
                  <button
                    key={side}
                    type="button"
                    onClick={() => setActiveSide(side)}
                    className={`flex items-center gap-2.5 md:gap-4 p-2.5 md:p-3.5 rounded-xl md:rounded-2xl border text-left transition-all cursor-pointer ${
                      isSelectedSide
                        ? 'bg-violet-950/35 border-violet-500/60 shadow-lg shadow-violet-950/30'
                        : 'bg-[#12121A] border-white/10 hover:border-violet-500/35'
                    }`}
                  >
                    <div className="relative w-12 h-12 md:w-16 md:h-16 rounded-lg md:rounded-xl bg-[#111116] border border-white/10 overflow-hidden shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={mockup}
                        alt={`${side} thumbnail`}
                        className="w-full h-full object-contain"
                      />
                      {design && (
                        <div
                          style={{
                            top: `${zone.topPct}%`,
                            left: `${zone.leftPct}%`,
                            width: `${zone.widthPct}%`,
                            height: `${zone.heightPct}%`,
                          }}
                          className="absolute overflow-hidden"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={design.url}
                            alt={`${side} mini overlay`}
                            style={{
                              left: `${50 + design.placement.xPct}%`,
                              top: `${50 + design.placement.yPct}%`,
                              width: `${design.placement.scalePct}%`,
                              transform: `translate(-50%, -50%) rotate(${design.placement.rotation}deg)`,
                            }}
                            className="absolute h-auto"
                          />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-black uppercase tracking-wider text-white block">
                        {side === 'front' ? 'Front Side' : 'Back Side'}
                      </span>
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider block mt-0.5 ${
                          design ? 'text-emerald-400' : 'text-neutral-500'
                        }`}
                      >
                        {design ? 'Custom Artwork Ready' : 'Plain Matte Black'}
                      </span>
                      {design && (
                        <span className="text-[9.5px] text-neutral-400 font-mono truncate block mt-0.5">
                          {design.fileName}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* RIGHT COLUMN (5 cols): Independent Upload, Placement Controls, Sizes & Pricing */}
          <div className="lg:col-span-5 space-y-4 md:space-y-6">
            {/* 1. Independent Front & Back Artwork Upload Card */}
            <div className="bg-[#12121A]/95 border border-violet-500/20 rounded-2xl md:rounded-3xl p-4 md:p-6 space-y-4 md:space-y-5 shadow-xl">
              <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-violet-400" />
                  <h2 className="text-xs font-black uppercase tracking-widest text-white">
                    {activeSide === 'front' ? 'Front Side Artwork' : 'Back Side Artwork'}
                  </h2>
                </div>
                <span className="text-[9.5px] font-mono text-violet-300 uppercase font-bold">
                  PNG • JPG • WebP (Max 15MB)
                </span>
              </div>

              {/* Hidden file inputs for independent Front & Back uploads */}
              <input
                ref={frontFileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/jpg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadFile(f, 'front');
                }}
              />
              <input
                ref={backFileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/jpg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadFile(f, 'back');
                }}
              />

              {/* Dropzone for Active Side */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOverZone(true);
                }}
                onDragLeave={() => setIsDragOverZone(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragOverZone(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) handleUploadFile(f, activeSide);
                }}
                onClick={() =>
                  activeSide === 'front'
                    ? frontFileInputRef.current?.click()
                    : backFileInputRef.current?.click()
                }
                className={`p-3.5 md:p-5 rounded-xl md:rounded-2xl border-2 border-dashed text-center cursor-pointer transition-all ${
                  isDragOverZone
                    ? 'border-violet-400 bg-violet-500/15'
                    : 'border-violet-500/30 bg-[#0D0D14] hover:border-violet-400/70 hover:bg-violet-950/20'
                }`}
              >
                {uploadingSide === activeSide ? (
                  <div className="py-3 flex flex-col items-center gap-2">
                    <Loader2 className="w-6 h-6 text-violet-400 animate-spin" />
                    <span className="text-xs font-black uppercase tracking-widest text-violet-200">
                      Uploading Artwork to Secure Storage...
                    </span>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Upload className="w-6 h-6 text-violet-400 mx-auto" />
                    <p className="text-xs font-black uppercase tracking-wider text-white">
                      {activeDesign
                        ? `Replace ${activeSide === 'front' ? 'Front' : 'Back'} Design`
                        : `Upload ${activeSide === 'front' ? 'Front' : 'Back'} Design`}
                    </p>
                    <p className="text-[10px] text-neutral-400 font-medium">
                      Click or drag &amp; drop transparent PNG / high-res JPG or WebP. Leave empty for plain black.
                    </p>
                  </div>
                )}
              </div>

              {/* Placement, Resize & Rotation Controls when Active Side has a design */}
              {activeDesign ? (
                <div className="space-y-4 bg-[#0D0D14] border border-white/10 rounded-2xl p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-widest text-violet-300 flex items-center gap-1.5">
                      <Move className="w-3.5 h-3.5" />
                      Placement &amp; Size Controls
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleResetPlacement}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[9.5px] font-bold uppercase tracking-wider text-neutral-300 hover:text-white cursor-pointer transition-colors"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveSideDesign(activeSide)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-950/40 hover:bg-red-900/60 border border-red-800/50 text-[9.5px] font-bold uppercase tracking-wider text-red-300 hover:text-white cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                        Remove
                      </button>
                    </div>
                  </div>

                  {/* Resize Control */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-bold text-neutral-300">
                      <span className="uppercase tracking-wider">Design Size</span>
                      <div className="flex items-center gap-1.5 font-mono">
                        <button
                          type="button"
                          onClick={() =>
                            updatePlacementField(
                              'scalePct',
                              Math.max(15, activeDesign.placement.scalePct - 5)
                            )
                          }
                          className="p-1 rounded bg-white/5 hover:bg-white/15 cursor-pointer"
                          aria-label="Decrease design size"
                        >
                          <ZoomOut className="w-3 h-3" />
                        </button>
                        <span className="text-violet-300 min-w-[36px] text-center">
                          {Math.round(activeDesign.placement.scalePct)}%
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updatePlacementField(
                              'scalePct',
                              Math.min(100, activeDesign.placement.scalePct + 5)
                            )
                          }
                          className="p-1 rounded bg-white/5 hover:bg-white/15 cursor-pointer"
                          aria-label="Increase design size"
                        >
                          <ZoomIn className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={100}
                      step={1}
                      value={activeDesign.placement.scalePct}
                      onChange={(e) => updatePlacementField('scalePct', Number(e.target.value))}
                      className="w-full accent-violet-500 cursor-pointer"
                    />
                  </div>

                  {/* Horizontal & Vertical Fine Positioning */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex justify-between text-[9.5px] font-bold text-neutral-400 uppercase">
                        <span>Horizontal</span>
                        <span className="font-mono text-violet-300">
                          {Math.round(activeDesign.placement.xPct)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-45}
                        max={45}
                        step={1}
                        value={activeDesign.placement.xPct}
                        onChange={(e) => updatePlacementField('xPct', Number(e.target.value))}
                        className="w-full accent-violet-500 cursor-pointer"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[9.5px] font-bold text-neutral-400 uppercase">
                        <span>Vertical</span>
                        <span className="font-mono text-violet-300">
                          {Math.round(activeDesign.placement.yPct)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-45}
                        max={45}
                        step={1}
                        value={activeDesign.placement.yPct}
                        onChange={(e) => updatePlacementField('yPct', Number(e.target.value))}
                        className="w-full accent-violet-500 cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Subtle Rotation Slider */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[9.5px] font-bold text-neutral-400 uppercase">
                      <span>Rotation</span>
                      <span className="font-mono text-violet-300">
                        {Math.round(activeDesign.placement.rotation)}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-45}
                      max={45}
                      step={1}
                      value={activeDesign.placement.rotation}
                      onChange={(e) => updatePlacementField('rotation', Number(e.target.value))}
                      className="w-full accent-violet-500 cursor-pointer"
                    />
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 text-[10.5px] text-neutral-400 leading-relaxed">
                  Tip: You can upload artwork for <span className="text-white font-bold">Front only</span>,{' '}
                  <span className="text-white font-bold">Back only</span>, or{' '}
                  <span className="text-white font-bold">Both sides independently</span>. Transparent PNG files look sharpest on matte black fabric.
                </div>
              )}

              {/* Quick Independent Buttons for Both Sides */}
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setActiveSide('front');
                    frontFileInputRef.current?.click();
                  }}
                  className="px-3 py-2 rounded-xl bg-white/5 hover:bg-violet-600/20 border border-white/10 hover:border-violet-500/40 text-[10px] font-black uppercase tracking-wider text-neutral-200 transition-all cursor-pointer"
                >
                  {frontDesign ? 'Change Front Art' : '+ Upload Front Art'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveSide('back');
                    backFileInputRef.current?.click();
                  }}
                  className="px-3 py-2 rounded-xl bg-white/5 hover:bg-violet-600/20 border border-white/10 hover:border-violet-500/40 text-[10px] font-black uppercase tracking-wider text-neutral-200 transition-all cursor-pointer"
                >
                  {backDesign ? 'Change Back Art' : '+ Upload Back Art'}
                </button>
              </div>
            </div>

            {/* 2. Product Details, Size Selector & Three-Tier Pricing Card */}
            <div className="bg-[#12121A]/95 border border-violet-500/20 rounded-2xl md:rounded-3xl p-4 md:p-6 space-y-4 md:space-y-5 shadow-xl">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-widest text-violet-400">
                    {GARMENT_TYPE_LABELS[selectedProduct.type]} • {selectedProduct.color}
                  </span>
                  {isFestivalActive && activePriceDetails && activePriceDetails.festivalSavings > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-[9px] font-black uppercase tracking-widest">
                      <Sparkles className="w-2.5 h-2.5" />
                      {festivalLabel}
                    </span>
                  )}
                </div>
                <h3 className="text-xl font-black uppercase tracking-tight text-white">
                  {selectedProduct.name}
                </h3>
                <p className="text-xs text-neutral-400 leading-relaxed">
                  {selectedProduct.description}
                </p>
              </div>

              {/* Dynamic Three-Tier Pricing Block */}
              {activePriceDetails && (
                <div className="p-4 rounded-2xl bg-[#0B0B11] border border-violet-500/20 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono">
                    {activePriceDetails.retailMrp > activePriceDetails.effectivePrice && (
                      <span className="text-neutral-500">
                        Retail MRP:{' '}
                        <span className="line-through text-neutral-400 font-bold">
                          ₹{activePriceDetails.retailMrp}
                        </span>
                      </span>
                    )}
                    {isFestivalActive &&
                      activePriceDetails.baseSellingPrice > activePriceDetails.effectivePrice && (
                        <span className="text-neutral-400">
                          Base:{' '}
                          <span className="line-through decoration-violet-400 font-bold">
                            ₹{activePriceDetails.baseSellingPrice}
                          </span>
                        </span>
                      )}
                  </div>
                  <div className="flex items-baseline gap-3 flex-wrap">
                    <span className="text-3xl font-mono font-black text-white">
                      ₹{activePriceDetails.effectivePrice}
                    </span>
                    {activePriceDetails.mrpDiscountPercentage > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-violet-600/20 border border-violet-500/40 text-violet-300 text-[10px] font-black uppercase tracking-widest">
                        {activePriceDetails.mrpDiscountPercentage}% OFF • Save ₹
                        {activePriceDetails.mrpSavings}
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] font-mono text-neutral-500 uppercase">
                    Size {activePriceDetails.sizeCode} • Includes Front &amp;/or Back Custom Print • Min Order ₹
                    {MINIMUM_ORDER_VALUE}
                  </p>
                </div>
              )}

              {/* Garment Size Selector (Dynamically populated from Admin-enabled sizes) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-black uppercase tracking-widest text-neutral-300">
                    Select Garment Size
                  </label>
                  <span className="text-[10px] font-mono text-neutral-400">
                    Color: <strong className="text-white">{selectedProduct.color}</strong>
                  </span>
                </div>

                {enabledSizes.length > 0 ? (
                  <div className="grid grid-cols-3 gap-2.5">
                    {enabledSizes.map((s) => {
                      const p = resolveMerchandiseSizePricing(s, isFestivalActive);
                      const isSelected = selectedSizeRow?.sizeCode === s.sizeCode;
                      const outOfStock = s.stock <= 0;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          disabled={outOfStock}
                          onClick={() => setSelectedSizeCode(s.sizeCode)}
                          className={`p-3 rounded-xl border text-center transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                            isSelected
                              ? 'border-violet-400 bg-violet-600/20 text-white shadow-[0_0_20px_rgba(139,92,246,0.22)]'
                              : 'border-white/10 bg-[#0D0D14] text-neutral-300 hover:border-violet-500/45 hover:text-white'
                          }`}
                        >
                          <span className="text-sm font-black block">{s.sizeCode}</span>
                          <span className="text-[11px] font-mono font-bold text-violet-300 block mt-0.5">
                            ₹{p.effectivePrice}
                          </span>
                          {outOfStock && (
                            <span className="text-[8px] font-black uppercase text-red-400 block">
                              Sold Out
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-red-400 font-bold">
                    No sizes are currently enabled for this garment.
                  </p>
                )}
              </div>

              {/* Quantity & Total Row */}
              <div className="flex items-center justify-between pt-3 border-t border-white/10">
                <div className="flex items-center bg-[#0B0B11] border border-white/10 rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="px-3.5 py-2 text-neutral-400 hover:text-white cursor-pointer font-bold"
                  >
                    -
                  </button>
                  <span className="px-4 py-2 text-xs font-mono font-black text-white border-x border-white/10 min-w-[44px] text-center">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setQuantity((q) =>
                        selectedSizeRow ? Math.min(selectedSizeRow.stock, q + 1) : q + 1
                      )
                    }
                    className="px-3.5 py-2 text-neutral-400 hover:text-white cursor-pointer font-bold"
                  >
                    +
                  </button>
                </div>

                <div className="text-right">
                  <span className="text-[9.5px] font-mono uppercase text-neutral-400 block">
                    Total ({quantity} {quantity === 1 ? 'item' : 'items'})
                  </span>
                  <span className="text-xl font-mono font-black text-white">₹{lineTotal}</span>
                </div>
              </div>

              {/* Primary Order Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  disabled={
                    isSubmittingCart ||
                    isBuyingNow ||
                    !selectedSizeRow ||
                    selectedSizeRow.stock <= 0 ||
                    uploadingSide !== null
                  }
                  onClick={() => submitMerchandiseToCart(false)}
                  className={`inline-flex items-center justify-center gap-2 py-4 rounded-2xl font-black uppercase text-xs tracking-widest transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed active:scale-98 ${
                    addedSuccess
                      ? 'bg-emerald-600 text-white'
                      : 'bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 text-white shadow-lg shadow-violet-950/50'
                  }`}
                >
                  {isSubmittingCart ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Saving...
                    </>
                  ) : addedSuccess ? (
                    <>
                      <Check className="w-4 h-4" />
                      Added to Cart
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="w-4 h-4" />
                      Add to Cart
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={
                    isSubmittingCart ||
                    isBuyingNow ||
                    !selectedSizeRow ||
                    selectedSizeRow.stock <= 0 ||
                    uploadingSide !== null
                  }
                  onClick={() => submitMerchandiseToCart(true)}
                  className="inline-flex items-center justify-center gap-2 py-4 rounded-2xl bg-[#0B0B11] hover:bg-violet-950/40 border border-violet-500/40 hover:border-violet-400 text-violet-200 hover:text-white font-black uppercase text-xs tracking-widest transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed active:scale-98"
                >
                  {isBuyingNow ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    <>
                      Buy Now
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>

              {/* Trust Strip */}
              <div className="grid grid-cols-3 gap-2 pt-4 border-t border-white/10 text-[9px] text-neutral-400 text-center font-black uppercase tracking-widest">
                <div className="flex flex-col items-center gap-1 py-2 bg-white/[0.02] rounded-xl border border-white/5">
                  <ShieldCheck className="w-4 h-4 text-violet-400" />
                  Razorpay &amp; COD
                </div>
                <div className="flex flex-col items-center gap-1 py-2 bg-white/[0.02] rounded-xl border border-white/5">
                  <Truck className="w-4 h-4 text-violet-400" />
                  Free Shipping
                </div>
                <div className="flex flex-col items-center gap-1 py-2 bg-white/[0.02] rounded-xl border border-white/5">
                  <RefreshCw className="w-4 h-4 text-violet-400" />
                  Crisp DTF Print
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile-Only Sticky Quick Order Bar (sits cleanly above MobileBottomNav) */}
      <div className="md:hidden fixed bottom-[58px] inset-x-0 z-40 bg-[#0d0c16]/95 backdrop-blur-xl border-t border-violet-500/35 px-3.5 py-2.5 shadow-[0_-6px_24px_rgba(0,0,0,0.8)]">
        <div className="flex items-center justify-between gap-2.5 max-w-md mx-auto">
          <div className="min-w-0">
            <div className="flex items-baseline gap-1.5">
              <span className="text-base font-mono font-black text-white leading-none">
                ₹{lineTotal}
              </span>
              {activePriceDetails && activePriceDetails.retailMrp > activePriceDetails.effectivePrice && (
                <span className="text-[10px] font-mono text-neutral-500 line-through">
                  ₹{activePriceDetails.retailMrp * quantity}
                </span>
              )}
            </div>
            <span className="text-[9.5px] font-bold uppercase tracking-wider text-violet-300 block mt-0.5 truncate">
              {selectedSizeRow?.sizeCode || 'M'} • Qty {quantity}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={
                isSubmittingCart ||
                isBuyingNow ||
                !selectedSizeRow ||
                selectedSizeRow.stock <= 0 ||
                uploadingSide !== null
              }
              onClick={() => submitMerchandiseToCart(false)}
              className={`px-3.5 py-2.5 rounded-xl font-black uppercase text-[10px] tracking-wider flex items-center gap-1.5 active:scale-95 transition-transform disabled:opacity-50 ${
                addedSuccess
                  ? 'bg-emerald-600 text-white'
                  : 'bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-md shadow-violet-950/50'
              }`}
            >
              {isSubmittingCart ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : addedSuccess ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <ShoppingBag className="w-3.5 h-3.5" />
              )}
              <span>{isSubmittingCart ? 'Saving' : addedSuccess ? 'Added' : 'Add'}</span>
            </button>

            <button
              type="button"
              disabled={
                isSubmittingCart ||
                isBuyingNow ||
                !selectedSizeRow ||
                selectedSizeRow.stock <= 0 ||
                uploadingSide !== null
              }
              onClick={() => submitMerchandiseToCart(true)}
              className="px-3.5 py-2.5 rounded-xl bg-white text-black font-black uppercase text-[10px] tracking-wider active:scale-95 transition-transform disabled:opacity-50"
            >
              {isBuyingNow ? '...' : 'Buy Now'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
