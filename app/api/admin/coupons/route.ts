import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { getAdminSessionFromRequest } from '@/lib/auth/session';
import { normalizeCouponCode } from '@/lib/utils/coupon';

function getStorageInfo() {
  const dbUrl = process.env.DATABASE_URL || '';
  const isPostgres = dbUrl.startsWith('postgres://') || dbUrl.startsWith('postgresql://');
  const isVercel = Boolean(process.env.VERCEL);
  return { isPostgres, isVercel };
}

export async function GET(req: NextRequest) {
  try {
    const session = await getAdminSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Admin session required' }, { status: 401 });
    }

    const coupons = await prisma.coupon.findMany({
      orderBy: [{ active: 'desc' }, { code: 'asc' }],
    });

    return NextResponse.json({
      coupons,
      storage: getStorageInfo(),
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to fetch coupons' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getAdminSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Admin session required' }, { status: 401 });
    }

    const body = await req.json();
    const code = normalizeCouponCode(body.code);

    if (!code || !/^[A-Z0-9_-]{3,24}$/.test(code)) {
      return NextResponse.json(
        { error: 'Coupon code must be 3–24 characters (letters, numbers, - or _ only).' },
        { status: 400 }
      );
    }

    const existing = await prisma.coupon.findUnique({ where: { code } });
    if (existing) {
      return NextResponse.json(
        { error: `Coupon code "${code}" already exists. Edit or delete it instead.` },
        { status: 409 }
      );
    }

    const discountType = body.discountType === 'flat' ? 'flat' : 'percent';
    let discountPercent: number | null = null;
    let discountFlatPaise: number | null = null;

    if (discountType === 'percent') {
      const pct = Math.round(Number(body.discountPercent));
      if (!pct || pct < 1 || pct > 95) {
        return NextResponse.json(
          { error: 'Percentage discount must be between 1% and 95%.' },
          { status: 400 }
        );
      }
      discountPercent = pct;
    } else {
      const flatPaise = Math.round(Number(body.discountFlatPaise));
      if (!flatPaise || flatPaise < 100) {
        return NextResponse.json(
          { error: 'Flat discount must be at least ₹1.' },
          { status: 400 }
        );
      }
      discountFlatPaise = flatPaise;
    }

    const minOrderPaise = Math.max(0, Math.round(Number(body.minOrderPaise) || 0));
    const rawMax = body.maxDiscountPaise ? Math.round(Number(body.maxDiscountPaise)) : null;
    const maxDiscountPaise = rawMax && rawMax > 0 ? rawMax : null;
    const expiresAt = body.expiresAt ? new Date(body.expiresAt) : null;

    if (expiresAt && isNaN(expiresAt.getTime())) {
      return NextResponse.json({ error: 'Invalid expiry date.' }, { status: 400 });
    }

    const coupon = await prisma.coupon.create({
      data: {
        code,
        discountPercent,
        discountFlatPaise,
        minOrderPaise,
        maxDiscountPaise,
        active: body.active !== false,
        expiresAt,
      },
    });

    await prisma.auditLog.create({
      data: {
        action: 'COUPON_CREATED',
        entityType: 'Coupon',
        entityId: coupon.id,
        metadataJson: JSON.stringify({ code: coupon.code, discountPercent, discountFlatPaise }),
      },
    }).catch(() => {});

    return NextResponse.json({ success: true, coupon }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to create coupon' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getAdminSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Admin session required' }, { status: 401 });
    }

    const body = await req.json();
    const { id } = body;

    if (!id) {
      return NextResponse.json({ error: 'Coupon ID is required.' }, { status: 400 });
    }

    const existing = await prisma.coupon.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Coupon not found.' }, { status: 404 });
    }

    const updateData: any = {};

    if (typeof body.active === 'boolean') {
      updateData.active = body.active;
    }

    if (body.code !== undefined) {
      const normalized = normalizeCouponCode(body.code);
      if (!normalized || !/^[A-Z0-9_-]{3,24}$/.test(normalized)) {
        return NextResponse.json(
          { error: 'Coupon code must be 3–24 characters (letters, numbers, - or _).' },
          { status: 400 }
        );
      }
      if (normalized !== existing.code) {
        const collision = await prisma.coupon.findUnique({ where: { code: normalized } });
        if (collision) {
          return NextResponse.json({ error: `Coupon "${normalized}" already exists.` }, { status: 409 });
        }
      }
      updateData.code = normalized;
    }

    if (body.discountType === 'percent' && body.discountPercent !== undefined) {
      const pct = Math.round(Number(body.discountPercent));
      if (!pct || pct < 1 || pct > 95) {
        return NextResponse.json({ error: 'Percentage discount must be between 1% and 95%.' }, { status: 400 });
      }
      updateData.discountPercent = pct;
      updateData.discountFlatPaise = null;
    } else if (body.discountType === 'flat' && body.discountFlatPaise !== undefined) {
      const flat = Math.round(Number(body.discountFlatPaise));
      if (!flat || flat < 100) {
        return NextResponse.json({ error: 'Flat discount must be at least ₹1.' }, { status: 400 });
      }
      updateData.discountFlatPaise = flat;
      updateData.discountPercent = null;
    }

    if (body.minOrderPaise !== undefined) {
      updateData.minOrderPaise = Math.max(0, Math.round(Number(body.minOrderPaise) || 0));
    }

    if (body.maxDiscountPaise !== undefined) {
      const rawMax = body.maxDiscountPaise ? Math.round(Number(body.maxDiscountPaise)) : null;
      updateData.maxDiscountPaise = rawMax && rawMax > 0 ? rawMax : null;
    }

    if (body.expiresAt !== undefined) {
      updateData.expiresAt = body.expiresAt ? new Date(body.expiresAt) : null;
    }

    const updated = await prisma.coupon.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json({ success: true, coupon: updated });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to update coupon' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getAdminSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Admin session required' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    let id = searchParams.get('id');

    if (!id) {
      const body = await req.json().catch(() => ({}));
      id = body?.id;
    }

    if (!id) {
      return NextResponse.json({ error: 'Coupon ID is required.' }, { status: 400 });
    }

    await prisma.coupon.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to delete coupon' }, { status: 500 });
  }
}
