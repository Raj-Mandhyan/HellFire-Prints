import { NextResponse, NextRequest } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { calculateCartTotal } from '@/lib/discounts';
import { MINIMUM_ORDER_VALUE } from '@/lib/pricing';
import { initiatePaymentAction, placeCodOrderAction } from '@/app/actions/order';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'You must be logged in to create an order.' }, { status: 401 });
    }

    let body: Record<string, unknown> = {};
    try {
      body = await req.json();
    } catch {
      // Empty or no JSON body provided
    }

    // Security: Reject any client attempt to supply or manipulate statuses or pricing fields
    const forbiddenFields = [
      'paymentStatus',
      'orderStatus',
      'price',
      'unitPrice',
      'subtotal',
      'total',
      'discount',
      'amount',
      'isFestivalPricingActive',
      'festivalDiscount',
    ];
    for (const field of forbiddenFields) {
      if (field in body && body[field] !== undefined) {
        return NextResponse.json(
          { error: `Direct manipulation of "${field}" is not permitted.` },
          { status: 400 }
        );
      }
    }

    // Validate paymentMethod server-side
    const paymentMethod = body.paymentMethod !== undefined ? String(body.paymentMethod) : 'RAZORPAY';
    if (paymentMethod !== 'RAZORPAY' && paymentMethod !== 'COD') {
      return NextResponse.json(
        { error: 'Invalid payment method. Allowed values are RAZORPAY or COD.' },
        { status: 400 }
      );
    }

    const cart = await prisma.cart.findUnique({
      where: { userId: user.id },
      include: { items: true },
    });

    if (!cart || !cart.items.length) {
      return NextResponse.json({ error: 'Your cart is empty. Please add items to checkout.' }, { status: 400 });
    }

    // Authoritative Server-side Minimum Order Validation (₹50)
    // Server recalculates the total from trusted product prices, sizes, and quantities
    const breakdown = await calculateCartTotal(cart.id);
    const payableMerchandiseTotal = Math.max(0, breakdown.subtotal - breakdown.totalDiscount);

    if (payableMerchandiseTotal < MINIMUM_ORDER_VALUE || breakdown.total < MINIMUM_ORDER_VALUE) {
      const shortfall = MINIMUM_ORDER_VALUE - payableMerchandiseTotal;
      const formattedShortfall = shortfall % 1 === 0 ? shortfall.toFixed(0) : shortfall.toFixed(2);
      return NextResponse.json(
        {
          error: `Minimum order value is ₹${MINIMUM_ORDER_VALUE}. Add ₹${formattedShortfall} more to place your order.`,
          minimumOrderValue: MINIMUM_ORDER_VALUE,
          currentTotal: breakdown.total,
          shortfall: Number(formattedShortfall),
        },
        { status: 400 }
      );
    }

    const res = paymentMethod === 'COD'
      ? await placeCodOrderAction({ ...body, paymentMethod: 'COD' })
      : await initiatePaymentAction({ ...body, paymentMethod: 'RAZORPAY' });

    if (res.error) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }

    return NextResponse.json(res, { status: 201 });
  } catch (error) {
    console.error('Order creation API error:', error);
    return NextResponse.json({ error: 'Failed to create order.' }, { status: 500 });
  }
}

export async function PATCH() {
  return NextResponse.json(
    { error: 'Forbidden: Order and payment statuses cannot be modified through this endpoint.' },
    { status: 403 }
  );
}

export async function PUT() {
  return NextResponse.json(
    { error: 'Forbidden: Order and payment statuses cannot be modified through this endpoint.' },
    { status: 403 }
  );
}
