import { NextResponse } from 'next/server';
import { getStorePricingConfig } from '@/lib/pricing-server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

/**
 * Public read-only endpoint returning the authoritative StorePricingConfig from PostgreSQL.
 * Clients use this to display consistent Retail MRP, Base Selling Price, and Festival Selling Price
 * according to the administrator's explicit Festival Pricing toggle.
 */
export async function GET() {
  try {
    const config = await getStorePricingConfig();
    return NextResponse.json(config, {
      status: 200,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
        Pragma: 'no-cache',
        Expires: '0',
      },
    });
  } catch (error) {
    console.error('Failed to serve /api/pricing:', error);
    return NextResponse.json(
      { error: 'Failed to retrieve pricing configuration.' },
      { status: 500 }
    );
  }
}
