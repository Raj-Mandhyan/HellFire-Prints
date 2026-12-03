import { requireAdmin } from '@/lib/auth';
import { getMerchandiseCatalog, getMerchandiseOrders } from '@/lib/merchandise-server';
import AdminMerchandiseManager, {
  AdminMerchandiseOrder,
} from '@/components/AdminMerchandiseManager';

export const dynamic = 'force-dynamic';

export default async function AdminMerchandisePage() {
  await requireAdmin();

  const [{ products, pricingConfig }, rawOrders] = await Promise.all([
    getMerchandiseCatalog({ includeInactive: true, includeDisabledSizes: true }),
    getMerchandiseOrders(),
  ]);

  const serializedOrders: AdminMerchandiseOrder[] = rawOrders.map((o) => ({
    id: o.id,
    orderNumber: o.orderNumber,
    createdAt: o.createdAt.toISOString(),
    total: o.total,
    orderStatus: o.orderStatus,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    customerName: o.user?.name || 'Customer',
    customerEmail: o.user?.email || '',
    items: o.items.map((item) => ({
      id: item.id,
      quantity: item.quantity,
      price: item.price,
      retailMrp: item.retailMrp,
      baseSellingPrice: item.baseSellingPrice,
      festivalSellingPrice: item.festivalSellingPrice,
      festivalPricingActive: item.festivalPricingActive,
      customMerchandise: item.customMerchandise
        ? {
            id: item.customMerchandise.id,
            garmentType: item.customMerchandise.productType,
            sizeCode: item.customMerchandise.sizeCode,
            color: item.customMerchandise.color,
            frontDesignUrl: item.customMerchandise.frontDesignUrl,
            backDesignUrl: item.customMerchandise.backDesignUrl,
            frontPreviewUrl: item.customMerchandise.frontPreviewUrl,
            backPreviewUrl: item.customMerchandise.backPreviewUrl,
            merchandise: item.customMerchandise.merchandise,
          }
        : null,
    })),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black uppercase tracking-tight text-white">
          MERCHANDISE <span className="text-[#C1121F]">MANAGEMENT</span>
        </h1>
        <p className="text-neutral-400 mt-1 text-xs font-medium">
          Manage customizable plain Black Half Sleeve T-Shirts &amp; Hoodies, upload Front/Back mockups, configure S–XXXL Three-Tier pricing &amp; stock, and download customer artwork.
        </p>
      </div>

      <AdminMerchandiseManager
        initialProducts={products}
        pricingConfig={pricingConfig}
        orders={serializedOrders}
      />
    </div>
  );
}
