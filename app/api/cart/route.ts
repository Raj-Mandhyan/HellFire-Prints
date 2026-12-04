import { NextResponse, NextRequest } from 'next/server';
import prisma from '@/lib/prisma';
import { randomUUID } from 'crypto';
import { getCurrentUser } from '@/lib/auth';
import { calculateCartTotal } from '@/lib/discounts';
import { calculateCustomPosterPrice } from '@/lib/customPosterPricing';
import {
  getVariantPricing,
  getSizePricing,
  validateNoFrameSelection,
  MINIMUM_ORDER_VALUE,
} from '@/lib/pricing';
import { getStorePricingConfig } from '@/lib/pricing-server';
import {
  GARMENT_TYPE_LABELS,
  GarmentType,
  isValidPersistedDesignUrl,
  resolveMerchandiseSizePricing,
  sanitizePlacement,
} from '@/lib/merchandise';

export const dynamic = 'force-dynamic';

// GET: Retrieve the cart (authenticated user or guest session)
export async function GET() {
  try {
    const pricingConfig = await getStorePricingConfig();
    const { isFestivalPricingActive, festivalLabel, sizePricingDefaults } = pricingConfig;
    const user = await getCurrentUser();
    let cart = null;

    if (user) {
      // Find cart associated with authenticated user
      cart = await prisma.cart.findUnique({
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
    } else {
      // Find cart associated with guest session token
      const cookieStore = await import('next/headers').then((m) => m.cookies());
      const sessionToken = cookieStore.get('cart_session_token')?.value;

      if (sessionToken) {
        cart = await prisma.cart.findUnique({
          where: { sessionToken },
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
      }
    }

    if (!cart || !cart.items.length) {
      return NextResponse.json({
        items: [],
        retailMrpSubtotal: 0,
        originalSubtotal: 0,
        festivalDiscount: 0,
        mrpSavings: 0,
        subtotal: 0,
        totalSavings: 0,
        total: 0,
        minimumOrderValue: MINIMUM_ORDER_VALUE,
        isMinimumOrderMet: false,
        shortfallAmount: MINIMUM_ORDER_VALUE,
        isFestivalPricingActive,
        festivalLabel,
      });
    }

    const items = cart.items.map((item) => {
      let unitPrice = 0;
      let retailMrpUnitPrice = 0;
      let originalUnitPrice = 0;
      let festivalUnitPrice = 0;
      let productName = item.product?.title || 'Product';
      let productSlug = item.product?.slug || '';
      let productImage = item.product?.images?.[0]?.url || '';
      let sizeName = item.variant?.size?.name || 'A4';
      let paperType = item.variant?.paperType || '';
      let stock = item.variant?.stock || 0;
      let SKU = item.variant?.SKU || item.product?.SKU || '';
      let merchandiseDetails: {
        productType: string;
        productTypeLabel: string;
        color: string;
        frontDesignUrl: string | null;
        backDesignUrl: string | null;
        frontPreviewUrl: string | null;
        backPreviewUrl: string | null;
        frontMockupUrl: string;
        backMockupUrl: string;
      } | null = null;

      if (item.customMerchandiseId && item.customMerchandise) {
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
        unitPrice = merchPricing.effectivePrice;
        retailMrpUnitPrice = merchPricing.retailMrp;
        originalUnitPrice = merchPricing.baseSellingPrice;
        festivalUnitPrice = merchPricing.festivalSellingPrice;

        const typeLabel =
          GARMENT_TYPE_LABELS[cm.productType as GarmentType] || cm.merchandise?.name || 'Custom Apparel';
        productName = cm.merchandise?.name || `Custom Black ${typeLabel}`;
        productSlug = 'merchandise';
        productImage =
          cm.frontPreviewUrl ||
          cm.backPreviewUrl ||
          cm.merchandise?.frontMockupUrl ||
          '/mockups/black-tshirt-front.jpg';
        sizeName = cm.sizeCode;
        paperType = cm.color;
        stock = liveSizeRow?.stock ?? 50;
        SKU = `HFP-MERCH-${cm.productType === 'HOODIE' ? 'HD' : 'TS'}-${cm.sizeCode}`;
        merchandiseDetails = {
          productType: cm.productType,
          productTypeLabel: typeLabel,
          color: cm.color,
          frontDesignUrl: cm.frontDesignUrl,
          backDesignUrl: cm.backDesignUrl,
          frontPreviewUrl: cm.frontPreviewUrl,
          backPreviewUrl: cm.backPreviewUrl,
          frontMockupUrl: cm.merchandise?.frontMockupUrl || '/mockups/black-tshirt-front.jpg',
          backMockupUrl: cm.merchandise?.backMockupUrl || '/mockups/black-tshirt-back.jpg',
        };
      } else if (item.customPosterId && item.customPoster) {
        sizeName = item.customPoster.sizeName || 'A4';
        const customPricing = getSizePricing(
          sizeName,
          isFestivalPricingActive,
          undefined,
          sizePricingDefaults
        );
        unitPrice = customPricing.effectivePrice;
        retailMrpUnitPrice = customPricing.retailMrp;
        originalUnitPrice = customPricing.originalPrice;
        festivalUnitPrice = customPricing.festivalSellingPrice;
        productName = `Custom Poster Print`;
        productSlug = 'custom-poster';
        productImage = item.customPoster.imageUrl;
        paperType = item.customPoster.paperType;
        stock = 9999;
        SKU = `HFP-CUST-${sizeName}-${paperType.substring(0, 3).toUpperCase()}`.replace(/\s+/g, '');
      } else if (item.product) {
        const variantPricing = getVariantPricing(
          item.variant,
          item.product.price,
          isFestivalPricingActive,
          item.product.MRP,
          item.product.festivalPrice,
          sizePricingDefaults
        );
        unitPrice = variantPricing.effectivePrice;
        retailMrpUnitPrice = variantPricing.retailMrp;
        originalUnitPrice = variantPricing.originalPrice;
        festivalUnitPrice = variantPricing.festivalSellingPrice;
      }

      const lineTotal = unitPrice * item.quantity;
      const retailMrpLineTotal = retailMrpUnitPrice * item.quantity;
      const originalLineTotal = originalUnitPrice * item.quantity;
      const lineSavings = Math.max(0, originalLineTotal - lineTotal);

      return {
        id: item.id,
        productId: item.productId || '',
        productName,
        productSlug,
        productImage,
        variantId: item.variantId || '',
        customPosterId: item.customPosterId,
        customMerchandiseId: item.customMerchandiseId,
        merchandiseDetails,
        configuration: item.customPoster?.configuration || null,
        orientation: item.customPoster?.orientation || null,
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
        lineSavings,
        stock,
        SKU,
      };
    });

    const breakdown = await calculateCartTotal(cart.id, undefined, pricingConfig);

    return NextResponse.json({
      id: cart.id,
      items,
      retailMrpSubtotal: breakdown.retailMrpSubtotal,
      originalSubtotal: breakdown.originalSubtotal,
      festivalDiscount: breakdown.festivalDiscount,
      mrpSavings: breakdown.mrpSavings,
      subtotal: breakdown.subtotal,
      quantityDiscount: breakdown.quantityDiscount,
      couponDiscount: breakdown.couponDiscount,
      totalDiscount: breakdown.totalDiscount,
      totalSavings: breakdown.totalSavings,
      shippingFee: breakdown.shippingFee,
      total: breakdown.total,
      minimumOrderValue: breakdown.minimumOrderValue,
      isMinimumOrderMet: breakdown.isMinimumOrderMet,
      shortfallAmount: breakdown.shortfallAmount,
      isFestivalPricingActive: breakdown.isFestivalPricingActive,
      festivalLabel: breakdown.festivalLabel,
      appliedCoupon: breakdown.appliedCoupon,
      couponError: breakdown.couponError,
    });
  } catch (error) {
    console.error('Error fetching cart:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}

// POST: Add an item to the cart (user or guest)
export async function POST(req: NextRequest) {
  try {
    const pricingConfig = await getStorePricingConfig();
    const body = await req.json();
    const { productId, variantId, quantity, customPoster, customMerchandise } = body;

    if (!quantity || quantity <= 0) {
      return NextResponse.json({ error: 'Quantity must be at least 1.' }, { status: 400 });
    }

    // Reject any obsolete frame selection payloads (posters are sold strictly without frames)
    const topLevelFrameCheck = validateNoFrameSelection({
      frameId: body.frameId,
      frameName: body.frameName,
      frame: body.frame,
    });
    if (!topLevelFrameCheck.valid) {
      return NextResponse.json({ error: topLevelFrameCheck.error }, { status: 400 });
    }
    if (customPoster) {
      const customFrameCheck = validateNoFrameSelection({
        frameId: customPoster.frameId,
        frameName: customPoster.frameName,
        frame: customPoster.frame,
      });
      if (!customFrameCheck.valid) {
        return NextResponse.json({ error: customFrameCheck.error }, { status: 400 });
      }
    }

    let finalProductId: string | null = productId || null;
    let customPosterId: string | null = null;
    let customMerchandiseId: string | null = null;

    if (customMerchandise) {
      const merchandiseId = String(customMerchandise.merchandiseId || '').trim();
      const sizeCode = String(customMerchandise.sizeCode || '').trim().toUpperCase();

      if (!merchandiseId || !sizeCode) {
        return NextResponse.json(
          { error: 'Merchandise product ID and garment size are required.' },
          { status: 400 }
        );
      }

      const merchProduct = await prisma.merchandiseProduct.findUnique({
        where: { id: merchandiseId },
        include: { sizes: true },
      });

      if (!merchProduct || !merchProduct.active) {
        return NextResponse.json(
          { error: 'Selected merchandise item is currently unavailable.' },
          { status: 404 }
        );
      }

      const sizeRow = merchProduct.sizes.find(
        (s) => s.sizeCode.toUpperCase() === sizeCode && s.enabled
      );
      if (!sizeRow) {
        return NextResponse.json(
          { error: `Size ${sizeCode} is not currently available for ${merchProduct.name}.` },
          { status: 400 }
        );
      }

      if (sizeRow.stock < quantity) {
        return NextResponse.json(
          { error: `Only ${sizeRow.stock} units available in stock for size ${sizeCode}.` },
          { status: 400 }
        );
      }

      // Validate uploaded design URLs (if provided) are genuine persisted HTTPS URLs — never blob: or data:
      const frontDesignUrl = customMerchandise.frontDesignUrl
        ? String(customMerchandise.frontDesignUrl).trim()
        : null;
      const backDesignUrl = customMerchandise.backDesignUrl
        ? String(customMerchandise.backDesignUrl).trim()
        : null;
      const frontPreviewUrl = customMerchandise.frontPreviewUrl
        ? String(customMerchandise.frontPreviewUrl).trim()
        : null;
      const backPreviewUrl = customMerchandise.backPreviewUrl
        ? String(customMerchandise.backPreviewUrl).trim()
        : null;

      if (frontDesignUrl && !isValidPersistedDesignUrl(frontDesignUrl)) {
        return NextResponse.json(
          { error: 'Invalid front design file URL. Please re-upload your artwork.' },
          { status: 400 }
        );
      }
      if (backDesignUrl && !isValidPersistedDesignUrl(backDesignUrl)) {
        return NextResponse.json(
          { error: 'Invalid back design file URL. Please re-upload your artwork.' },
          { status: 400 }
        );
      }
      if (frontPreviewUrl && !isValidPersistedDesignUrl(frontPreviewUrl)) {
        return NextResponse.json(
          { error: 'Invalid front preview URL.' },
          { status: 400 }
        );
      }
      if (backPreviewUrl && !isValidPersistedDesignUrl(backPreviewUrl)) {
        return NextResponse.json(
          { error: 'Invalid back preview URL.' },
          { status: 400 }
        );
      }

      // Authoritative server-side Three-Tier pricing calculation (never trust frontend-submitted prices)
      const resolvedPricing = resolveMerchandiseSizePricing(
        sizeRow,
        pricingConfig.isFestivalPricingActive
      );

      const createdMerch = await prisma.customMerchandise.create({
        data: {
          merchandiseId: merchProduct.id,
          productType: merchProduct.type,
          sizeCode: sizeRow.sizeCode,
          color: merchProduct.color || 'Black',
          frontDesignUrl,
          frontDesignPublicId: customMerchandise.frontDesignPublicId
            ? String(customMerchandise.frontDesignPublicId)
            : null,
          backDesignUrl,
          backDesignPublicId: customMerchandise.backDesignPublicId
            ? String(customMerchandise.backDesignPublicId)
            : null,
          frontPreviewUrl,
          backPreviewUrl,
          frontConfig: frontDesignUrl
            ? (sanitizePlacement(customMerchandise.frontConfig) as unknown as object)
            : undefined,
          backConfig: backDesignUrl
            ? (sanitizePlacement(customMerchandise.backConfig) as unknown as object)
            : undefined,
          retailMrp: resolvedPricing.retailMrp,
          baseSellingPrice: resolvedPricing.baseSellingPrice,
          festivalSellingPrice: resolvedPricing.festivalSellingPrice,
          unitPrice: resolvedPricing.effectivePrice,
          festivalPricingActive: resolvedPricing.isFestivalPricingActive,
        },
      });

      customMerchandiseId = createdMerch.id;
      finalProductId = null;
    } else if (customPoster) {
      // Enforce permanent persisted HTTPS URLs for custom poster previews & artwork (never blob: or data:)
      if (!isValidPersistedDesignUrl(customPoster.imageUrl)) {
        return NextResponse.json(
          { error: 'Custom poster artwork must finish uploading before adding to cart. Please try again.' },
          { status: 400 }
        );
      }
      if (customPoster.configuration) {
        const configStr =
          typeof customPoster.configuration === 'string'
            ? customPoster.configuration
            : JSON.stringify(customPoster.configuration);
        if (configStr.includes('blob:') || configStr.includes('"src":"data:')) {
          return NextResponse.json(
            { error: 'Your uploaded artwork is still syncing to secure storage. Please wait a moment and try again.' },
            { status: 400 }
          );
        }
      }

      let baseProduct = await prisma.product.findUnique({
        where: { slug: 'custom-poster' },
      });
      if (!baseProduct) {
        const customCat = (await prisma.category.findFirst({ where: { slug: 'custom' } })) || (await prisma.category.findFirst());
        if (customCat) {
          baseProduct = await prisma.product.create({
            data: {
              title: 'Custom Poster Print',
              slug: 'custom-poster',
              description: 'Create your own personalized design. Upload custom artwork and overlay text. Handcrafted to order.',
              price: 29.0,
              MRP: 49.0,
              discount: 0.0,
              SKU: 'HFP-CUST-POSTER',
              featured: false,
              trending: false,
              active: true,
              categoryId: customCat.id,
            },
          });
        }
      }
      if (!baseProduct) {
        return NextResponse.json({ error: 'Custom poster base product not found.' }, { status: 500 });
      }
      finalProductId = baseProduct.id;

      // Secure pricing recalculation on the server against authoritative StorePricingConfig (never trust client prices)
      const calculatedPrice = calculateCustomPosterPrice(
        {
          sizeName: customPoster.sizeName,
          paperType: customPoster.paperType,
        },
        pricingConfig.isFestivalPricingActive,
        pricingConfig.sizePricingDefaults
      );

      if (body.customPosterId) {
        // If customPosterId is provided, update the existing configuration
        const cp = await prisma.customPoster.update({
          where: { id: body.customPosterId },
          data: {
            imageUrl: customPoster.imageUrl,
            orientation: customPoster.orientation || 'PORTRAIT',
            sizeName: customPoster.sizeName || 'A4',
            frameName: '',
            paperType: customPoster.paperType || 'Matte',
            price: calculatedPrice,
            configuration: customPoster.configuration || null,
          },
        });
        
        // Update cart item quantity
        const cartItem = await prisma.cartItem.findFirst({
          where: { customPosterId: cp.id },
        });
        if (cartItem) {
          await prisma.cartItem.update({
            where: { id: cartItem.id },
            data: { quantity },
          });
        }
        
        return NextResponse.json({ success: true });
      } else {
        // Create brand new custom poster configuration
        const cp = await prisma.customPoster.create({
          data: {
            imageUrl: customPoster.imageUrl,
            orientation: customPoster.orientation || 'PORTRAIT',
            sizeName: customPoster.sizeName || 'A4',
            frameName: '',
            paperType: customPoster.paperType || 'Matte',
            price: calculatedPrice,
            configuration: customPoster.configuration || null,
          },
        });
        customPosterId = cp.id;
      }
    } else {
      if (!productId || !variantId) {
        return NextResponse.json({ error: 'Product and Variant IDs are required.' }, { status: 400 });
      }

      // Verify product and variant
      const product = await prisma.product.findUnique({
        where: { id: productId },
      });

      const variant = await prisma.productVariant.findFirst({
        where: { id: variantId, productId },
      });

      if (!product || !variant) {
        return NextResponse.json({ error: 'Product or variant not found.' }, { status: 404 });
      }

      if (variant.stock < quantity) {
        return NextResponse.json({ error: `Only ${variant.stock} units available in stock.` }, { status: 400 });
      }
    }

    const user = await getCurrentUser();
    let cart = null;
    let newSessionToken: string | null = null;

    if (user) {
      // 1. Resolve user's cart
      cart = await prisma.cart.findUnique({
        where: { userId: user.id },
      });
      if (!cart) {
        cart = await prisma.cart.create({
          data: { userId: user.id },
        });
      }
    } else {
      // 2. Resolve guest cart
      const cookieStore = await import('next/headers').then((m) => m.cookies());
      const sessionToken = cookieStore.get('cart_session_token')?.value;

      if (sessionToken) {
        cart = await prisma.cart.findUnique({
          where: { sessionToken },
        });
      }

      if (!sessionToken || !cart) {
        newSessionToken = randomUUID();
        cart = await prisma.cart.create({
          data: { sessionToken: newSessionToken },
        });
      }
    }

    if (customMerchandiseId) {
      // Each customized garment is stored as its own independent cart item so designs never overwrite each other
      await prisma.cartItem.create({
        data: {
          cartId: cart.id,
          productId: null,
          variantId: null,
          customPosterId: null,
          customMerchandiseId,
          quantity,
        },
      });
    } else if (customPosterId) {
      // Add custom poster to cart
      await prisma.cartItem.create({
        data: {
          cartId: cart.id,
          productId: finalProductId,
          variantId: null,
          customPosterId,
          quantity,
        },
      });
    } else {
      // Add normal item to cart logic
      const existingItem = await prisma.cartItem.findFirst({
        where: {
          cartId: cart.id,
          productId,
          variantId,
          customPosterId: null,
          customMerchandiseId: null,
        },
      });

      if (existingItem) {
        // Since variant is guaranteed to exist here (customPosterId is null)
        const variant = await prisma.productVariant.findUnique({ where: { id: variantId! } });
        const newQuantity = existingItem.quantity + quantity;
        if (variant && variant.stock < newQuantity) {
          return NextResponse.json(
            { error: `Cannot add more units. Only ${variant.stock} units available in total.` },
            { status: 400 }
          );
        }

        await prisma.cartItem.update({
          where: { id: existingItem.id },
          data: { quantity: newQuantity },
        });
      } else {
        await prisma.cartItem.create({
          data: {
            cartId: cart.id,
            productId,
            variantId,
            quantity,
          },
        });
      }
    }

    const response = NextResponse.json({ success: true });

    // Set guest token cookie if a new session was created
    if (newSessionToken) {
      response.cookies.set('cart_session_token', newSessionToken, {
        maxAge: 30 * 24 * 60 * 60,
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
      });
    }

    return response;
  } catch (error) {
    console.error('Error adding to cart:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}

// PUT: Update item quantity (user or guest)
export async function PUT(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    let cart = null;

    if (user) {
      cart = await prisma.cart.findUnique({
        where: { userId: user.id },
      });
    } else {
      const cookieStore = await import('next/headers').then((m) => m.cookies());
      const sessionToken = cookieStore.get('cart_session_token')?.value;
      if (sessionToken) {
        cart = await prisma.cart.findUnique({
          where: { sessionToken },
        });
      }
    }

    if (!cart) {
      return NextResponse.json({ error: 'Cart not found.' }, { status: 404 });
    }

    const body = await req.json();
    const { cartItemId, quantity } = body;

    if (!cartItemId || quantity === undefined || quantity <= 0) {
      return NextResponse.json({ error: 'Invalid input parameters.' }, { status: 400 });
    }

    const cartItem = await prisma.cartItem.findFirst({
      where: {
        id: cartItemId,
        cartId: cart.id,
      },
      include: {
        variant: true,
        customMerchandise: {
          include: {
            merchandise: {
              include: { sizes: true },
            },
          },
        },
      },
    });

    if (!cartItem) {
      return NextResponse.json({ error: 'Cart item not found.' }, { status: 404 });
    }

    if (cartItem.variant && cartItem.variant.stock < quantity) {
      return NextResponse.json(
        { error: `Only ${cartItem.variant.stock} units available in stock.` },
        { status: 400 }
      );
    }

    if (cartItem.customMerchandise) {
      const sizeRow = cartItem.customMerchandise.merchandise?.sizes?.find(
        (s) => s.sizeCode === cartItem.customMerchandise!.sizeCode
      );
      if (sizeRow && sizeRow.stock < quantity) {
        return NextResponse.json(
          { error: `Only ${sizeRow.stock} units available in stock for size ${sizeRow.sizeCode}.` },
          { status: 400 }
        );
      }
    }

    const updated = await prisma.cartItem.updateMany({
      where: { id: cartItemId, cartId: cart.id },
      data: { quantity },
    });

    if (updated.count === 0) {
      return NextResponse.json({ error: 'Cart item no longer exists.' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error updating cart:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}

// DELETE: Remove item from cart (user or guest)
export async function DELETE(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    let cart = null;

    if (user) {
      cart = await prisma.cart.findUnique({
        where: { userId: user.id },
      });
    } else {
      const cookieStore = await import('next/headers').then((m) => m.cookies());
      const sessionToken = cookieStore.get('cart_session_token')?.value;
      if (sessionToken) {
        cart = await prisma.cart.findUnique({
          where: { sessionToken },
        });
      }
    }

    if (!cart) {
      return NextResponse.json({ error: 'Cart not found.' }, { status: 404 });
    }

    const { searchParams } = new URL(req.url);
    const cartItemId = searchParams.get('cartItemId');

    if (!cartItemId) {
      return NextResponse.json({ error: 'Cart item ID is required.' }, { status: 400 });
    }

    const cartItem = await prisma.cartItem.findFirst({
      where: {
        id: cartItemId,
        cartId: cart.id,
      },
    });

    if (!cartItem) {
      return NextResponse.json({ error: 'Cart item not found.' }, { status: 404 });
    }

    await prisma.cartItem.delete({
      where: { id: cartItemId },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting cart item:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}
