import { NextResponse } from 'next/server';
import { getMerchandiseCatalog } from '@/lib/merchandise-server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

/**
 * Public read-only endpoint returning active Merchandise (Half Sleeve T-Shirts & Hoodies),
 * their Admin-enabled sizes and Three-Tier prices, plus the shared global Festival Pricing status.
 */
export async function GET() {
  try {
    const data = await getMerchandiseCatalog({
      includeInactive: false,
      includeDisabledSizes: false,
    });

    return NextResponse.json(data, {
      status: 200,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
        Pragma: 'no-cache',
        Expires: '0',
      },
    });
  } catch (error) {
    console.error('Failed to serve /api/merchandise:', error);
    return NextResponse.json(
      { error: 'Failed to load merchandise catalog.' },
      { status: 500 }
    );
  }
}
