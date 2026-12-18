import type { Service } from '@/data/services';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

// Raw shape returned by the backend
interface ApiService {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  longDescription: string | null;
  imageUrl: string | null;
  imageAlt: string | null;
  hasSubServices: boolean;
  startingPrice: number | null; // paise
  category: { name: string } | null;
}

// paise -> rupees
const toRupees = (paise: number | null | undefined) =>
  paise ? Math.round(paise / 100) : 0;

// Transform API service -> the Service shape the UI components expect
function mapService(api: ApiService): Service {
  return {
    id: api.id,
    slug: api.slug,
    name: api.name,
    description: api.description ?? '',
    longDescription: api.longDescription ?? undefined,
    startingPrice: toRupees(api.startingPrice),
    category: (api.category?.name ?? 'Home Care') as Service['category'],
    image: api.imageUrl ?? '/images/placeholder.webp',
    imageAlt: api.imageAlt ?? api.name,
    hasSubServices: api.hasSubServices,
  };
}

export async function fetchServices(): Promise<Service[]> {
  try {
    const res = await fetch(`${API_URL}/catalog/services`, {
      // revalidate every 60s so DB changes show up without a rebuild
      next: { revalidate: 60 },
    });
    if (!res.ok) throw new Error(`API error: ${res.status}`);
    const data: ApiService[] = await res.json();
    return data.map(mapService);
  } catch (err) {
    console.error('fetchServices failed, falling back to static data:', err);
    // graceful fallback so the site never breaks if the API is down
    const { services } = await import('@/data/services');
    return services;
  }
}

import type { SubService } from '@/data/services';

interface ApiSubService {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  imageAlt: string | null;
  basePrice: number | null;
  originalPrice: number | null;
  durationLabel: string | null;
}

interface ApiServiceDetail extends ApiService {
  subServices: ApiSubService[];
}

function mapSubService(api: ApiSubService): SubService {
  return {
    id: api.id,
    name: api.name,
    description: api.description ?? '',
    price: toRupees(api.basePrice),
    originalPrice: api.originalPrice ? toRupees(api.originalPrice) : undefined,
    duration: api.durationLabel ?? '',
    image: api.imageUrl ?? '/images/placeholder.webp',
    imageAlt: api.imageAlt ?? api.name,
  };
}

export async function fetchServiceBySlug(slug: string): Promise<Service | null> {
  try {
    const res = await fetch(`${API_URL}/catalog/services/${slug}`, {
      next: { revalidate: 60 },
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`API error: ${res.status}`);
    const api: ApiServiceDetail = await res.json();

    return {
      ...mapService(api),
      longDescription: api.longDescription ?? undefined,
      hasSubServices: api.hasSubServices,
      subServices: api.subServices?.map(mapSubService) ?? [],
      // direct-booking price for services without sub-services
      directPrice: !api.hasSubServices ? toRupees(api.startingPrice) : undefined,
    };
  } catch (err) {
    console.error(`fetchServiceBySlug(${slug}) failed, falling back:`, err);
    const { services } = await import('@/data/services');
    return services.find((s) => s.slug === slug) ?? null;
  }
}

export async function fetchServiceSlugs(): Promise<string[]> {
  const services = await fetchServices();
  return services.map((s) => s.slug);
}

// ---- Serviceability ----

export interface PincodeCheckResult {
  serviceable: boolean;
  areaName?: string | null;
  city?: string | null;
}

export async function checkPincode(pincode: string): Promise<PincodeCheckResult> {
  try {
    const res = await fetch(`${API_URL}/serviceability/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pincode }),
      cache: 'no-store', // always live, never cached
    });
    if (!res.ok) throw new Error(`API error: ${res.status}`);
    return (await res.json()) as PincodeCheckResult;
  } catch (err) {
    console.error(`checkPincode(${pincode}) failed:`, err);
    // On failure, treat as not serviceable but let caller show a soft error
    return { serviceable: false };
  }
}

export interface LeadInput {
  pincode: string;
  email?: string;
  phone?: string;
  serviceId?: string;
}

export async function captureLead(data: LeadInput): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`API error: ${res.status}`);
    const json = await res.json();
    return json?.captured === true;
  } catch (err) {
    console.error('captureLead failed:', err);
    return false;
  }
}

// ---- Auth ----

export interface AuthUser {
  id: string;
  email: string;
  role: 'CUSTOMER' | 'EMPLOYEE' | 'SUPERVISOR' | 'ADMIN';
  fullName?: string | null;
  phone?: string | null;
}

export interface AuthResult {
  accessToken: string;
  user: AuthUser;
}

export async function requestCustomerOtp(email: string): Promise<{ sent: boolean; message?: string }> {
  const res = await fetch(`${API_URL}/auth/customer/request-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
    cache: 'no-store',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to send OTP.');
  }
  return res.json();
}

export async function verifyCustomerOtp(email: string, code: string): Promise<AuthResult> {
  const res = await fetch(`${API_URL}/auth/customer/verify-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, code }),
    cache: 'no-store',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Invalid code.');
  }
  return res.json();
}

export async function fetchMe(token: string): Promise<AuthUser> {
  const res = await fetch(`${API_URL}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error('Not authenticated.');
  return res.json();
}

// ---- Checkout ----

export interface CheckoutItemPayload {
  serviceId: string;
  subServiceId?: string | null;
  quantity?: number;
}

export interface CheckoutPayload {
  items: CheckoutItemPayload[];
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  addressLine1: string;
  addressLine2?: string;
  area?: string;
  city: string;
  pincode: string;
  scheduledDate: string;       // ISO date (yyyy-mm-dd)
  scheduledTimeWindow: string;
  couponCode?: string;         // optional; discount is subtracted from the pre-tax subtotal
}

export interface PaymentInfo {
  provider: 'mock' | 'cod' | 'phonepe';
  confirmImmediately: boolean;
  gatewayOrderId: string | null;
  redirectUrl?: string | null;      // PhonePe hosted checkout URL
  merchantOrderId?: string | null;  // == order id
  paymentId: string;
  orderId: string;
  amount: number;
}

export interface CheckoutResponse {
  order: {
    id: string;
    orderNumber: string;
    subtotal?: number;        // paise — service charge
    platformFee?: number;     // paise
    convenienceFee?: number;  // paise
    taxAmount?: number;       // paise — GST
    totalAmount: number;      // paise
    paymentStatus: string;
    status: string;
  };
  payment: PaymentInfo;
}

export async function submitCheckout(token: string, payload: CheckoutPayload): Promise<CheckoutResponse> {
  const res = await fetch(`${API_URL}/me/checkout`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
    cache: 'no-store',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Checkout failed.');
  }
  return res.json();
}

// ---- Coupons (customer) ----

export interface CouponValidationResult {
  code: string;
  discount: number; // paise
}

/** Validate a coupon against the current pre-tax subtotal (paise). Throws the backend message on failure. */
export async function validateCoupon(
  token: string,
  code: string,
  subtotal: number,
): Promise<CouponValidationResult> {
  const res = await fetch(`${API_URL}/me/coupons/validate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ code, subtotal }),
    cache: 'no-store',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Could not apply coupon.');
  }
  return res.json();
}

// ---- Pricing config (public, for checkout preview) ----

export type FeeType = 'FLAT' | 'PERCENT';

export interface ConfigurableFee {
  enabled: boolean;
  type: FeeType;
  value: number; // paise if FLAT; whole-number percent if PERCENT
}

export interface PricingConfig {
  gstEnabled: boolean;
  gstRate: number; // decimal, e.g. 0.18
  platformFee: ConfigurableFee;
  convenienceFee: ConfigurableFee;
}

export async function fetchPricingConfig(): Promise<PricingConfig> {
  const res = await fetch(`${API_URL}/pricing-config`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to load pricing.');
  return res.json();
}

export async function mockConfirmPayment(token: string, orderId: string) {
  const res = await fetch(`${API_URL}/payments/mock/confirm`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ orderId }),
    cache: 'no-store',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Payment confirmation failed.');
  }
  return res.json();
}

// ---- PhonePe ----

export type PhonePeState = 'PAID' | 'PENDING' | 'FAILED';

export interface PhonePeStatusResult {
  state: PhonePeState;
  orderNumber?: string;
  totalAmount?: number; // paise
}

/**
 * Called on the return page after PhonePe redirects back.
 * Hits the backend status endpoint, which verifies with PhonePe
 * (server-to-server) and settles the order idempotently.
 */
export async function fetchPhonePeStatus(
  orderId: string,
): Promise<PhonePeStatusResult> {
  const res = await fetch(
    `${API_URL}/payments/phonepe/status?orderId=${encodeURIComponent(orderId)}`,
    { cache: 'no-store' },
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Could not verify payment status.');
  }
  const order = await res.json();
  // The status endpoint returns the settled order (with bookings/payments).
  const state: PhonePeState =
    order?.paymentStatus === 'PAID'
      ? 'PAID'
      : order?.paymentStatus === 'FAILED'
        ? 'FAILED'
        : 'PENDING';
  return {
    state,
    orderNumber: order?.orderNumber,
    totalAmount: order?.totalAmount,
  };
}

// ---- Customer account (profile + orders/bookings) ----

export interface UpdateMePayload {
  fullName?: string;
  phone?: string;
}

/** Update the logged-in customer's profile (name/phone). PATCH /auth/me. */
export async function updateMe(
  token: string,
  payload: UpdateMePayload,
): Promise<AuthUser> {
  const res = await fetch(`${API_URL}/auth/me`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
    cache: 'no-store',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Could not update your profile.');
  }
  return res.json();
}

export interface CustomerBooking {
  id: string;
  bookingNumber: string;
  status: string;
  itemName?: string | null;
  scheduledDate?: string | null;
  scheduledTimeWindow?: string | null;
  addressLine1?: string | null;
  area?: string | null;
  city?: string | null;
  pincode?: string | null;
  quotes?: CustomerQuote[];
}

export interface CustomerOrder {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  subtotal?: number | null;      // paise
  taxAmount?: number | null;     // paise
  totalAmount: number;           // paise
  placedAt?: string;
  createdAt?: string;
  bookings?: CustomerBooking[];
}

/** All orders for the logged-in customer (newest first), each with its bookings. */
export async function listMyOrders(token: string): Promise<CustomerOrder[]> {
  const res = await fetch(`${API_URL}/me/orders`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error('Could not load your orders.');
  return res.json();
}

export interface CustomerQuoteItem {
  id: string;
  name: string;
  description?: string | null;
  amount: number;   // paise, unit price
  quantity: number;
  lineTotal: number; // paise
}

export interface CustomerQuote {
  id: string;
  quoteNumber: string;
  status: 'AWAITING_PAYMENT' | 'PAID' | 'CANCELLED' | 'DRAFT';
  subtotal: number;
  gstRate: number;   // basis points, e.g. 1800 = 18%
  taxAmount: number;
  totalAmount: number;
  items: CustomerQuoteItem[];
  createdAt: string;
  paidAt?: string | null;
}

export interface QuotePayResult {
  provider: string;
  redirectUrl?: string | null;
  merchantOrderId?: string | null;
  paymentId: string;
  quoteId: string;
  amount: number;
}

export async function payQuote(
  token: string,
  quoteId: string,
): Promise<QuotePayResult> {
  const res = await fetch(`${API_URL}/me/quotes/${quoteId}/pay`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Could not start payment for this quote.');
  }
  return res.json();
}

/** Cancel an unpaid order. POST /me/orders/:id/cancel. */
export async function cancelMyOrder(
  token: string,
  orderId: string,
): Promise<{ ok: boolean }> {
  const res = await fetch(`${API_URL}/me/orders/${orderId}/cancel`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Could not cancel this order.');
  }
  return res.json();
}
