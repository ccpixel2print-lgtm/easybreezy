'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useStaffAuth } from '@/context/StaffAuthContext';
import {
  fetchCoupons,
  createCoupon,
  updateCoupon,
  generateCouponCode,
  StaffAuthError,
  type Coupon,
  type CouponPayload,
  type CouponDiscountType,
} from '@/lib/staffApi';

const rupees = (paise: number) =>
  `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

const fmtDate = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' })
    : '—';

const describeDiscount = (c: Coupon) =>
  c.discountType === 'PERCENT' ? `${c.discountValue}% off` : `${rupees(c.discountValue)} off`;

export default function AdminCouponsPage() {
  const { token, logout } = useStaffAuth();

  const [list, setList] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      setList(await fetchCoupons(token));
    } catch (err) {
      if (err instanceof StaffAuthError) return logout();
      setError(err instanceof Error ? err.message : 'Could not load coupons.');
    } finally {
      setLoading(false);
    }
  }, [token, logout]);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleActive(c: Coupon) {
    if (!token) return;
    setActionError(null);
    try {
      await updateCoupon(token, c.id, { active: !c.active });
      await load();
    } catch (err) {
      if (err instanceof StaffAuthError) return logout();
      setActionError(err instanceof Error ? err.message : 'Could not update coupon.');
    }
  }

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink">Coupons</h1>
          <p className="mt-1 text-sm text-ink/60">Create and manage discount codes for checkout.</p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark"
        >
          + Create coupon
        </button>
      </div>

      {actionError && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {actionError}
        </div>
      )}

      <div className="rounded-2xl bg-white shadow-soft ring-1 ring-black/5">
        {loading ? (
          <div className="flex justify-center py-16">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          </div>
        ) : error ? (
          <div className="p-6 text-center">
            <p className="text-sm text-red-700">{error}</p>
            <button onClick={load} className="mt-3 rounded-full bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-dark">
              Retry
            </button>
          </div>
        ) : list.length === 0 ? (
          <p className="py-12 text-center text-sm text-ink/50">No coupons yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-ink/40">
                <tr>
                  <th className="px-5 py-3 font-medium">Code</th>
                  <th className="px-5 py-3 font-medium">Discount</th>
                  <th className="px-5 py-3 font-medium">Min order</th>
                  <th className="px-5 py-3 font-medium">Usage</th>
                  <th className="px-5 py-3 font-medium">Valid</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5">
                {list.map((c) => (
                  <tr key={c.id} className="hover:bg-cloud/50">
                    <td className="px-5 py-3 font-mono font-semibold text-ink">{c.code}</td>
                    <td className="px-5 py-3 text-ink/80">{describeDiscount(c)}</td>
                    <td className="px-5 py-3 text-ink/70">{c.minOrderValue > 0 ? rupees(c.minOrderValue) : '—'}</td>
                    <td className="px-5 py-3 text-ink/70">
                      {c.totalUses}
                      {c.maxTotalUses != null ? ` / ${c.maxTotalUses}` : ''} used
                      {c.maxUsesPerCustomer != null && (
                        <span className="block text-xs text-ink/50">{c.maxUsesPerCustomer} per customer</span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-xs text-ink/70">
                      {fmtDate(c.startsAt)} → {fmtDate(c.endsAt)}
                    </td>
                    <td className="px-5 py-3">
                      <span className={`text-xs font-semibold ${c.active ? 'text-green-600' : 'text-red-500'}`}>
                        {c.active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end">
                        <button
                          onClick={() => toggleActive(c)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                            c.active ? 'text-red-600 hover:bg-red-50' : 'text-green-600 hover:bg-green-50'
                          }`}
                        >
                          {c.active ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showCreate && (
        <CreateCouponModal
          onClose={() => setShowCreate(false)}
          onGenerate={async () => {
            if (!token) return '';
            return (await generateCouponCode(token)).code;
          }}
          onCreate={async (payload) => {
            if (!token) return;
            await createCoupon(token, payload); // errors bubble to modal
            await load();
          }}
        />
      )}
    </div>
  );
}

interface CouponForm {
  code: string;
  discountType: CouponDiscountType;
  discountValue: string; // rupees if FLAT, percent if PERCENT
  minOrderValue: string; // rupees
  maxTotalUses: string;
  maxUsesPerCustomer: string;
  startsAt: string; // yyyy-mm-dd
  endsAt: string; // yyyy-mm-dd
  active: boolean;
}

const EMPTY_FORM: CouponForm = {
  code: '',
  discountType: 'PERCENT',
  discountValue: '',
  minOrderValue: '',
  maxTotalUses: '',
  maxUsesPerCustomer: '',
  startsAt: '',
  endsAt: '',
  active: true,
};

const toPaise = (rupeeStr: string) => Math.round(parseFloat(rupeeStr) * 100);

/** yyyy-mm-dd → ISO at the start (or end) of that day in IST. */
const istDate = (d: string, endOfDay: boolean) => `${d}T${endOfDay ? '23:59:59' : '00:00:00'}+05:30`;

function CreateCouponModal({
  onClose,
  onCreate,
  onGenerate,
}: {
  onClose: () => void;
  onCreate: (p: CouponPayload) => Promise<void>;
  onGenerate: () => Promise<string>;
}) {
  const [form, setForm] = useState<CouponForm>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set =
    (k: keyof CouponForm) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [k]: e.target.value }));

  async function generate() {
    setError(null);
    setGenerating(true);
    try {
      const code = await onGenerate();
      setForm((f) => ({ ...f, code }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate a code.');
    } finally {
      setGenerating(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const code = form.code.trim().toUpperCase();
    if (!code) return setError('Code is required (or use Auto-generate).');

    const value = parseFloat(form.discountValue);
    if (!Number.isFinite(value) || value <= 0) return setError('Enter a discount value greater than 0.');
    if (form.discountType === 'PERCENT' && (!Number.isInteger(value) || value > 100)) {
      return setError('A percent discount must be a whole number from 1 to 100.');
    }

    const payload: CouponPayload = {
      code,
      discountType: form.discountType,
      discountValue: form.discountType === 'FLAT' ? toPaise(form.discountValue) : value,
      active: form.active,
    };

    if (form.minOrderValue.trim()) {
      const min = parseFloat(form.minOrderValue);
      if (!Number.isFinite(min) || min < 0) return setError('Minimum order must be 0 or more.');
      payload.minOrderValue = toPaise(form.minOrderValue);
    }
    if (form.maxTotalUses.trim()) {
      const n = Number(form.maxTotalUses);
      if (!Number.isInteger(n) || n < 1) return setError('Max total uses must be a whole number of at least 1.');
      payload.maxTotalUses = n;
    }
    if (form.maxUsesPerCustomer.trim()) {
      const n = Number(form.maxUsesPerCustomer);
      if (!Number.isInteger(n) || n < 1) return setError('Max uses per customer must be a whole number of at least 1.');
      payload.maxUsesPerCustomer = n;
    }
    if (form.startsAt) payload.startsAt = istDate(form.startsAt, false);
    if (form.endsAt) payload.endsAt = istDate(form.endsAt, true);
    if (form.startsAt && form.endsAt && form.endsAt < form.startsAt) {
      return setError('End date must be on or after the start date.');
    }

    setSubmitting(true);
    try {
      await onCreate(payload);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create coupon.');
      setSubmitting(false);
    }
  }

  return (
    <Modal title="Create coupon" onClose={onClose}>
      {error && <ErrorBox msg={error} />}
      <form onSubmit={submit} className="mt-3 space-y-3">
        <div>
          <label className="mb-1 block text-sm font-medium text-ink">Code</label>
          <div className="flex gap-2">
            <input
              value={form.code}
              onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
              placeholder="e.g. WELCOME10"
              autoFocus
              className="min-w-0 flex-1 rounded-lg border border-gray-200 px-3 py-2.5 font-mono text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
            />
            <button
              type="button"
              onClick={generate}
              disabled={generating}
              className="rounded-lg border border-brand px-4 py-2.5 text-sm font-semibold text-brand hover:bg-brand-tint disabled:opacity-60"
            >
              {generating ? 'Generating…' : 'Auto-generate'}
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-ink">Discount type</label>
            <select
              value={form.discountType}
              onChange={set('discountType')}
              className="w-full rounded-lg border border-gray-200 px-3 py-2.5 text-sm text-ink outline-none focus:border-brand"
            >
              <option value="PERCENT">Percent (%)</option>
              <option value="FLAT">Flat amount (₹)</option>
            </select>
          </div>
          <Input
            label={form.discountType === 'PERCENT' ? 'Discount (%)' : 'Discount (₹)'}
            inputMode="decimal"
            value={form.discountValue}
            onChange={set('discountValue')}
          />
          <Input label="Min order (₹, optional)" inputMode="decimal" value={form.minOrderValue} onChange={set('minOrderValue')} />
          <Input label="Max total uses (optional)" inputMode="numeric" value={form.maxTotalUses} onChange={set('maxTotalUses')} />
          <Input
            label="Max uses per customer (optional)"
            inputMode="numeric"
            value={form.maxUsesPerCustomer}
            onChange={set('maxUsesPerCustomer')}
          />
          <div />
          <Input label="Starts on (optional)" type="date" value={form.startsAt} onChange={set('startsAt')} />
          <Input label="Ends on (optional)" type="date" value={form.endsAt} onChange={set('endsAt')} />
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            checked={form.active}
            onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
            className="h-4 w-4 rounded border-gray-300 accent-brand"
          />
          Active
        </label>

        <ModalActions submitting={submitting} onClose={onClose} label="Create" />
      </form>
    </Modal>
  );
}

/* ---- small shared UI bits (same patterns as the staff page) ---- */
function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <h3 className="text-lg font-bold text-ink">{title}</h3>
        {children}
      </div>
    </div>
  );
}
function Input({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-ink">{label}</label>
      <input
        {...props}
        className="w-full rounded-lg border border-gray-200 px-3 py-2.5 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
      />
    </div>
  );
}
function ErrorBox({ msg }: { msg: string }) {
  return <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">{msg}</div>;
}
function ModalActions({ submitting, onClose, label }: { submitting: boolean; onClose: () => void; label: string }) {
  return (
    <div className="mt-5 flex justify-end gap-2">
      <button type="button" onClick={onClose} className="rounded-full px-5 py-2.5 text-sm font-semibold text-ink/60 hover:text-ink">
        Cancel
      </button>
      <button
        type="submit"
        disabled={submitting}
        className="rounded-full bg-brand px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
      >
        {submitting ? 'Saving…' : label}
      </button>
    </div>
  );
}
