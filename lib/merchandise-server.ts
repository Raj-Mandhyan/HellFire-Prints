import prisma from './prisma';
import { getStorePricingConfig } from './pricing-server';
import {
  GARMENT_SIZE_CODES,
  GarmentSizeCode,
  GarmentType,
  MerchandiseProductDTO,
} from './merchandise';
import { StorePricingState } from './pricing';

/**
 * Fetches Merchandise products (Half Sleeve T-Shirts & Hoodies) with ordered sizes
 * and the shared global StorePricingConfig from Neon PostgreSQL.
 */
export async function getMerchandiseCatalog(options?: {
  includeInactive?: boolean;
  includeDisabledSizes?: boolean;
}): Promise<{
  products: MerchandiseProductDTO[];
  pricingConfig: StorePricingState;
}> {
  const includeInactive = Boolean(options?.includeInactive);
  const includeDisabledSizes = Boolean(options?.includeDisabledSizes);

  const [dbProducts, pricingConfig] = await Promise.all([
    prisma.merchandiseProduct.findMany({
      where: includeInactive ? undefined : { active: true },
      include: {
        sizes: {
          where: includeDisabledSizes ? undefined : { enabled: true },
          orderBy: { sortOrder: 'asc' },
        },
      },
      orderBy: [{ type: 'asc' }, { createdAt: 'asc' }],
    }),
    getStorePricingConfig(),
  ]);

  const products: MerchandiseProductDTO[] = dbProducts.map((p) => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    type: p.type as GarmentType,
    description: p.description,
    color: p.color,
    frontMockupUrl: p.frontMockupUrl,
    backMockupUrl: p.backMockupUrl,
    active: p.active,
    sizes: [...p.sizes]
      .sort(
        (a, b) =>
          GARMENT_SIZE_CODES.indexOf(a.sizeCode as GarmentSizeCode) -
          GARMENT_SIZE_CODES.indexOf(b.sizeCode as GarmentSizeCode)
      )
      .map((s) => ({
        id: s.id,
        sizeCode: s.sizeCode as GarmentSizeCode,
        sortOrder: s.sortOrder,
        enabled: s.enabled,
        retailMrp: s.retailMrp,
        baseSellingPrice: s.baseSellingPrice,
        festivalSellingPrice: s.festivalSellingPrice,
        stock: s.stock,
      })),
  }));

  return { products, pricingConfig };
}

/**
 * Fetches all orders that include at least one Custom Merchandise item for Admin Merchandise Management.
 */
export async function getMerchandiseOrders() {
  const orders = await prisma.order.findMany({
    where: {
      items: {
        some: {
          customMerchandiseId: { not: null },
        },
      },
    },
    include: {
      user: {
        select: { id: true, name: true, email: true },
      },
      items: {
        where: {
          customMerchandiseId: { not: null },
        },
        include: {
          customMerchandise: {
            include: {
              merchandise: {
                select: { name: true, type: true, frontMockupUrl: true, backMockupUrl: true },
              },
            },
          },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return orders;
}
