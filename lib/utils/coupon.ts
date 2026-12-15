import { formatINR } from './format';

export interface CouponRecord {
  id: string;
  code: string;
  discountPercent: number | null;
  discountFlatPaise: number | null;
  minOrderPaise: number;
  maxDiscountPaise: number | null;
  active: boolean;
  expiresAt: Date | string | null;
}

export interface CouponEvaluationResult {
  valid: boolean;
  code: string;
  discountPaise: number;
  finalTotalPaise: number;
  label: string;
  message?: string;
  error?: string;
}

export function normalizeCouponCode(rawCode: string): string {
  return String(rawCode || '').trim().toUpperCase().replace(/\s+/g, '');
}

export function formatCouponLabel(coupon: Pick<CouponRecord, 'discountPercent' | 'discountFlatPaise'>): string {
  if (coupon.discountPercent && coupon.discountPercent > 0) {
    return `${coupon.discountPercent}% OFF`;
  }
  if (coupon.discountFlatPaise && coupon.discountFlatPaise > 0) {
    return `${formatINR(coupon.discountFlatPaise)} OFF`;
  }
  return 'PROMO';
}

/**
 * Evaluates a coupon against an order subtotal (in paise).
 * Ensures discount never exceeds subtotal and respects expiry and min/max bounds.
 */
export function evaluateCoupon(
  coupon: CouponRecord | null | undefined,
  subtotalPaise: number
): CouponEvaluationResult {
  const safeSubtotal = Math.max(0, Math.round(Number(subtotalPaise) || 0));

  if (!coupon) {
    return {
      valid: false,
      code: '',
      discountPaise: 0,
      finalTotalPaise: safeSubtotal,
      label: '',
      error: 'Invalid promotional code. Please check and try again.',
    };
  }

  if (!coupon.active) {
    return {
      valid: false,
      code: coupon.code,
      discountPaise: 0,
      finalTotalPaise: safeSubtotal,
      label: formatCouponLabel(coupon),
      error: `Coupon "${coupon.code}" is currently paused or inactive.`,
    };
  }

  if (coupon.expiresAt) {
    const expiryDate = new Date(coupon.expiresAt);
    if (!isNaN(expiryDate.getTime()) && expiryDate.getTime() <= Date.now()) {
      return {
        valid: false,
        code: coupon.code,
        discountPaise: 0,
        finalTotalPaise: safeSubtotal,
        label: formatCouponLabel(coupon),
        error: `Coupon "${coupon.code}" has expired.`,
      };
    }
  }

  if (coupon.minOrderPaise > 0 && safeSubtotal < coupon.minOrderPaise) {
    return {
      valid: false,
      code: coupon.code,
      discountPaise: 0,
      finalTotalPaise: safeSubtotal,
      label: formatCouponLabel(coupon),
      error: `Minimum bag total of ${formatINR(coupon.minOrderPaise)} required for "${coupon.code}".`,
    };
  }

  let discountPaise = 0;
  if (coupon.discountPercent && coupon.discountPercent > 0) {
    discountPaise = Math.round((safeSubtotal * coupon.discountPercent) / 100);
  } else if (coupon.discountFlatPaise && coupon.discountFlatPaise > 0) {
    discountPaise = coupon.discountFlatPaise;
  }

  if (coupon.maxDiscountPaise && coupon.maxDiscountPaise > 0 && discountPaise > coupon.maxDiscountPaise) {
    discountPaise = coupon.maxDiscountPaise;
  }

  discountPaise = Math.max(0, Math.min(safeSubtotal, discountPaise));

  if (discountPaise === 0) {
    return {
      valid: false,
      code: coupon.code,
      discountPaise: 0,
      finalTotalPaise: safeSubtotal,
      label: formatCouponLabel(coupon),
      error: `Coupon "${coupon.code}" has no applicable discount for this order.`,
    };
  }

  const label = formatCouponLabel(coupon);
  return {
    valid: true,
    code: coupon.code,
    discountPaise,
    finalTotalPaise: Math.max(0, safeSubtotal - discountPaise),
    label,
    message: `Coupon ${coupon.code} applied! ${label} (Saved ${formatINR(discountPaise)}).`,
  };
}
