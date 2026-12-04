import { Suspense } from 'react';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import MerchandiseStudio from '@/components/MerchandiseStudio';
import { getMerchandiseCatalog } from '@/lib/merchandise-server';
import { getStoreMarketingConfig } from '@/lib/marketing-server';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'T-Shirts & Hoodies | Custom Apparel Studio — Hellfire Prints',
  description:
    'Design custom plain black Half Sleeve T-Shirts and Pullover Hoodies with independent Front and Back artwork uploads at Hellfire Prints.',
};

export default async function MerchandisePage() {
  const [{ products, pricingConfig }, marketingConfig] = await Promise.all([
    getMerchandiseCatalog({
      includeInactive: false,
      includeDisabledSizes: false,
    }),
    getStoreMarketingConfig(),
  ]);

  return (
    <div className="min-h-screen bg-[#09090D] text-[#F5F5F5] flex flex-col font-sans selection:bg-violet-600 selection:text-white overflow-x-hidden">
      <Navbar />
      <main className="flex-1">
        <Suspense
          fallback={
            <div className="py-24 text-center text-xs font-black uppercase tracking-widest text-violet-300">
              Loading Apparel Studio...
            </div>
          }
        >
          <MerchandiseStudio
            initialProducts={products}
            initialPricingConfig={pricingConfig}
            marketingConfig={marketingConfig}
          />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
