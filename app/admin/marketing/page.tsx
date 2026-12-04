import { requireAdmin } from '@/lib/auth';
import { getStoreMarketingConfig } from '@/lib/marketing-server';
import AdminMarketingManager from '@/components/AdminMarketingManager';

export const dynamic = 'force-dynamic';

export default async function AdminMarketingPage() {
  await requireAdmin();
  const marketingConfig = await getStoreMarketingConfig();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black uppercase tracking-tight text-white">
          MARKETING &amp; <span className="text-[#C1121F]">DELIVERY COPY</span>
        </h1>
        <p className="text-neutral-400 mt-1 text-xs font-medium">
          Configure affordability claims, the KitKat-inspired campaign, Hellfire Family appreciation copy, section taglines, and IIEST Shibpur campus delivery rules.
        </p>
      </div>

      <AdminMarketingManager initialConfig={marketingConfig} />
    </div>
  );
}
