import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import Link from 'next/link';
import { ShoppingBag, ArrowLeft } from 'lucide-react';
import CheckoutPageClient from '@/components/CheckoutPageClient';
import { calculateCartTotal } from '@/lib/discounts';
import { getSizePricing, getVariantPricing } from '@/lib/pricing';
import { getStorePricingConfig } from '@/lib/pricing-server';
import { getStoreMarketingConfig } from '@/lib/marketing-server';
import { GARMENT_TYPE_LABELS, GarmentType, resolveMerchandiseSizePricing } from '@/lib/merchandise';

export const dynamic = 'force-dynamic';

export default async function CheckoutPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect('/login');
  }

  // Fetch current user's cart from PostgreSQL with customPoster included
  const cart = await prisma.cart.findUnique({
    where: { userId: user.id },
    include: {
      items: {
        include: {
          product: {
            include: {
              images: true,
            },
          },
          variant: {
            include: {
              size: true,
            },
          },
          customPoster: true,
          customMerchandise: {
            include: {
              merchandise: {
                include: {
                  sizes: true,
                },
              },
            },
          },
        },
      },
    },
  });

  const savedAddresses = await prisma.address.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
  });

  const cartItemsCount = cart?.items.reduce((acc, item) => acc + item.quantity, 0) || 0;

  if (cartItemsCount === 0 || !cart || !cart.items.length) {
    return (
      <div className="min-h-screen bg-transparent text-white flex flex-col font-sans selection:bg-[#C1121F] selection:text-white">
        <Navbar />
        <main className="flex-1 flex items-center justify-center py-16 px-6">
          <div className="text-center py-20 bg-[#161616]/40 border border-neutral-900 rounded-3xl max-w-lg w-full space-y-6">
            <ShoppingBag className="w-12 h-12 text-[#C1121F] mx-auto animate-bounce" />
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-white uppercase tracking-tight">Your Cart is Empty</h3>
              <p className="text-xs text-neutral-500">You must add premium poster configurations to your cart before checking out.</p>
            </div>
            <Link
              href="/"
              className="inline-flex items-center gap-2 bg-[#C1121F] hover:bg-[#A00F19] text-white px-6 py-3 rounded-xl text-xs font-bold uppercase tracking-wider transition-all shadow-lg shadow-red-950/30"
            >
              <ArrowLeft className="w-4 h-4" />
              Go to catalog
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  // Pre-calculate server-side prices snapshot & calculate discounts breakdown using authoritative StorePricingConfig
  const [pricingConfig, marketingConfig] = await Promise.all([
    getStorePricingConfig(),
    getStoreMarketingConfig(),
  ]);
  const { isFestivalPricingActive, festivalLabel, sizePricingDefaults } = pricingConfig;
  const breakdown = await calculateCartTotal(cart.id, undefined, pricingConfig);

  const itemsSnapshot = cart.items.map((item) => {
    let retailMrpUnitPrice = 0;
    let originalUnitPrice = 0;
    let festivalUnitPrice = 0;
    let unitPrice = 0;
    let productName = item.product?.title || 'Product';
    let productImage = item.product?.images?.[0]?.url || '';
    let sizeName = item.variant?.size?.name || 'A4';
    let paperType = item.variant?.paperType || '';
    let isMerchandise = false;
    let frontDesignUploaded = false;
    let backDesignUploaded = false;

    if (item.customMerchandiseId && item.customMerchandise) {
      isMerchandise = true;
      const cm = item.customMerchandise;
      const liveSizeRow = cm.merchandise?.sizes?.find((s) => s.sizeCode === cm.sizeCode);
      const merchPricing = resolveMerchandiseSizePricing(
        liveSizeRow ?? {
          sizeCode: cm.sizeCode,
          retailMrp: cm.retailMrp,
          baseSellingPrice: cm.baseSellingPrice,
          festivalSellingPrice: cm.festivalSellingPrice,
        },
        isFestivalPricingActive
      );
      retailMrpUnitPrice = merchPricing.retailMrp;
      originalUnitPrice = merchPricing.baseSellingPrice;
      festivalUnitPrice = merchPricing.festivalSellingPrice;
      unitPrice = merchPricing.effectivePrice;
      const typeLabel =
        GARMENT_TYPE_LABELS[cm.productType as GarmentType] || cm.merchandise?.name || 'Custom Apparel';
      productName = cm.merchandise?.name || `Custom Black ${typeLabel}`;
      productImage =
        cm.frontPreviewUrl ||
        cm.backPreviewUrl ||
        cm.merchandise?.frontMockupUrl ||
        '/mockups/black-tshirt-front.jpg';
      sizeName = cm.sizeCode;
      paperType = cm.color;
      frontDesignUploaded = Boolean(cm.frontDesignUrl);
      backDesignUploaded = Boolean(cm.backDesignUrl);
    } else if (item.customPosterId && item.customPoster) {
      sizeName = item.customPoster.sizeName;
      paperType = item.customPoster.paperType;
      const customPricing = getSizePricing(
        sizeName,
        isFestivalPricingActive,
        undefined,
        sizePricingDefaults
      );
      retailMrpUnitPrice = customPricing.retailMrp;
      originalUnitPrice = customPricing.originalPrice;
      festivalUnitPrice = customPricing.festivalSellingPrice;
      unitPrice = customPricing.effectivePrice;
      productName = `Custom Poster Print`;
      productImage = item.customPoster.imageUrl;
    } else if (item.product) {
      const variantPricing = getVariantPricing(
        item.variant,
        item.product.price,
        isFestivalPricingActive,
        item.product.MRP,
        item.product.festivalPrice,
        sizePricingDefaults
      );
      retailMrpUnitPrice = variantPricing.retailMrp;
      originalUnitPrice = variantPricing.originalPrice;
      festivalUnitPrice = variantPricing.festivalSellingPrice;
      unitPrice = variantPricing.effectivePrice;
    }

    const retailMrpLineTotal = retailMrpUnitPrice * item.quantity;
    const originalLineTotal = originalUnitPrice * item.quantity;
    const lineTotal = unitPrice * item.quantity;

    return {
      id: item.id,
      productName,
      productImage,
      sizeName,
      paperType,
      quantity: item.quantity,
      retailMrpUnitPrice,
      originalUnitPrice,
      festivalUnitPrice,
      unitPrice,
      retailMrpLineTotal,
      originalLineTotal,
      lineTotal,
      isMerchandise,
      frontDesignUploaded,
      backDesignUploaded,
    };
  });

  const orderCalculations = {
    items: itemsSnapshot,
    retailMrpSubtotal: breakdown.retailMrpSubtotal,
    originalSubtotal: breakdown.originalSubtotal,
    festivalDiscount: breakdown.festivalDiscount,
    mrpSavings: breakdown.mrpSavings,
    subtotal: breakdown.subtotal,
    discount: breakdown.totalDiscount,
    totalSavings: breakdown.totalSavings,
    isFestivalPricingActive,
    festivalLabel,
    shippingFee: breakdown.shippingFee,
    tax: 0,
    total: breakdown.total,
  };

  return (
    <div className="min-h-screen bg-transparent text-white flex flex-col font-sans selection:bg-[#C1121F] selection:text-white">
      <Navbar />

      <main className="flex-1 max-w-6xl w-full mx-auto px-3.5 pt-5 pb-24 md:px-6 md:py-12">
        <CheckoutPageClient
          savedAddresses={savedAddresses}
          calculations={orderCalculations}
          marketingConfig={marketingConfig}
        />
      </main>

      <Footer />
    </div>
  );
}
