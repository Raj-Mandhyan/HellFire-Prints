'use server';

import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { OrderStatus, ShipmentStatus } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { validateImageUrl } from '@/lib/image-validation';
import { sendOrderAdminNotification } from '@/lib/email';
import {
  RETAIL_MRP_SIZE_PRICES,
  FESTIVAL_SIZE_PRICES,
  STANDARD_POSTER_SIZES,
  SizePricingDefaultsMap,
  ThreeTierPriceValues,
  validateThreeTierPriceHierarchy,
} from '@/lib/pricing';
import { getStorePricingConfig } from '@/lib/pricing-server';
import {
  GARMENT_SIZE_CODES,
  GarmentType,
  isValidMockupUrl,
} from '@/lib/merchandise';
import {
  normalizeStoreMarketingState,
  StoreMarketingState,
} from '@/lib/marketing';

// Helper to validate and normalize slug
async function generateUniqueSlug(title: string, currentProductId?: string): Promise<string> {
  let baseSlug = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  if (!baseSlug) baseSlug = 'product';

  let uniqueSlug = baseSlug;
  let counter = 1;

  while (true) {
    const existing = await prisma.product.findFirst({
      where: {
        slug: uniqueSlug,
        NOT: currentProductId ? { id: currentProductId } : undefined,
      },
    });

    if (!existing) {
      break;
    }

    uniqueSlug = `${baseSlug}-${counter}`;
    counter++;
  }

  return uniqueSlug;
}

/**
 * Parse and validate Three-Tier pricing from FormData for all 4 poster sizes (A3, A4, A5, A6).
 * Enforces: Retail MRP >= Base Selling Price >= Festival Selling Price > 0.
 */
function parseAndValidateSizeTierPrices(
  formData: FormData
): { valid: true; sizeTierMap: Record<string, ThreeTierPriceValues> } | { valid: false; error: string } {
  const SIZES = ['A3', 'A4', 'A5', 'A6'] as const;
  const sizeTierMap: Record<string, ThreeTierPriceValues> = {};

  for (const code of SIZES) {
    const baseRaw = formData.get(`price_${code}`) as string | null;
    if (!baseRaw) {
      return { valid: false, error: `Base Selling Price for size ${code} is required.` };
    }
    const baseVal = parseFloat(baseRaw);
    if (Number.isNaN(baseVal) || baseVal <= 0) {
      return { valid: false, error: `Size ${code}: Base Selling Price must be a valid positive number.` };
    }

    const mrpRaw = formData.get(`mrp_${code}`) as string | null;
    const festivalRaw = formData.get(`festival_${code}`) as string | null;

    const mrpVal =
      mrpRaw !== null && mrpRaw.trim() !== ''
        ? parseFloat(mrpRaw)
        : Math.max(baseVal, RETAIL_MRP_SIZE_PRICES[code] ?? baseVal);

    const festivalVal =
      festivalRaw !== null && festivalRaw.trim() !== ''
        ? parseFloat(festivalRaw)
        : Math.min(baseVal, FESTIVAL_SIZE_PRICES[code] ?? baseVal);

    const check = validateThreeTierPriceHierarchy(mrpVal, baseVal, festivalVal, `Size ${code}`);
    if (!check.valid) {
      return { valid: false, error: check.error || `Invalid pricing hierarchy for size ${code}.` };
    }

    sizeTierMap[code] = check.normalized;
  }

  return { valid: true, sizeTierMap };
}

/**
 * Server Action: Create Product
 */
export async function createProductAction(prevState: unknown, formData: FormData) {
  try {
    await requireAdmin();

    const title = formData.get('title') as string;
    const description = formData.get('description') as string;
    const priceRaw = formData.get('price') as string;
    const MRPRaw = formData.get('MRP') as string;
    const festivalPriceRaw = formData.get('festivalPrice') as string;
    const discountRaw = formData.get('discount') as string;
    const SKU = formData.get('SKU') as string;
    const categoryId = formData.get('categoryId') as string;
    const stockRaw = formData.get('stock') as string;
    const imagesRaw = formData.get('images') as string; // comma/newline separated URLs
    const featured = formData.get('featured') === 'true';
    const trending = formData.get('trending') === 'true';

    // Validation
    if (!title || !description || !SKU || !categoryId || !stockRaw) {
      return { error: 'All primary fields (title, description, SKU, category, stock) are required.' };
    }

    const tierResult = parseAndValidateSizeTierPrices(formData);
    if (!tierResult.valid) {
      return { error: tierResult.error };
    }
    const { sizeTierMap } = tierResult;
    const tierA4 = sizeTierMap.A4;

    // Product-level A4 summary fields default to A4 Three-Tier prices
    const price = priceRaw ? parseFloat(priceRaw) : tierA4.baseSellingPrice;
    const MRP = MRPRaw ? parseFloat(MRPRaw) : tierA4.retailMrp;
    const festivalPrice = festivalPriceRaw ? parseFloat(festivalPriceRaw) : tierA4.festivalSellingPrice;
    const discount = discountRaw ? parseFloat(discountRaw) : 0;
    const stock = parseInt(stockRaw, 10);

    if (isNaN(price) || price <= 0) return { error: 'Base Selling Price must be a valid positive number.' };
    if (isNaN(MRP) || MRP <= 0) return { error: 'Retail MRP must be a valid positive number.' };
    if (isNaN(festivalPrice) || festivalPrice <= 0) return { error: 'Festival Selling Price must be a valid positive number.' };
    if (isNaN(discount) || discount < 0 || discount > 100) return { error: 'Discount must be between 0 and 100.' };
    if (isNaN(stock) || stock < 0) return { error: 'Stock must be a valid non-negative integer.' };

    const slug = await generateUniqueSlug(title);

    // Verify category exists
    const category = await prisma.category.findUnique({
      where: { id: categoryId },
    });
    if (!category) {
      return { error: 'Selected category does not exist.' };
    }

    // Verify SKU unique
    const existingSKU = await prisma.product.findUnique({
      where: { SKU },
    });
    if (existingSKU) {
      return { error: 'A product with this SKU already exists.' };
    }

    // Parse image URLs
    const imageUrls = imagesRaw
      ? imagesRaw
        .split(/[\n,]/)
        .map((url) => url.trim())
        .filter((url) => url.length > 0)
      : [];

    // Validate image URLs concurrently outside any transaction
    const validationResults = await Promise.all(
      imageUrls.map(async (url) => {
        const valResult = await validateImageUrl(url);
        return { url, ...valResult };
      })
    );

    for (const res of validationResults) {
      if (!res.isValid) {
        return { error: `Invalid product image URL. Use a direct public HTTPS image URL or upload an image. Details: ${res.error}` };
      }
    }

    // Prepare image records in memory outside the transaction
    const imageRecords = imageUrls.length > 0
      ? imageUrls.map((url, i) => ({
        url,
        alt: `${title} Image ${i + 1}`,
      }))
      : [
        {
          url: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=600&q=80',
          alt: `${title} Default Placeholder`,
        },
      ];

    // Pre-fetch ONLY the 4 valid sizes (A3, A4, A5, A6)
    const VALID_SIZES = ['A3', 'A4', 'A5', 'A6'];
    const dbSizes = await prisma.productSize.findMany({
      where: { name: { in: VALID_SIZES } },
    });
    // Order strictly: A3, A4, A5, A6
    const sizes = dbSizes.sort(
      (a, b) => VALID_SIZES.indexOf(a.name) - VALID_SIZES.indexOf(b.name)
    );

    // Pre-calculate variant records solely per size in memory outside the transaction
    const variantRecords: Array<{
      sizeId: string;
      price: number;
      retailMrp: number;
      baseSellingPrice: number;
      festivalSellingPrice: number;
      additionalPrice: number;
      stock: number;
      SKU: string;
      frameId: string | null;
      paperType: string | null;
    }> = sizes.map((size) => {
      const cleanedSize = size.name.replace(/\s+/g, '');
      const variantSKU = `${SKU}-${cleanedSize}`.replace(/[^a-zA-Z0-9-]/g, '');
      const tier = sizeTierMap[size.name] ?? tierA4;

      return {
        sizeId: size.id,
        price: tier.baseSellingPrice,
        retailMrp: tier.retailMrp,
        baseSellingPrice: tier.baseSellingPrice,
        festivalSellingPrice: tier.festivalSellingPrice,
        additionalPrice: 0,
        stock, // sync initial stock
        SKU: variantSKU,
        frameId: null,
        paperType: null,
      };
    });

    // Run creation inside minimal atomic database transaction (only 4 batched queries)
    await prisma.$transaction(async (tx) => {
      // 1. Create Product
      const product = await tx.product.create({
        data: {
          title,
          slug,
          description,
          price: tierA4.baseSellingPrice,
          MRP: tierA4.retailMrp,
          festivalPrice: tierA4.festivalSellingPrice,
          discount,
          SKU,
          featured,
          trending,
          active: true,
          categoryId,
        },
      });

      // 2. Create Inventory Record
      await tx.inventory.create({
        data: {
          productId: product.id,
          quantity: stock,
          alertThreshold: 5,
        },
      });

      // 3. Batch Create Product Images (single SQL insert)
      if (imageRecords.length > 0) {
        await tx.productImage.createMany({
          data: imageRecords.map((img) => ({
            ...img,
            productId: product.id,
          })),
        });
      }

      // 4. Batch Create Product Variants (single SQL insert for all variants)
      if (variantRecords.length > 0) {
        await tx.productVariant.createMany({
          data: variantRecords.map((variant) => ({
            ...variant,
            productId: product.id,
          })),
        });
      }
    });

  } catch (error: unknown) {
    console.error('Create product action error:', error);
    const message = error instanceof Error ? error.message : String(error);
    return { error: message || 'Failed to create product.' };
  }

  revalidatePath('/');
  revalidatePath('/search');
  revalidatePath('/cart');
  revalidatePath('/checkout');
  revalidatePath('/admin/products');
  redirect('/admin/products');
}

/**
 * Server Action: Update Product
 */
export async function updateProductAction(prevState: unknown, formData: FormData) {
  const id = formData.get('id') as string;
  let slug = '';
  try {
    await requireAdmin();

    const title = formData.get('title') as string;
    const description = formData.get('description') as string;
    const priceRaw = formData.get('price') as string;
    const MRPRaw = formData.get('MRP') as string;
    const festivalPriceRaw = formData.get('festivalPrice') as string;
    const discountRaw = formData.get('discount') as string;
    const SKU = formData.get('SKU') as string;
    const categoryId = formData.get('categoryId') as string;
    const stockRaw = formData.get('stock') as string;
    const imagesRaw = formData.get('images') as string;
    const active = formData.get('active') === 'true';
    const featured = formData.get('featured') === 'true';
    const trending = formData.get('trending') === 'true';

    if (!id || !title || !description || !SKU || !categoryId || !stockRaw) {
      return { error: 'All fields are required.' };
    }

    const tierResult = parseAndValidateSizeTierPrices(formData);
    if (!tierResult.valid) {
      return { error: tierResult.error };
    }
    const { sizeTierMap } = tierResult;
    const tierA4 = sizeTierMap.A4;

    const existingProduct = await prisma.product.findUnique({
      where: { id },
      select: { price: true, MRP: true, festivalPrice: true },
    });

    const parsedPriceInput = priceRaw ? parseFloat(priceRaw) : tierA4.baseSellingPrice;
    const price =
      existingProduct && parsedPriceInput === existingProduct.price && tierA4.baseSellingPrice !== existingProduct.price
        ? tierA4.baseSellingPrice
        : formData.has('mrp_A4')
        ? tierA4.baseSellingPrice
        : parsedPriceInput;

    const MRP = formData.has('mrp_A4')
      ? tierA4.retailMrp
      : MRPRaw
      ? Math.max(price, parseFloat(MRPRaw))
      : tierA4.retailMrp;

    const festivalPrice = formData.has('festival_A4')
      ? tierA4.festivalSellingPrice
      : festivalPriceRaw
      ? Math.min(price, parseFloat(festivalPriceRaw))
      : tierA4.festivalSellingPrice;

    const discount = discountRaw ? parseFloat(discountRaw) : 0;
    const stock = parseInt(stockRaw, 10);

    if (isNaN(price) || price <= 0) return { error: 'Base Selling Price must be a valid positive number.' };
    if (isNaN(MRP) || MRP <= 0) return { error: 'Retail MRP must be a valid positive number.' };
    if (isNaN(festivalPrice) || festivalPrice <= 0) return { error: 'Festival Selling Price must be a valid positive number.' };
    if (isNaN(discount) || discount < 0 || discount > 100) return { error: 'Discount must be between 0 and 100.' };
    if (isNaN(stock) || stock < 0) return { error: 'Stock must be a valid non-negative integer.' };

    const parsedImageUrls = imagesRaw
      ? imagesRaw
        .split(/[\n,]/)
        .map((url) => url.trim())
        .filter((url) => url.length > 0)
      : [];

    const validationResults = await Promise.all(
      parsedImageUrls.map(async (url) => {
        const valResult = await validateImageUrl(url);
        return { url, ...valResult };
      })
    );

    for (const res of validationResults) {
      if (!res.isValid) {
        return { error: `Invalid product image URL. Use a direct public HTTPS image URL or upload an image. Details: ${res.error}` };
      }
    }

    slug = await generateUniqueSlug(title, id);

    // Verify category exists
    const category = await prisma.category.findUnique({
      where: { id: categoryId },
    });
    if (!category) return { error: 'Selected category does not exist.' };

    // Verify SKU unique
    const existingSKU = await prisma.product.findFirst({
      where: { SKU, NOT: { id } },
    });
    if (existingSKU) return { error: 'A product with this SKU already exists.' };

    await prisma.$transaction(async (tx) => {
      // 1. Update Core Product details
      await tx.product.update({
        where: { id },
        data: {
          title,
          slug,
          description,
          price,
          MRP,
          festivalPrice,
          discount,
          SKU,
          active,
          featured,
          trending,
          categoryId,
        },
      });

      // 2. Update overall Inventory quantity
      await tx.inventory.update({
        where: { productId: id },
        data: { quantity: stock },
      });

      // 3. Sync stock and size-specific Three-Tier prices to variants for THIS product only
      const VALID_SIZES = ['A3', 'A4', 'A5', 'A6'];
      const dbSizes = await tx.productSize.findMany({
        where: { name: { in: VALID_SIZES } },
      });

      for (const size of dbSizes) {
        const tier = sizeTierMap[size.name];
        if (!tier) continue;

        const existingVariants = await tx.productVariant.findMany({
          where: { productId: id, sizeId: size.id },
        });

        if (existingVariants.length > 0) {
          await tx.productVariant.updateMany({
            where: { productId: id, sizeId: size.id },
            data: {
              price: tier.baseSellingPrice,
              retailMrp: tier.retailMrp,
              baseSellingPrice: tier.baseSellingPrice,
              festivalSellingPrice: tier.festivalSellingPrice,
              stock,
            },
          });
        } else {
          const cleanedSize = size.name.replace(/\s+/g, '');
          const variantSKU = `${SKU}-${cleanedSize}`.replace(/[^a-zA-Z0-9-]/g, '');
          await tx.productVariant.create({
            data: {
              productId: id,
              sizeId: size.id,
              price: tier.baseSellingPrice,
              retailMrp: tier.retailMrp,
              baseSellingPrice: tier.baseSellingPrice,
              festivalSellingPrice: tier.festivalSellingPrice,
              additionalPrice: 0,
              stock,
              SKU: variantSKU,
            },
          });
        }
      }

      // 4. Update Images (replace them if new text provided)
      if (imagesRaw !== null && parsedImageUrls.length > 0) {
        // Delete old images
        await tx.productImage.deleteMany({ where: { productId: id } });
        // Batch insert new images in a single SQL operation
        await tx.productImage.createMany({
          data: parsedImageUrls.map((url, i) => ({
            url,
            alt: `${title} Image ${i + 1}`,
            productId: id,
          })),
        });
      }
    });

  } catch (error: unknown) {
    console.error('Update product action error:', error);
    const message = error instanceof Error ? error.message : String(error);
    return { error: message || 'Failed to update product.' };
  }

  revalidatePath('/');
  revalidatePath('/search');
  revalidatePath('/cart');
  revalidatePath('/checkout');
  revalidatePath(`/product/${slug}`);
  revalidatePath(`/product/${id}`);
  revalidatePath('/admin/products');
  revalidatePath(`/admin/products/${id}/edit`);
  redirect('/admin/products');
}

/**
 * Server Action: Delete/Deactivate Product
 */
export async function deleteProductAction(id: string) {
  try {
    await requireAdmin();

    if (!id) return { error: 'Product ID is required.' };

    // Check if product is referenced in orders
    const ordersCount = await prisma.orderItem.count({
      where: { productId: id },
    });

    if (ordersCount > 0) {
      // Safe Deactivation: set active false and stock 0
      await prisma.$transaction([
        prisma.product.update({
          where: { id },
          data: { active: false },
        }),
        prisma.inventory.update({
          where: { productId: id },
          data: { quantity: 0 },
        }),
        prisma.productVariant.updateMany({
          where: { productId: id },
          data: { stock: 0 },
        }),
      ]);
      revalidatePath('/');
      revalidatePath('/admin/products');
      return { success: true, deactivated: true, message: 'Product is linked to historical orders. It has been safely deactivated instead of deleted.' };
    } else {
      // Complete Deletion
      await prisma.product.delete({
        where: { id },
      });
      revalidatePath('/');
      revalidatePath('/admin/products');
      return { success: true, deactivated: false, message: 'Product deleted successfully.' };
    }
  } catch (error: unknown) {
    console.error('Delete product action error:', error);
    const message = error instanceof Error ? error.message : String(error);
    return { error: message || 'Failed to delete product.' };
  }
}

/**
 * Server Action: Update Inventory Stock directly
 */
export async function updateInventoryAction(productId: string, quantity: number, alertThreshold = 5) {
  try {
    await requireAdmin();

    if (!productId) return { error: 'Product ID is required.' };
    if (isNaN(quantity) || quantity < 0) {
      return { error: 'Stock quantity cannot be negative.' };
    }

    await prisma.$transaction([
      prisma.inventory.update({
        where: { productId },
        data: { quantity, alertThreshold },
      }),
      // Sync stock level to all variants
      prisma.productVariant.updateMany({
        where: { productId },
        data: { stock: quantity },
      }),
    ]);

    revalidatePath('/');
    revalidatePath('/admin/inventory');
    revalidatePath('/admin/products');
    return { success: true, message: 'Inventory updated successfully.' };
  } catch (error: unknown) {
    console.error('Update inventory action error:', error);
    const message = error instanceof Error ? error.message : String(error);
    return { error: message || 'Failed to update stock.' };
  }
}

/**
 * Server Action: Update Order Status
 */
export async function updateOrderStatusAction(orderId: string, orderStatus: OrderStatus) {
  try {
    await requireAdmin();

    if (!orderId || !orderStatus) {
      return { error: 'Order ID and Status are required.' };
    }

    const validStatuses = ['PENDING', 'CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED'];
    if (!validStatuses.includes(orderStatus)) {
      return { error: `Invalid order status value: ${orderStatus}` };
    }

    // Map orderStatus to an appropriate ShipmentStatus if shipping records exist
    let shipmentStatusStr = 'PENDING';
    if (orderStatus === 'CONFIRMED') shipmentStatusStr = 'LABEL_GENERATED';
    else if (orderStatus === 'SHIPPED') shipmentStatusStr = 'IN_TRANSIT';
    else if (orderStatus === 'DELIVERED') shipmentStatusStr = 'DELIVERED';
    else if (orderStatus === 'CANCELLED') shipmentStatusStr = 'RTO';

    await prisma.$transaction(async (tx) => {
      // Update Order Status
      await tx.order.update({
        where: { id: orderId },
        data: { orderStatus },
      });

      // Update Shipping Record if exists
      const shippingRecord = await tx.shipping.findUnique({
        where: { orderId },
      });

      if (shippingRecord) {
        await tx.shipping.update({
          where: { orderId },
          data: {
            shipmentStatus: shipmentStatusStr as ShipmentStatus,
          },
        });

        // Add a Tracking Entry
        await tx.shipmentTracking.create({
          data: {
            shippingId: shippingRecord.id,
            status: orderStatus,
            location: 'Main Warehouse',
            description: `Order status updated to ${orderStatus} by Administrator.`,
            timestamp: new Date(),
          },
        });
      }
    });

    try {
      revalidatePath('/admin');
      revalidatePath('/admin/orders');
      revalidatePath(`/admin/orders/${orderId}`);
      revalidatePath(`/account/orders/${orderId}`);
    } catch {
      // Safe fallback when invoked outside Next.js request context
    }
    return { success: true, message: 'Order status updated successfully.' };
  } catch (error: unknown) {
    console.error('Update order status error:', error);
    const message = error instanceof Error ? error.message : String(error);
    return { error: message || 'Failed to update order status.' };
  }
}

/**
 * Server Action: Mark Cash on Delivery (COD) Payment as Collected (Admin Only)
 */
export async function markCodPaymentCollectedAction(orderId: string) {
  try {
    await requireAdmin();

    if (!orderId) {
      return { error: 'Order ID is required.' };
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { payment: true },
    });

    if (!order) {
      return { error: 'Order not found.' };
    }

    if (order.paymentMethod !== 'COD') {
      return { error: 'Only Cash on Delivery (COD) orders can be manually marked as collected.' };
    }

    if (order.orderStatus === 'CANCELLED') {
      return { error: 'Cannot mark payment as collected for a cancelled order.' };
    }

    if (order.paymentStatus === 'CAPTURED') {
      return {
        success: true,
        alreadyCollected: true,
        message: 'COD payment has already been marked as collected.',
      };
    }

    await prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: orderId },
        data: {
          paymentStatus: 'CAPTURED',
          ...(order.orderStatus === 'PENDING' ? { orderStatus: 'CONFIRMED' } : {}),
        },
      });

      await tx.payment.upsert({
        where: { orderId },
        update: {
          paymentMethod: 'COD',
          paymentStatus: 'CAPTURED',
          amount: order.total,
        },
        create: {
          orderId,
          paymentMethod: 'COD',
          paymentStatus: 'CAPTURED',
          amount: order.total,
          currency: 'INR',
          razorpayOrderId: null,
          razorpayPaymentId: null,
          razorpaySignature: null,
        },
      });
    });

    // Non-blocking admin email notification dispatch once payment is captured
    try {
      await sendOrderAdminNotification(orderId);
    } catch (emailErr) {
      console.error(`[Admin Email] Non-blocking notification error for COD order ${orderId}:`, emailErr);
    }

    try {
      revalidatePath('/admin');
      revalidatePath('/admin/orders');
      revalidatePath(`/admin/orders/${orderId}`);
      revalidatePath(`/account/orders/${orderId}`);
    } catch {
      // Safe fallback when invoked outside Next.js request context
    }

    return {
      success: true,
      message: 'Cash on Delivery payment marked as collected successfully.',
    };
  } catch (error: unknown) {
    console.error('Mark COD payment collected error:', error);
    const message = error instanceof Error ? error.message : String(error);
    return { error: message || 'Failed to update COD payment status.' };
  }
}

/**
 * Server Action: Explicitly Activate or Deactivate Festival Pricing (Admin Only)
 * Persisted in StorePricingConfig. Never triggered automatically by editing prices.
 */
export async function toggleFestivalPricingAction(
  isFestivalPricingActive: boolean,
  festivalLabel?: string
) {
  try {
    const admin = await requireAdmin();
    const currentConfig = await getStorePricingConfig();
    const sanitizedLabel =
      typeof festivalLabel === 'string' && festivalLabel.trim().length > 0
        ? festivalLabel.trim().slice(0, 60)
        : currentConfig.festivalLabel;

    const updated = await prisma.storePricingConfig.upsert({
      where: { id: 'default' },
      update: {
        isFestivalPricingActive: Boolean(isFestivalPricingActive),
        festivalLabel: sanitizedLabel,
        updatedBy: admin.email || admin.id,
      },
      create: {
        id: 'default',
        isFestivalPricingActive: Boolean(isFestivalPricingActive),
        festivalLabel: sanitizedLabel,
        sizePricingDefaults: currentConfig.sizePricingDefaults as unknown as object,
        updatedBy: admin.email || admin.id,
      },
    });

    try {
      revalidatePath('/', 'layout');
      revalidatePath('/');
      revalidatePath('/search');
      revalidatePath('/cart');
      revalidatePath('/checkout');
      revalidatePath('/custom-poster');
      revalidatePath('/merchandise');
      revalidatePath('/admin');
      revalidatePath('/admin/pricing');
      revalidatePath('/admin/products');
      revalidatePath('/admin/merchandise');
    } catch {
      // Safe fallback outside Next.js request lifecycle
    }

    return {
      success: true,
      isFestivalPricingActive: updated.isFestivalPricingActive,
      festivalLabel: updated.festivalLabel,
      message: updated.isFestivalPricingActive
        ? 'Festival Pricing is now ACTIVE across Posters, Custom Posters, and Merchandise.'
        : 'Festival Pricing has been DEACTIVATED. Normal Base Selling Prices are now live.',
    };
  } catch (error: unknown) {
    console.error('Toggle festival pricing error:', error);
    const message = error instanceof Error ? error.message : String(error);
    return { error: message || 'Failed to update Festival Pricing status.' };
  }
}

/**
 * Server Action: Update Store-Wide Three-Tier Poster Size Pricing (Admin Only)
 * Strictly validates Retail MRP >= Base Selling Price >= Festival Selling Price > 0.
 * Never activates or alters isFestivalPricingActive automatically.
 */
export async function updateStorePricingDefaultsAction(input: {
  sizePricingDefaults: SizePricingDefaultsMap;
  festivalLabel?: string;
  applyToStandardProducts?: boolean;
}) {
  try {
    const admin = await requireAdmin();
    const currentConfig = await getStorePricingConfig();

    const validatedMap: Record<string, ThreeTierPriceValues> = {};
    for (const code of STANDARD_POSTER_SIZES) {
      const entry = input.sizePricingDefaults?.[code];
      if (!entry) {
        return { error: `Pricing values for poster size ${code} are required.` };
      }
      const check = validateThreeTierPriceHierarchy(
        Number(entry.retailMrp),
        Number(entry.baseSellingPrice),
        Number(entry.festivalSellingPrice),
        `Size ${code}`
      );
      if (!check.valid) {
        return { error: check.error || `Invalid pricing hierarchy for size ${code}.` };
      }
      validatedMap[code] = check.normalized;
    }

    const sanitizedLabel =
      typeof input.festivalLabel === 'string' && input.festivalLabel.trim().length > 0
        ? input.festivalLabel.trim().slice(0, 60)
        : currentConfig.festivalLabel;

    let updatedProductsCount = 0;
    let updatedVariantsCount = 0;

    await prisma.$transaction(async (tx) => {
      // 1. Persist defaults in StorePricingConfig without changing isFestivalPricingActive
      await tx.storePricingConfig.upsert({
        where: { id: 'default' },
        update: {
          festivalLabel: sanitizedLabel,
          sizePricingDefaults: validatedMap as unknown as object,
          updatedBy: admin.email || admin.id,
        },
        create: {
          id: 'default',
          isFestivalPricingActive: currentConfig.isFestivalPricingActive,
          festivalLabel: sanitizedLabel,
          sizePricingDefaults: validatedMap as unknown as object,
          updatedBy: admin.email || admin.id,
        },
      });

      // 2. Optionally apply updated size pricing to standard single-poster catalog products
      //    (preserves custom multi-piece set products such as 3-piece / 10-piece / 50-piece sets)
      if (input.applyToStandardProducts) {
        const prevA4Base = currentConfig.sizePricingDefaults.A4.baseSellingPrice;
        const allProducts = await tx.product.findMany({
          select: { id: true, title: true, price: true },
        });

        const standardProductIds = allProducts
          .filter((p) => {
            const lowerTitle = p.title.toLowerCase();
            const isSetProduct =
              lowerTitle.includes('piece set') ||
              lowerTitle.includes('collage set') ||
              lowerTitle.includes('pack of');
            return !isSetProduct || p.price === prevA4Base;
          })
          .map((p) => p.id);

        if (standardProductIds.length > 0) {
          const tierA4 = validatedMap.A4;
          const prodUpdate = await tx.product.updateMany({
            where: { id: { in: standardProductIds } },
            data: {
              MRP: tierA4.retailMrp,
              price: tierA4.baseSellingPrice,
              festivalPrice: tierA4.festivalSellingPrice,
            },
          });
          updatedProductsCount = prodUpdate.count;

          const dbSizes = await tx.productSize.findMany({
            where: { name: { in: [...STANDARD_POSTER_SIZES] } },
          });

          for (const size of dbSizes) {
            const tier = validatedMap[size.name];
            if (!tier) continue;
            const varUpdate = await tx.productVariant.updateMany({
              where: {
                productId: { in: standardProductIds },
                sizeId: size.id,
              },
              data: {
                retailMrp: tier.retailMrp,
                baseSellingPrice: tier.baseSellingPrice,
                price: tier.baseSellingPrice,
                festivalSellingPrice: tier.festivalSellingPrice,
              },
            });
            updatedVariantsCount += varUpdate.count;
          }
        }
      }
    });

    try {
      revalidatePath('/', 'layout');
      revalidatePath('/');
      revalidatePath('/search');
      revalidatePath('/cart');
      revalidatePath('/checkout');
      revalidatePath('/custom-poster');
      revalidatePath('/admin');
      revalidatePath('/admin/pricing');
      revalidatePath('/admin/products');
    } catch {
      // Safe fallback outside Next.js request lifecycle
    }

    return {
      success: true,
      sizePricingDefaults: validatedMap as SizePricingDefaultsMap,
      festivalLabel: sanitizedLabel,
      updatedProductsCount,
      updatedVariantsCount,
      message: input.applyToStandardProducts
        ? `Pricing saved! Updated defaults and synced ${updatedProductsCount} standard products (${updatedVariantsCount} size variants).`
        : 'Global poster size pricing defaults saved successfully.',
    };
  } catch (error: unknown) {
    console.error('Update store pricing defaults error:', error);
    const message = error instanceof Error ? error.message : String(error);
    return { error: message || 'Failed to update store pricing defaults.' };
  }
}

/**
 * Server Action: Update Merchandise Product, Mockups, Enabled Sizes & Three-Tier Pricing (Admin Only)
 */
export async function updateMerchandiseProductAction(input: {
  id: string;
  name: string;
  description: string;
  active: boolean;
  frontMockupUrl: string;
  backMockupUrl: string;
  sizes: Array<{
    sizeCode: string;
    enabled: boolean;
    retailMrp: number;
    baseSellingPrice: number;
    festivalSellingPrice: number;
    stock: number;
  }>;
}) {
  try {
    await requireAdmin();

    const id = String(input.id || '').trim();
    const name = String(input.name || '').trim();
    const description = String(input.description || '').trim();
    const frontMockupUrl = String(input.frontMockupUrl || '').trim();
    const backMockupUrl = String(input.backMockupUrl || '').trim();

    if (!id || !name || !description) {
      return { error: 'Product ID, name, and description are required.' };
    }
    if (!isValidMockupUrl(frontMockupUrl) || !isValidMockupUrl(backMockupUrl)) {
      return {
        error: 'Front and Back mockup URLs must be valid HTTPS image links or /mockups/ paths.',
      };
    }

    if (!Array.isArray(input.sizes) || input.sizes.length === 0) {
      return { error: 'At least one garment size configuration is required.' };
    }

    const validatedSizes: Array<{
      sizeCode: string;
      sortOrder: number;
      enabled: boolean;
      retailMrp: number;
      baseSellingPrice: number;
      festivalSellingPrice: number;
      stock: number;
    }> = [];

    for (const s of input.sizes) {
      const code = String(s.sizeCode || '').trim().toUpperCase();
      const idx = GARMENT_SIZE_CODES.indexOf(code as (typeof GARMENT_SIZE_CODES)[number]);
      if (idx === -1) {
        return { error: `Unsupported garment size "${code}". Allowed sizes: S, M, L, XL, XXL, XXXL.` };
      }

      const check = validateThreeTierPriceHierarchy(
        Number(s.retailMrp),
        Number(s.baseSellingPrice),
        Number(s.festivalSellingPrice),
        `${name} — Size ${code}`
      );
      if (!check.valid) {
        return { error: check.error || `Invalid pricing for size ${code}.` };
      }

      const stock = Math.max(0, Math.floor(Number(s.stock)));
      if (!Number.isFinite(stock)) {
        return { error: `Invalid stock quantity for size ${code}.` };
      }

      validatedSizes.push({
        sizeCode: code,
        sortOrder: idx + 1,
        enabled: Boolean(s.enabled),
        retailMrp: check.normalized.retailMrp,
        baseSellingPrice: check.normalized.baseSellingPrice,
        festivalSellingPrice: check.normalized.festivalSellingPrice,
        stock,
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.merchandiseProduct.update({
        where: { id },
        data: {
          name,
          description,
          active: Boolean(input.active),
          color: 'Black',
          frontMockupUrl,
          backMockupUrl,
        },
      });

      for (const s of validatedSizes) {
        await tx.merchandiseSizePricing.upsert({
          where: {
            merchandiseId_sizeCode: {
              merchandiseId: id,
              sizeCode: s.sizeCode,
            },
          },
          update: {
            sortOrder: s.sortOrder,
            enabled: s.enabled,
            retailMrp: s.retailMrp,
            baseSellingPrice: s.baseSellingPrice,
            festivalSellingPrice: s.festivalSellingPrice,
            stock: s.stock,
          },
          create: {
            merchandiseId: id,
            sizeCode: s.sizeCode,
            sortOrder: s.sortOrder,
            enabled: s.enabled,
            retailMrp: s.retailMrp,
            baseSellingPrice: s.baseSellingPrice,
            festivalSellingPrice: s.festivalSellingPrice,
            stock: s.stock,
          },
        });
      }
    });

    try {
      revalidatePath('/', 'layout');
      revalidatePath('/');
      revalidatePath('/merchandise');
      revalidatePath('/cart');
      revalidatePath('/checkout');
      revalidatePath('/admin/merchandise');
    } catch {
      // Safe fallback outside Next.js request lifecycle
    }

    return {
      success: true,
      message: `${name} updated successfully.`,
    };
  } catch (error: unknown) {
    console.error('Update merchandise product error:', error);
    const message = error instanceof Error ? error.message : String(error);
    return { error: message || 'Failed to update merchandise product.' };
  }
}

/**
 * Server Action: Create a New Merchandise Product (Strictly Half Sleeve T-Shirt or Hoodie, Admin Only)
 */
export async function createMerchandiseProductAction(input: {
  name: string;
  type: GarmentType;
  description: string;
  frontMockupUrl?: string;
  backMockupUrl?: string;
}) {
  try {
    await requireAdmin();

    const name = String(input.name || '').trim();
    const description = String(input.description || '').trim();
    const type = input.type;

    if (type !== 'HALF_SLEEVE_TSHIRT' && type !== 'HOODIE') {
      return { error: 'Only Half Sleeve T-Shirts and Hoodies are supported.' };
    }
    if (!name || !description) {
      return { error: 'Merchandise name and description are required.' };
    }

    const defaultFront =
      type === 'HOODIE' ? '/mockups/black-hoodie-front.jpg' : '/mockups/black-tshirt-front.jpg';
    const defaultBack =
      type === 'HOODIE' ? '/mockups/black-hoodie-back.jpg' : '/mockups/black-tshirt-back.jpg';

    const frontMockupUrl = input.frontMockupUrl?.trim() || defaultFront;
    const backMockupUrl = input.backMockupUrl?.trim() || defaultBack;

    if (!isValidMockupUrl(frontMockupUrl) || !isValidMockupUrl(backMockupUrl)) {
      return { error: 'Invalid mockup image URL.' };
    }

    const baseSlug =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'custom-apparel';
    const slug = `${baseSlug}-${Date.now().toString(36)}`;

    const defaultMrp = type === 'HOODIE' ? 1499 : 799;
    const defaultBase = type === 'HOODIE' ? 999 : 499;
    const defaultFestival = type === 'HOODIE' ? 799 : 399;

    const created = await prisma.merchandiseProduct.create({
      data: {
        name,
        slug,
        type,
        description,
        color: 'Black',
        frontMockupUrl,
        backMockupUrl,
        active: true,
        sizes: {
          create: GARMENT_SIZE_CODES.map((code, idx) => ({
            sizeCode: code,
            sortOrder: idx + 1,
            enabled: true,
            retailMrp: defaultMrp,
            baseSellingPrice: defaultBase,
            festivalSellingPrice: defaultFestival,
            stock: 50,
          })),
        },
      },
    });

    try {
      revalidatePath('/');
      revalidatePath('/merchandise');
      revalidatePath('/admin/merchandise');
    } catch {
      // Safe fallback
    }

    return {
      success: true,
      id: created.id,
      message: `${created.name} created with default S–XXXL sizes.`,
    };
  } catch (error: unknown) {
    console.error('Create merchandise product error:', error);
    const message = error instanceof Error ? error.message : String(error);
    return { error: message || 'Failed to create merchandise product.' };
  }
}

/**
 * Server Action: Update Store Marketing Copy, Campaigns & IIEST Shibpur Delivery Rules (Admin Only)
 */
export async function updateMarketingConfigAction(input: StoreMarketingState) {
  try {
    const admin = await requireAdmin();
    const normalized = normalizeStoreMarketingState(input);
    const { updatedAt: _omitUpdatedAt, ...configPayload } = normalized;
    void _omitUpdatedAt;

    await prisma.storeMarketingConfig.upsert({
      where: { id: 'default' },
      update: {
        config: configPayload as unknown as object,
        updatedBy: admin.email || admin.id,
      },
      create: {
        id: 'default',
        config: configPayload as unknown as object,
        updatedBy: admin.email || admin.id,
      },
    });

    try {
      revalidatePath('/', 'layout');
      revalidatePath('/');
      revalidatePath('/cart');
      revalidatePath('/checkout');
      revalidatePath('/custom-poster');
      revalidatePath('/merchandise');
      revalidatePath('/shipping-policy');
      revalidatePath('/admin/marketing');
    } catch {
      // Safe fallback outside Next.js request lifecycle
    }

    return {
      success: true,
      config: normalized,
      message: 'Marketing copy & campus delivery settings updated successfully.',
    };
  } catch (error: unknown) {
    console.error('Update marketing config error:', error);
    const message = error instanceof Error ? error.message : String(error);
    return { error: message || 'Failed to update marketing configuration.' };
  }
}
