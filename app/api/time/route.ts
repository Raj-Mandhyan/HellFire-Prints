import { NextResponse } from 'next/server';
import { formatDateInIST } from '@/lib/pricing';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

/**
 * Authoritative Server Time Endpoint for HellFire Prints.
 */
export async function GET() {
  const now = new Date();

  return NextResponse.json(
    {
      serverTimeUtc: now.toISOString(),
      serverTimestampMs: now.getTime(),
      serverTimeIst: formatDateInIST(now),
      timezone: 'Asia/Kolkata',
      utcOffset: '+05:30',
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
        Pragma: 'no-cache',
        Expires: '0',
      },
    }
  );
}
