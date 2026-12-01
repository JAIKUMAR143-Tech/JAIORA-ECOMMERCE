import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  MapPin,
  Plus,
  ShieldCheck,
  Truck,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import { formatInr, formatInrExact, type AddressItem } from '../types/jaiora';

interface CheckoutPreview {
  items: Array<{
    id: number;
    name: string;
    sellerName: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    primaryImage: string;
    variantLabel: string | null;
  }>;
  sellerPackages: Array<{
    sellerId: number;
    sellerName: string;
    itemCount: number;
    subtotal: number;
  }>;
  pricing: {
    subtotal: number;
    mrpTotal: number;
    productSavings: number;
    couponCode: string | null;
    couponDiscount: number;
    couponError: string | null;
    deliveryCharge: number;
    gstIncluded: number;
    gstRatePercent: number;
    totalPayable: number;
  };
  stripeStatus: { enabled: boolean; mode: string; message: string };
}

export function CheckoutPage() {
  const { user, navigate, refreshCart, toast } = useApp();
  const [addresses, setAddresses] = useState<AddressItem[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [preview, setPreview] = useState<CheckoutPreview | null>(null);
  const [loading, setLoading] = useState(true);

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'SIMULATED_ONLINE' | 'COD'>('SIMULATED_ONLINE');
  const [placing, setPlacing] = useState(false);

  // Add address inline state
  const [showAddAddress, setShowAddAddress] = useState(false);
  const [addrForm, setAddrForm] = useState({
    fullName: '',
    phone: '',
    line1: '',
    line2: '',
    city: '',
    state: '',
    pincode: '',
    label: 'Home' as 'Home' | 'Work' | 'Other',
  });

  // Active simulated online payment state
  const [pendingSimOrder, setPendingSimOrder] = useState<{
    order: any;
    payment: any;
  } | null>(null);
  const [simChannel, setSimChannel] = useState<'UPI_SIM' | 'CARD_SIM' | 'NETBANKING_SIM'>(
    'UPI_SIM'
  );
  const [simProcessing, setSimProcessing] = useState(false);

  const loadCheckout = async (couponCode: string | null = appliedCoupon) => {
    if (!user) return;
    setLoading(true);
    try {
      const [addrRes, prevRes] = await Promise.all([
        apiRequest<{ addresses: AddressItem[] }>('/api/addresses'),
        apiRequest<CheckoutPreview>('/api/checkout/preview', {
          method: 'POST',
          body: { couponCode },
        }),
      ]);
      setAddresses(addrRes.addresses);
      if (addrRes.addresses.length > 0 && !selectedAddressId) {
        const def = addrRes.addresses.find((a) => a.isDefault) || addrRes.addresses[0];
        setSelectedAddressId(def.id);
      } else if (addrRes.addresses.length === 0) {
        setShowAddAddress(true);
      }
      setPreview(prevRes);
    } catch (err: any) {
      toast(err?.message || 'Unable to prepare checkout.', 'error');
      setPreview(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      setAddrForm((f) => ({
        ...f,
        fullName: user.fullName || '',
        phone: user.phone || '',
      }));
      loadCheckout(null);
    }
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-[#111318]">
          Sign in to complete checkout
        </h1>
        <button
          type="button"
          onClick={() => navigate('/auth')}
          className="mt-6 px-6 py-2.5 text-sm font-medium bg-[#1E40AF] text-white rounded-lg"
        >
          Sign In
        </button>
      </div>
    );
  }

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ address: AddressItem }>('/api/addresses', {
        method: 'POST',
        body: { ...addrForm, isDefault: addresses.length === 0 },
      });
      setAddresses((prev) => [res.address, ...prev]);
      setSelectedAddressId(res.address.id);
      setShowAddAddress(false);
      toast('Delivery address saved.', 'success');
    } catch (err: any) {
      toast(err?.message || 'Could not save address.', 'error');
    }
  };

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setAppliedCoupon(null);
      await loadCheckout(null);
      return;
    }
    try {
      await apiRequest('/api/coupons/validate', { method: 'POST', body: { code } });
      setAppliedCoupon(code);
      await loadCheckout(code);
      toast(`Coupon ${code} applied.`, 'success');
    } catch (err: any) {
      toast(err?.message || 'Invalid coupon code.', 'error');
    }
  };

  const handlePlaceOrder = async () => {
    if (!selectedAddressId) {
      toast('Please select or add a delivery address.', 'error');
      return;
    }
    setPlacing(true);
    try {
      const idempotencyKey = `JAI-${user.id}-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}`;
      const res = await apiRequest<{ order: any; payment: any }>('/api/orders', {
        method: 'POST',
        body: {
          addressId: selectedAddressId,
          paymentMethod,
          couponCode: appliedCoupon,
          idempotencyKey,
        },
      });

      if (paymentMethod === 'COD') {
        await refreshCart();
        toast(`Order ${res.order.orderNumber} confirmed (Cash on Delivery).`, 'success');
        navigate(`/orders/${res.order.id}`);
      } else {
        setPendingSimOrder(res);
      }
    } catch (err: any) {
      toast(err?.message || 'Order creation failed.', 'error');
    } finally {
      setPlacing(false);
    }
  };

  const handleSimulateOutcome = async (outcome: 'SUCCESS' | 'FAILED' | 'CANCELLED') => {
    if (!pendingSimOrder || simProcessing) return;
    setSimProcessing(true);
    try {
      const res = await apiRequest<{ order: any; payment: any }>('/api/payments/simulate', {
        method: 'POST',
        body: {
          orderId: pendingSimOrder.order.id,
          outcome,
          simulatedChannel: simChannel,
        },
      });
      await refreshCart();
      if (outcome === 'SUCCESS') {
        toast(`Simulated payment succeeded (${res.payment.transactionRef}).`, 'success');
      } else {
        toast(`Simulated payment marked ${outcome}. Stock restored.`, 'info');
      }
      navigate(`/orders/${res.order.id}`);
    } catch (err: any) {
      toast(err?.message || 'Payment simulation error.', 'error');
    } finally {
      setSimProcessing(false);
    }
  };

  // Phase 1 Simulated Online Payment Gateway Modal/View
  if (pendingSimOrder) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
          <div>
            <p className="text-xs font-semibold text-[#1E40AF]">
              JAIORA Simulated Online Payment Gateway (Phase 1)
            </p>
            <h1 className="font-display text-2xl font-bold text-[#111318] mt-1">
              Complete Simulated Payment
            </h1>
            <p className="text-xs text-[#525866] mt-1.5 leading-relaxed">
              This is a clearly separated test payment simulator. It is not connected to Stripe or any real bank, and never collects real card numbers.
            </p>
          </div>

          <div className="p-4 bg-[#F6F7F9] border border-[#E5E7EB] rounded-xl space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-[#525866]">Order Reference</span>
              <span className="font-mono font-semibold text-[#111318]">
                {pendingSimOrder.order.orderNumber}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#525866]">Transaction Ref</span>
              <span className="font-mono text-xs text-[#111318]">
                {pendingSimOrder.payment.transactionRef}
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-[#E5E7EB]">
              <span className="font-semibold text-[#111318]">Payable Amount</span>
              <span className="font-mono tabular-nums text-lg font-bold text-[#111318]">
                {formatInrExact(pendingSimOrder.order.totalAmount)}
              </span>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-[#525866] mb-2">
              Simulated Payment Rail (Test Mode Only)
            </p>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'UPI_SIM', label: 'Simulated UPI' },
                { id: 'CARD_SIM', label: 'Simulated Card' },
                { id: 'NETBANKING_SIM', label: 'Sim NetBanking' },
              ].map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setSimChannel(ch.id as any)}
                  className={`py-2.5 px-2 text-xs font-medium rounded-lg border transition-colors ${
                    simChannel === ch.id
                      ? 'bg-[#111318] text-white border-[#111318]'
                      : 'bg-white text-[#111318] border-[#D1D5DB]'
                  }`}
                >
                  {ch.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 pt-2">
            <button
              type="button"
              disabled={simProcessing}
              onClick={() => handleSimulateOutcome('SUCCESS')}
              className="w-full h-11 px-4 bg-[#15803D] hover:bg-[#166534] text-white text-sm font-medium rounded-lg inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              {simProcessing ? 'Processing...' : 'Simulate Payment Success'}
            </button>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={simProcessing}
                onClick={() => handleSimulateOutcome('FAILED')}
                className="h-10 px-4 bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA] text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                Simulate Payment Failure
              </button>
              <button
                type="button"
                disabled={simProcessing}
                onClick={() => handleSimulateOutcome('CANCELLED')}
                className="h-10 px-4 bg-white hover:bg-[#F6F7F9] text-[#525866] border border-[#D1D5DB] text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5"
              >
                <XCircle className="w-3.5 h-3.5" />
                Cancel Payment
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-[1360px] mx-auto px-4 py-12 animate-pulse">
        <div className="h-8 bg-[#E5E7EB] w-48 rounded mb-6" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 h-96 bg-[#F6F7F9] rounded-2xl" />
          <div className="lg:col-span-4 h-80 bg-[#F6F7F9] rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!preview) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-[#111318]">Nothing to check out</h1>
        <p className="text-sm text-[#525866] mt-2">Add products to your bag first.</p>
        <button
          type="button"
          onClick={() => navigate('/catalog')}
          className="mt-6 px-5 py-2.5 text-sm font-medium bg-[#1E40AF] text-white rounded-lg"
        >
          Browse Products
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <h1 className="font-display text-3xl font-bold text-[#111318]">Checkout</h1>
      <p className="text-sm text-[#525866] mt-1">
        All totals, inventory stock, and coupon discounts are verified live on the server.
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mt-8 items-start">
        <div className="lg:col-span-8 space-y-8">
          {/* 1. Delivery Address */}
          <section className="bg-white border border-[#E5E7EB] rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-[#111318] flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#1E40AF]" />
                1. Delivery Address
              </h2>
              <button
                type="button"
                onClick={() => setShowAddAddress((v) => !v)}
                className="text-xs font-semibold text-[#1E40AF] hover:underline inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add New Address
              </button>
            </div>

            {addresses.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                {addresses.map((addr) => {
                  const selected = addr.id === selectedAddressId;
                  return (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => setSelectedAddressId(addr.id)}
                      className={`p-4 rounded-xl border text-left transition-colors ${
                        selected
                          ? 'border-[#1E40AF] bg-[#EFF6FF]/50'
                          : 'border-[#E5E7EB] hover:border-[#9CA3AF]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs text-[#525866] mb-1">
                        <span className="font-semibold text-[#111318]">
                          {addr.fullName} · {addr.label}
                        </span>
                        {addr.isDefault && <span className="text-[#1E40AF]">Default</span>}
                      </div>
                      <p className="text-xs text-[#525866] leading-relaxed">
                        {addr.line1}
                        {addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}, {addr.state} —{' '}
                        <span className="font-mono font-medium text-[#111318]">{addr.pincode}</span>
                      </p>
                      <p className="text-xs text-[#6B7280] mt-1 font-mono">{addr.phone}</p>
                    </button>
                  );
                })}
              </div>
            )}

            {showAddAddress && (
              <form
                onSubmit={handleSaveAddress}
                className="p-4 bg-[#F6F7F9] border border-[#E5E7EB] rounded-xl space-y-3"
              >
                <p className="text-xs font-semibold text-[#111318]">New Indian Delivery Address</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    value={addrForm.fullName}
                    onChange={(e) => setAddrForm({ ...addrForm, fullName: e.target.value })}
                    placeholder="Recipient Full Name"
                    className="h-9 px-3 text-sm bg-white border border-[#D1D5DB] rounded-lg"
                  />
                  <input
                    required
                    value={addrForm.phone}
                    onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })}
                    placeholder="Mobile Number (+91)"
                    className="h-9 px-3 text-sm bg-white border border-[#D1D5DB] rounded-lg"
                  />
                  <input
                    required
                    value={addrForm.line1}
                    onChange={(e) => setAddrForm({ ...addrForm, line1: e.target.value })}
                    placeholder="Flat / House No., Street"
                    className="h-9 px-3 text-sm bg-white border border-[#D1D5DB] rounded-lg sm:col-span-2"
                  />
                  <input
                    value={addrForm.line2}
                    onChange={(e) => setAddrForm({ ...addrForm, line2: e.target.value })}
                    placeholder="Landmark / Area (Optional)"
                    className="h-9 px-3 text-sm bg-white border border-[#D1D5DB] rounded-lg sm:col-span-2"
                  />
                  <input
                    required
                    value={addrForm.city}
                    onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
                    placeholder="City (e.g. Bengaluru)"
                    className="h-9 px-3 text-sm bg-white border border-[#D1D5DB] rounded-lg"
                  />
                  <input
                    required
                    value={addrForm.state}
                    onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })}
                    placeholder="State (e.g. Karnataka)"
                    className="h-9 px-3 text-sm bg-white border border-[#D1D5DB] rounded-lg"
                  />
                  <input
                    required
                    maxLength={6}
                    value={addrForm.pincode}
                    onChange={(e) =>
                      setAddrForm({ ...addrForm, pincode: e.target.value.replace(/\D/g, '') })
                    }
                    placeholder="6-Digit PIN Code"
                    className="h-9 px-3 text-sm bg-white border border-[#D1D5DB] rounded-lg font-mono"
                  />
                  <select
                    value={addrForm.label}
                    onChange={(e) =>
                      setAddrForm({ ...addrForm, label: e.target.value as any })
                    }
                    className="h-9 px-3 text-sm bg-white border border-[#D1D5DB] rounded-lg"
                  >
                    <option value="Home">Home</option>
                    <option value="Work">Work</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div className="flex gap-2 pt-1">
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-medium bg-[#1E40AF] text-white rounded-lg"
                  >
                    Save &amp; Use Address
                  </button>
                  {addresses.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowAddAddress(false)}
                      className="px-4 py-2 text-xs text-[#525866]"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>
            )}
          </section>

          {/* 2. Payment Method Selection */}
          <section className="bg-white border border-[#E5E7EB] rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#111318] flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#1E40AF]" />
              2. Payment Method
            </h2>

            <div className="space-y-3">
              <label
                className={`block p-4 rounded-xl border cursor-pointer transition-colors ${
                  paymentMethod === 'SIMULATED_ONLINE'
                    ? 'border-[#1E40AF] bg-[#EFF6FF]/40'
                    : 'border-[#E5E7EB]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === 'SIMULATED_ONLINE'}
                    onChange={() => setPaymentMethod('SIMULATED_ONLINE')}
                    className="mt-1"
                  />
                  <div>
                    <p className="text-sm font-semibold text-[#111318]">
                      JAIORA Simulated Online Payment (Phase 1 Test Gateway)
                    </p>
                    <p className="text-xs text-[#525866] mt-0.5">
                      Test instant payment success, failure, or cancellation with transaction reference logging. No real card info collected.
                    </p>
                  </div>
                </div>
              </label>

              <label
                className={`block p-4 rounded-xl border cursor-pointer transition-colors ${
                  paymentMethod === 'COD'
                    ? 'border-[#1E40AF] bg-[#EFF6FF]/40'
                    : 'border-[#E5E7EB]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === 'COD'}
                    onChange={() => setPaymentMethod('COD')}
                    className="mt-1"
                  />
                  <div>
                    <p className="text-sm font-semibold text-[#111318]">
                      Cash on Delivery (COD)
                    </p>
                    <p className="text-xs text-[#525866] mt-0.5">
                      Pay {formatInr(preview.pricing.totalPayable)} in cash or UPI upon doorstep delivery. Recorded as pending collection until delivered.
                    </p>
                  </div>
                </div>
              </label>

              <div className="p-3.5 bg-[#F6F7F9] border border-[#E5E7EB] rounded-xl text-xs text-[#6B7280]">
                <span className="font-semibold text-[#525866]">Stripe Test Mode (Future Phase 2): </span>
                {preview.stripeStatus.message}
              </div>
            </div>
          </section>

          {/* 3. Multi-Seller Fulfillment Summary */}
          <section className="bg-white border border-[#E5E7EB] rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#111318] flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#1E40AF]" />
              3. Multi-Seller Shipment Breakdown ({preview.sellerPackages.length} package
              {preview.sellerPackages.length === 1 ? '' : 's'})
            </h2>
            <div className="divide-y divide-[#F3F4F6]">
              {preview.items.map((item) => (
                <div key={item.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={item.primaryImage}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-lg object-cover bg-[#F6F7F9] shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#111318] truncate">{item.name}</p>
                      <p className="text-xs text-[#525866]">
                        Seller: {item.sellerName} · Qty {item.quantity}
                        {item.variantLabel ? ` · ${item.variantLabel}` : ''}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-sm font-semibold text-[#111318] shrink-0">
                    {formatInr(item.lineTotal)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right Sticky Order Summary */}
        <aside className="lg:col-span-4 bg-[#F6F7F9] border border-[#E5E7EB] rounded-2xl p-6 space-y-5 lg:sticky lg:top-20">
          <h2 className="font-display text-lg font-bold text-[#111318]">Order Summary</h2>

          {/* Coupon Form */}
          <form onSubmit={handleApplyCoupon} className="flex gap-2">
            <input
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
              placeholder="Coupon (e.g. WELCOME10)"
              className="flex-1 h-9 px-3 text-xs font-mono bg-white border border-[#D1D5DB] rounded-lg"
            />
            <button
              type="submit"
              className="px-3.5 h-9 text-xs font-medium bg-[#111318] text-white rounded-lg"
            >
              Apply
            </button>
          </form>

          {preview.pricing.couponCode && (
            <div className="flex items-center justify-between text-xs text-[#15803D]">
              <span>Coupon {preview.pricing.couponCode} applied</span>
              <button
                type="button"
                onClick={() => {
                  setCouponInput('');
                  setAppliedCoupon(null);
                  loadCheckout(null);
                }}
                className="underline text-[#525866]"
              >
                Remove
              </button>
            </div>
          )}

          <dl className="space-y-2.5 text-sm border-t border-[#E5E7EB] pt-4">
            <div className="flex justify-between">
              <dt className="text-[#525866]">Subtotal</dt>
              <dd className="font-mono tabular-nums">{formatInrExact(preview.pricing.subtotal)}</dd>
            </div>
            {preview.pricing.couponDiscount > 0 && (
              <div className="flex justify-between text-[#15803D]">
                <dt>Coupon Savings</dt>
                <dd className="font-mono tabular-nums">
                  −{formatInrExact(preview.pricing.couponDiscount)}
                </dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-[#525866]">Delivery Charge</dt>
              <dd className="font-mono tabular-nums">
                {preview.pricing.deliveryCharge === 0
                  ? 'Free'
                  : formatInrExact(preview.pricing.deliveryCharge)}
              </dd>
            </div>
            <div className="flex justify-between text-xs text-[#6B7280]">
              <dt>Included GST ({preview.pricing.gstRatePercent}%)</dt>
              <dd className="font-mono tabular-nums">
                {formatInrExact(preview.pricing.gstIncluded)}
              </dd>
            </div>
          </dl>

          <div className="pt-4 border-t border-[#D1D5DB] flex justify-between items-baseline">
            <span className="font-semibold text-[#111318]">Final Payable</span>
            <span className="font-mono tabular-nums text-2xl font-bold text-[#111318]">
              {formatInrExact(preview.pricing.totalPayable)}
            </span>
          </div>

          <button
            type="button"
            disabled={placing || !selectedAddressId}
            onClick={handlePlaceOrder}
            className="w-full h-11 px-5 text-sm font-medium bg-[#1E40AF] hover:bg-[#1E3A8A] text-white rounded-lg inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <ShieldCheck className="w-4 h-4" />
            {placing
              ? 'Creating Order...'
              : paymentMethod === 'COD'
              ? 'Place Cash on Delivery Order'
              : 'Continue to Simulated Payment'}
          </button>
        </aside>
      </div>
    </div>
  );
}
