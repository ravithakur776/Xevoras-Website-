'use client';

import React, { useState, useEffect } from 'react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { formatINR, formatDate } from '@/lib/utils/format';
import {
  Tag,
  Plus,
  Trash2,
  Copy,
  Check,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Percent,
  IndianRupee,
  Sparkles,
  Power,
  Edit2,
  X,
  Database,
} from 'lucide-react';

interface CouponItem {
  id: string;
  code: string;
  discountPercent: number | null;
  discountFlatPaise: number | null;
  minOrderPaise: number;
  maxDiscountPaise: number | null;
  active: boolean;
  expiresAt: string | null;
}

export default function AdminCouponsPage() {
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [storageInfo, setStorageInfo] = useState<{ isPostgres: boolean; isVercel: boolean } | null>(null);

  // Create / Edit Form State
  const [editingCoupon, setEditingCoupon] = useState<CouponItem | null>(null);
  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'percent' | 'flat'>('percent');
  const [discountValue, setDiscountValue] = useState('25');
  const [minOrderRupees, setMinOrderRupees] = useState('0');
  const [maxDiscountRupees, setMaxDiscountRupees] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [active, setActive] = useState(true);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const loadCoupons = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/coupons', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok) {
        setCoupons(data.coupons || []);
        if (data.storage) setStorageInfo(data.storage);
      } else {
        setError(data.error || 'Failed to load coupons.');
      }
    } catch (err: any) {
      setError(err.message || 'Network error while fetching coupons.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCoupons();
  }, []);

  const resetForm = () => {
    setEditingCoupon(null);
    setCode('');
    setDiscountType('percent');
    setDiscountValue('25');
    setMinOrderRupees('0');
    setMaxDiscountRupees('');
    setExpiresAt('');
    setActive(true);
    setError('');
  };

  const applyPreset = (presetCode: string, type: 'percent' | 'flat', val: string, minRupees: string) => {
    setEditingCoupon(null);
    setCode(presetCode);
    setDiscountType(type);
    setDiscountValue(val);
    setMinOrderRupees(minRupees);
    setMaxDiscountRupees('');
    setError('');
  };

  const startEdit = (c: CouponItem) => {
    setEditingCoupon(c);
    setCode(c.code);
    if (c.discountPercent) {
      setDiscountType('percent');
      setDiscountValue(String(c.discountPercent));
    } else {
      setDiscountType('flat');
      setDiscountValue(String(Math.round((c.discountFlatPaise || 0) / 100)));
    }
    setMinOrderRupees(String(Math.round((c.minOrderPaise || 0) / 100)));
    setMaxDiscountRupees(c.maxDiscountPaise ? String(Math.round(c.maxDiscountPaise / 100)) : '');
    setExpiresAt(c.expiresAt ? new Date(c.expiresAt).toISOString().split('T')[0] : '');
    setActive(c.active);
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanCode = code.trim().toUpperCase().replace(/\s+/g, '');
    if (!cleanCode) {
      setError('Please enter a coupon code (e.g. XEVORAS25 or SAVE50).');
      return;
    }

    const numericValue = Number(discountValue);
    if (!numericValue || numericValue <= 0) {
      setError('Please enter a valid discount amount.');
      return;
    }

    setSaving(true);
    try {
      const payload: any = {
        code: cleanCode,
        discountType,
        discountPercent: discountType === 'percent' ? Math.round(numericValue) : undefined,
        discountFlatPaise: discountType === 'flat' ? Math.round(numericValue * 100) : undefined,
        minOrderPaise: Math.max(0, Math.round((Number(minOrderRupees) || 0) * 100)),
        maxDiscountPaise: maxDiscountRupees ? Math.round(Number(maxDiscountRupees) * 100) : null,
        expiresAt: expiresAt || null,
        active,
      };

      if (editingCoupon) {
        payload.id = editingCoupon.id;
      }

      const res = await fetch('/api/admin/coupons', {
        method: editingCoupon ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not save coupon.');
      }

      showToast(
        editingCoupon
          ? `Coupon ${data.coupon.code} updated!`
          : `Coupon ${data.coupon.code} created & active on live checkout!`
      );
      resetForm();
      await loadCoupons();
    } catch (err: any) {
      setError(err.message || 'Error saving coupon.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (c: CouponItem) => {
    try {
      const res = await fetch('/api/admin/coupons', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: c.id, active: !c.active }),
      });
      if (res.ok) {
        setCoupons((prev) =>
          prev.map((item) => (item.id === c.id ? { ...item, active: !c.active } : item))
        );
        showToast(`Coupon ${c.code} ${!c.active ? 'activated' : 'paused'}.`);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (c: CouponItem) => {
    if (!confirm(`Delete coupon "${c.code}" permanently? Customers will no longer be able to use it.`)) {
      return;
    }

    try {
      const res = await fetch(`/api/admin/coupons?id=${encodeURIComponent(c.id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setCoupons((prev) => prev.filter((item) => item.id !== c.id));
        if (editingCoupon?.id === c.id) resetForm();
        showToast(`Coupon ${c.code} deleted.`);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCopy = (c: CouponItem) => {
    navigator.clipboard.writeText(c.code);
    setCopiedId(c.id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <AdminLayout>
      <div className="space-y-8 max-w-6xl mx-auto pb-16 font-sans">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-6 border-b border-white/5 gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase tracking-[0.25em] text-gold font-bold">
                PROMOTIONS &amp; DISCOUNTS
              </span>
              <Tag size={13} className="text-gold" />
            </div>
            <h1 className="font-editorial text-3xl font-bold text-ivory mt-1">
              Coupon Codes &amp; VIP Offers
            </h1>
            <p className="text-xs text-stone mt-1">
              Create custom percentage (25%, 50%) or flat ₹ discount codes that customers can apply directly at checkout.
            </p>
          </div>

          <button
            type="button"
            onClick={loadCoupons}
            className="flex items-center gap-1.5 px-3 py-2 bg-charcoal border border-white/10 hover:border-gold rounded-lg text-xs text-stone hover:text-ivory transition-colors"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Toast Notification */}
        {toast && (
          <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 size={16} className="shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {/* Serverless SQLite Warning on Vercel if Postgres not connected */}
        {storageInfo?.isVercel && !storageInfo?.isPostgres && (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-start gap-3">
            <Database size={16} className="text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-amber-300">
                Cloud Database Note (Vercel Serverless SQLite Mode)
              </p>
              <p className="text-amber-200/80 leading-relaxed">
                Abhi aapki Vercel deployment bina external cloud PostgreSQL ke SQLite par chal rahi hai. Isliye agar aap live site par naya coupon banayein aur wo har customer device par permanent rahe, toh Vercel Settings &rarr; Environment Variables mein ek free cloud PostgreSQL (Neon ya Supabase) ka <code className="text-gold">DATABASE_URL</code> add kar dein.
              </p>
            </div>
          </div>
        )}

        {/* Create / Edit Coupon Card */}
        <div className="p-6 rounded-2xl bg-charcoal border border-white/10 space-y-5 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/5 pb-4">
            <div className="flex items-center gap-2">
              <Sparkles size={16} className="text-gold" />
              <h2 className="font-editorial text-xl font-bold text-ivory">
                {editingCoupon ? `Edit Coupon: ${editingCoupon.code}` : 'Create New Coupon Code'}
              </h2>
            </div>

            {editingCoupon ? (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1 text-xs text-stone hover:text-ivory"
              >
                <X size={14} />
                <span>Cancel Edit</span>
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="text-stone/60 uppercase font-bold text-[10px] mr-1">Quick Presets:</span>
                <button
                  type="button"
                  onClick={() => applyPreset('XEVORAS25', 'percent', '25', '0')}
                  className="px-2.5 py-1 rounded-md bg-obsidian border border-white/10 hover:border-gold text-gold font-bold transition-colors"
                >
                  25% OFF
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('RARE50', 'percent', '50', '0')}
                  className="px-2.5 py-1 rounded-md bg-obsidian border border-white/10 hover:border-gold text-gold font-bold transition-colors"
                >
                  50% OFF
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('VIP15', 'percent', '15', '500')}
                  className="px-2.5 py-1 rounded-md bg-obsidian border border-white/10 hover:border-gold text-stone hover:text-ivory transition-colors"
                >
                  15% OFF
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('FLAT300', 'flat', '300', '999')}
                  className="px-2.5 py-1 rounded-md bg-obsidian border border-white/10 hover:border-gold text-stone hover:text-ivory transition-colors"
                >
                  ₹300 Flat OFF
                </button>
              </div>
            )}
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 text-xs">
            {/* Code */}
            <div className="lg:col-span-2">
              <label className="block text-[10px] uppercase font-bold text-stone mb-1.5">
                Coupon Code *
              </label>
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s+/g, ''))}
                placeholder="e.g. XEVORAS25 or RARE50"
                className="w-full bg-obsidian border border-white/10 rounded-lg px-3 py-2.5 text-ivory font-mono uppercase tracking-wider focus:outline-none focus:border-gold"
              />
            </div>

            {/* Discount Type */}
            <div>
              <label className="block text-[10px] uppercase font-bold text-stone mb-1.5">
                Discount Type *
              </label>
              <select
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as 'percent' | 'flat')}
                className="w-full bg-obsidian border border-white/10 rounded-lg px-3 py-2.5 text-ivory focus:outline-none focus:border-gold"
              >
                <option value="percent">Percentage (%)</option>
                <option value="flat">Flat Amount (₹)</option>
              </select>
            </div>

            {/* Discount Value */}
            <div>
              <label className="block text-[10px] uppercase font-bold text-stone mb-1.5">
                {discountType === 'percent' ? 'Discount % (1–95) *' : 'Discount ₹ *'}
              </label>
              <div className="relative">
                {discountType === 'percent' ? (
                  <Percent size={13} className="absolute right-3 top-3 text-gold" />
                ) : (
                  <IndianRupee size={13} className="absolute left-3 top-3 text-gold" />
                )}
                <input
                  type="number"
                  required
                  min={1}
                  max={discountType === 'percent' ? 95 : 100000}
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  className={`w-full bg-obsidian border border-white/10 rounded-lg py-2.5 text-ivory font-mono focus:outline-none focus:border-gold ${
                    discountType === 'flat' ? 'pl-8 pr-3' : 'pl-3 pr-8'
                  }`}
                />
              </div>
            </div>

            {/* Min Order */}
            <div>
              <label className="block text-[10px] uppercase font-bold text-stone mb-1.5">
                Min Order (₹)
              </label>
              <input
                type="number"
                min={0}
                value={minOrderRupees}
                onChange={(e) => setMinOrderRupees(e.target.value)}
                placeholder="0 (No minimum)"
                className="w-full bg-obsidian border border-white/10 rounded-lg px-3 py-2.5 text-ivory font-mono focus:outline-none focus:border-gold"
              />
            </div>

            {/* Max Discount Cap */}
            <div>
              <label className="block text-[10px] uppercase font-bold text-stone mb-1.5">
                Max Cap (₹ Optional)
              </label>
              <input
                type="number"
                min={0}
                value={maxDiscountRupees}
                onChange={(e) => setMaxDiscountRupees(e.target.value)}
                placeholder="Unlimited"
                className="w-full bg-obsidian border border-white/10 rounded-lg px-3 py-2.5 text-ivory font-mono focus:outline-none focus:border-gold"
              />
            </div>

            {/* Expiry + Active + Submit Row */}
            <div className="sm:col-span-2 lg:col-span-2">
              <label className="block text-[10px] uppercase font-bold text-stone mb-1.5">
                Expiry Date (Optional)
              </label>
              <input
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className="w-full bg-obsidian border border-white/10 rounded-lg px-3 py-2.5 text-ivory font-mono focus:outline-none focus:border-gold"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-2 flex items-end pb-1">
              <label className="flex items-center gap-2.5 cursor-pointer select-none p-2.5 rounded-lg bg-obsidian border border-white/10 w-full">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="accent-gold w-4 h-4"
                />
                <span className="text-ivory font-semibold">Active immediately on checkout</span>
              </label>
            </div>

            <div className="sm:col-span-2 lg:col-span-2 flex items-end">
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 px-5 btn-gold rounded-lg text-xs font-bold uppercase tracking-wider shadow-gold flex items-center justify-center gap-2"
              >
                {saving ? <RefreshCw size={14} className="animate-spin" /> : <Plus size={15} />}
                <span>{editingCoupon ? 'Save Changes' : 'Create Coupon'}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Coupons List Table */}
        <div className="rounded-2xl bg-charcoal border border-white/10 overflow-hidden shadow-2xl">
          <div className="px-6 py-4 border-b border-white/5 flex items-center justify-between">
            <h3 className="font-editorial text-lg font-bold text-ivory">
              All Promotional Codes ({coupons.length})
            </h3>
            <span className="text-[11px] text-stone">
              Active codes work instantly on <span className="text-gold">/checkout</span> &amp; <span className="text-gold">/cart</span>
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-white/10 bg-obsidian/70 text-stone uppercase font-bold tracking-wider text-[10px]">
                  <th className="p-4">Coupon Code</th>
                  <th className="p-4">Discount Offer</th>
                  <th className="p-4">Min Order</th>
                  <th className="p-4">Max Discount</th>
                  <th className="p-4">Expiry</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {coupons.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-10 text-center text-stone/60">
                      {loading ? 'Loading coupons...' : 'No coupon codes created yet. Create your first 25% or 50% coupon above!'}
                    </td>
                  </tr>
                ) : (
                  coupons.map((c) => {
                    const isExpired = c.expiresAt ? new Date(c.expiresAt).getTime() <= Date.now() : false;
                    return (
                      <tr key={c.id} className="hover:bg-white/5 transition-colors">
                        <td className="p-4">
                          <div className="flex items-center gap-2">
                            <span className="px-3 py-1 rounded-lg bg-gold/15 border border-gold/40 text-gold font-mono font-bold tracking-wider text-xs">
                              {c.code}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopy(c)}
                              className="p-1.5 rounded bg-obsidian border border-white/10 text-stone hover:text-gold"
                              title="Copy code"
                            >
                              {copiedId === c.id ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                            </button>
                          </div>
                        </td>

                        <td className="p-4">
                          <span className="font-bold text-ivory text-sm">
                            {c.discountPercent
                              ? `${c.discountPercent}% OFF`
                              : `${formatINR(c.discountFlatPaise || 0)} OFF`}
                          </span>
                        </td>

                        <td className="p-4 font-mono text-stone">
                          {c.minOrderPaise > 0 ? formatINR(c.minOrderPaise) : 'No Minimum'}
                        </td>

                        <td className="p-4 font-mono text-stone">
                          {c.maxDiscountPaise ? formatINR(c.maxDiscountPaise) : 'Unlimited'}
                        </td>

                        <td className="p-4 text-stone">
                          {c.expiresAt ? (
                            <span className={isExpired ? 'text-red-400 font-semibold' : ''}>
                              {formatDate(c.expiresAt)} {isExpired ? '(Expired)' : ''}
                            </span>
                          ) : (
                            'Never Expires'
                          )}
                        </td>

                        <td className="p-4">
                          <button
                            type="button"
                            onClick={() => handleToggleActive(c)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors ${
                              c.active && !isExpired
                                ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40'
                                : 'bg-stone/10 text-stone border-white/10'
                            }`}
                          >
                            <Power size={11} />
                            <span>{isExpired ? 'EXPIRED' : c.active ? 'ACTIVE' : 'PAUSED'}</span>
                          </button>
                        </td>

                        <td className="p-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => startEdit(c)}
                              className="p-1.5 rounded-lg bg-obsidian border border-white/10 hover:border-gold text-stone hover:text-gold transition-colors"
                              title="Edit Coupon"
                            >
                              <Edit2 size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(c)}
                              className="p-1.5 rounded-lg bg-obsidian border border-white/10 hover:border-red-500 text-stone hover:text-red-400 transition-colors"
                              title="Delete Coupon"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
