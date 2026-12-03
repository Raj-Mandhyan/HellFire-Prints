import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { getStorePricingConfig } from '@/lib/pricing-server';
import AdminPricingManager from '@/components/AdminPricingManager';

export const dynamic = 'force-dynamic';

export default async function AdminPricingPage() {
  await requireAdmin();

  const [pricingConfig, products] = await Promise.all([
    getStorePricingConfig(),
    prisma.product.findMany({
      select: {
        id: true,
        title: true,
        SKU: true,
        MRP: true,
        price: true,
        festivalPrice: true,
        category: {
          select: { name: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const productSummaries = products.map((p) => ({
    id: p.id,
    title: p.title,
    SKU: p.SKU,
    MRP: p.MRP,
    price: p.price,
    festivalPrice: p.festivalPrice,
    categoryName: p.category?.name || 'Uncategorized',
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black uppercase tracking-tight text-white">
          PRICING <span className="text-[#C1121F]">MANAGEMENT</span>
        </h1>
        <p className="text-neutral-400 mt-1 text-xs font-medium">
          Manage Retail MRP, Base Selling Price, and Festival Selling Price across poster sizes and control Festival Pricing activation.
        </p>
      </div>

      <AdminPricingManager initialConfig={pricingConfig} products={productSummaries} />
    </div>
  );
}
