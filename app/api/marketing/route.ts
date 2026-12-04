import { NextResponse } from 'next/server';
import { getStoreMarketingConfig } from '@/lib/marketing-server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const config = await getStoreMarketingConfig();
  return NextResponse.json(config, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
