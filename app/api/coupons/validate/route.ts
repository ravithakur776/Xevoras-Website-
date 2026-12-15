import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { evaluateCoupon, normalizeCouponCode } from '@/lib/utils/coupon';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const code = normalizeCouponCode(body?.code);
    const subtotalPaise = Number(body?.subtotalPaise) || 0;

    if (!code) {
      return NextResponse.json(
        { valid: false, error: 'Please enter a coupon code.' },
        { status: 400 }
      );
    }

    const coupon = await prisma.coupon.findUnique({
      where: { code },
    });

    const result = evaluateCoupon(coupon, subtotalPaise);

    if (!result.valid) {
      return NextResponse.json(
        { valid: false, error: result.error || 'Invalid coupon code.' },
        { status: coupon ? 400 : 404 }
      );
    }

    return NextResponse.json({
      valid: true,
      code: result.code,
      label: result.label,
      discountPaise: result.discountPaise,
      finalTotalPaise: result.finalTotalPaise,
      message: result.message,
      coupon: {
        id: coupon!.id,
        code: coupon!.code,
        discountPercent: coupon!.discountPercent,
        discountFlatPaise: coupon!.discountFlatPaise,
        minOrderPaise: coupon!.minOrderPaise,
        maxDiscountPaise: coupon!.maxDiscountPaise,
      },
    });
  } catch (err: any) {
    console.error('[API /api/coupons/validate] Error:', err);
    return NextResponse.json(
      { valid: false, error: err.message || 'Unable to verify coupon right now.' },
      { status: 500 }
    );
  }
}
