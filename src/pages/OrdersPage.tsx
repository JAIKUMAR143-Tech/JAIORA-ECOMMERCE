import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, FileText, Package, Printer, RotateCcw, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import { formatDateShort, formatInr, formatInrExact } from '../types/jaiora';

const TIMELINE_STEPS = [
  'Order Placed',
  'Order Confirmed',
  'Processing',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

export function OrdersListPage() {
  const { user, navigate } = useApp();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    apiRequest<{ orders: any[] }>('/api/orders')
      .then((res) => setOrders(res.orders))
      .catch(() => setOrders([]))
      .finally(() => setLoading(false));
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <Package className="w-10 h-10 text-[#6B7280] mx-auto mb-3" />
        <h1 className="font-display text-2xl font-bold text-[#111318]">
          Sign in to track your orders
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

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <h1 className="font-display text-3xl font-bold text-[#111318]">My Orders</h1>
      <p className="text-sm text-[#525866] mt-1">
        Track deliveries, download GST invoices, or manage cancellations and returns.
      </p>

      {loading ? (
        <div className="mt-8 space-y-4 animate-pulse">
          {[1, 2].map((i) => (
            <div key={i} className="h-32 bg-[#F6F7F9] rounded-xl" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="mt-8 p-12 bg-[#F6F7F9] border border-[#E5E7EB] rounded-2xl text-center">
          <h2 className="font-display text-lg font-semibold text-[#111318]">No orders placed yet</h2>
          <p className="text-sm text-[#525866] mt-1">
            When you place an order on JAIORA, live fulfillment tracking appears here.
          </p>
          <button
            type="button"
            onClick={() => navigate('/catalog')}
            className="mt-5 px-5 py-2.5 text-sm font-medium bg-[#1E40AF] text-white rounded-lg"
          >
            Start Shopping
          </button>
        </div>
      ) : (
        <div className="mt-8 space-y-4">
          {orders.map((order) => (
            <div
              key={order.id}
              onClick={() => navigate(`/orders/${order.id}`)}
              className="p-5 bg-white border border-[#E5E7EB] hover:border-[#1E40AF] rounded-xl cursor-pointer transition-colors"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-[#F3F4F6] text-xs text-[#525866]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold text-[#111318]">
                    {order.orderNumber}
                  </span>
                  <span>·</span>
                  <span>Placed {formatDateShort(order.createdAt)}</span>
                  <span>·</span>
                  <span>
                    {order.paymentMethod === 'COD' ? 'Cash on Delivery' : 'Simulated Online'} (
                    {order.paymentStatus})
                  </span>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-semibold text-[#1E40AF]">{order.status}</span>
                  <span className="font-mono tabular-nums text-sm font-bold text-[#111318]">
                    {formatInr(order.totalAmount)}
                  </span>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3 overflow-x-auto">
                  {(order.items || []).slice(0, 4).map((item: any) => (
                    <div key={item.id} className="flex items-center gap-2.5 shrink-0">
                      <img
                        src={item.productImage}
                        alt={item.productName}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-lg object-cover bg-[#F6F7F9]"
                      />
                      <div className="max-w-[180px]">
                        <p className="text-xs font-medium text-[#111318] truncate">
                          {item.productName}
                        </p>
                        <p className="text-[11px] text-[#6B7280]">Qty {item.quantity}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <span className="text-xs font-semibold text-[#1E40AF] whitespace-nowrap">
                  Track &amp; View Details →
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function OrderDetailPage({ orderId }: { orderId: number }) {
  const { navigate, toast } = useApp();
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [showInvoice, setShowInvoice] = useState(false);
  const [returnType, setReturnType] = useState<'RETURN' | 'REPLACEMENT'>('RETURN');
  const [returnReason, setReturnReason] = useState('');
  const [showReturnForm, setShowReturnForm] = useState(false);

  const loadOrder = async () => {
    setLoading(true);
    try {
      const res = await apiRequest(`/api/orders/${orderId}`);
      setData(res);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrder();
  }, [orderId]);

  if (loading) {
    return (
      <div className="max-w-[1100px] mx-auto px-4 py-12 animate-pulse">
        <div className="h-8 bg-[#E5E7EB] w-64 rounded mb-6" />
        <div className="h-64 bg-[#F6F7F9] rounded-2xl" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-[#111318]">Order not found</h1>
        <button
          type="button"
          onClick={() => navigate('/orders')}
          className="mt-6 px-5 py-2.5 text-sm font-medium bg-[#1E40AF] text-white rounded-lg"
        >
          Back to My Orders
        </button>
      </div>
    );
  }

  const { order, sellerOrders, items, timeline, payments, returns } = data;
  const activeStepIndex = TIMELINE_STEPS.indexOf(order.status);
  const canCancel = ['Order Placed', 'Order Confirmed', 'Processing', 'Packed'].includes(
    order.status
  );
  const canReturn = order.status === 'Delivered';

  const handleCancel = async () => {
    try {
      await apiRequest(`/api/orders/${order.id}/cancel`, {
        method: 'POST',
        body: { reason: 'Cancelled by customer prior to shipment' },
      });
      toast('Order cancelled successfully.', 'success');
      await loadOrder();
    } catch (err: any) {
      toast(err?.message || 'Could not cancel order.', 'error');
    }
  };

  const handleReturnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest(`/api/orders/${order.id}/return`, {
        method: 'POST',
        body: { type: returnType, reason: returnReason },
      });
      toast(`${returnType} request submitted.`, 'success');
      setShowReturnForm(false);
      setReturnReason('');
      await loadOrder();
    } catch (err: any) {
      toast(err?.message || 'Could not submit request.', 'error');
    }
  };

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => navigate('/orders')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525866] hover:text-[#111318] mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All Orders
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#111318]">
            Order {order.orderNumber}
          </h1>
          <p className="text-xs text-[#525866] mt-1">
            Placed {formatDateShort(order.createdAt)} · Status:{' '}
            <span className="font-semibold text-[#1E40AF]">{order.status}</span> · Payment:{' '}
            {order.paymentMethod === 'COD' ? 'Cash on Delivery' : 'Simulated Online'} (
            {order.paymentStatus})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowInvoice((v) => !v)}
            className="px-4 py-2 text-xs font-medium border border-[#D1D5DB] hover:border-[#111318] rounded-lg inline-flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5" />
            {showInvoice ? 'Hide GST Invoice' : 'View GST Invoice'}
          </button>

          {canCancel && (
            <button
              type="button"
              onClick={handleCancel}
              className="px-4 py-2 text-xs font-medium text-[#B91C1C] border border-[#FECACA] bg-[#FEF2F2] rounded-lg inline-flex items-center gap-1.5"
            >
              <XCircle className="w-3.5 h-3.5" />
              Cancel Order
            </button>
          )}

          {canReturn && (
            <button
              type="button"
              onClick={() => setShowReturnForm((v) => !v)}
              className="px-4 py-2 text-xs font-medium bg-[#111318] text-white rounded-lg inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Return / Replace
            </button>
          )}
        </div>
      </div>

      {/* Printable GST Tax Invoice */}
      {showInvoice && (
        <div className="bg-white border-2 border-[#111318] rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex items-start justify-between border-b border-[#E5E7EB] pb-4">
            <div>
              <p className="font-display text-xl font-extrabold text-[#111318]">JAIORA</p>
              <p className="text-xs text-[#525866]">
                Tax Invoice (India GST Summary) · Discover More. Shop Better.
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 text-xs font-medium bg-[#1E40AF] text-white rounded-lg inline-flex items-center gap-1.5 print:hidden"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <p className="font-semibold text-[#111318]">Billed &amp; Shipped To</p>
              <p className="mt-1 text-[#525866]">{order.addressSnapshot.fullName}</p>
              <p className="text-[#525866]">
                {order.addressSnapshot.line1}, {order.addressSnapshot.city},{' '}
                {order.addressSnapshot.state} — {order.addressSnapshot.pincode}
              </p>
              <p className="text-[#525866] font-mono">{order.addressSnapshot.phone}</p>
            </div>
            <div className="sm:text-right">
              <p className="font-semibold text-[#111318]">Invoice Details</p>
              <p className="mt-1 font-mono text-[#525866]">Order: {order.orderNumber}</p>
              <p className="text-[#525866]">Date: {formatDateShort(order.createdAt)}</p>
              <p className="text-[#525866]">Payment Status: {order.paymentStatus}</p>
            </div>
          </div>
          <table className="w-full text-xs border-t border-b border-[#E5E7EB]">
            <thead>
              <tr className="text-left text-[#525866] border-b border-[#E5E7EB]">
                <th className="py-2">Item</th>
                <th className="py-2 text-right">Qty</th>
                <th className="py-2 text-right">Unit Price</th>
                <th className="py-2 text-right">Line Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6]">
              {items.map((item: any) => (
                <tr key={item.id}>
                  <td className="py-2.5 text-[#111318]">{item.productName}</td>
                  <td className="py-2.5 text-right font-mono">{item.quantity}</td>
                  <td className="py-2.5 text-right font-mono">{formatInrExact(item.unitPrice)}</td>
                  <td className="py-2.5 text-right font-mono font-semibold">
                    {formatInrExact(item.lineTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="max-w-xs ml-auto space-y-1 text-xs">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span className="font-mono">{formatInrExact(order.subtotal)}</span>
            </div>
            {order.discountAmount > 0 && (
              <div className="flex justify-between text-[#15803D]">
                <span>Coupon Discount</span>
                <span className="font-mono">−{formatInrExact(order.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>Delivery</span>
              <span className="font-mono">{formatInrExact(order.deliveryCharge)}</span>
            </div>
            <div className="flex justify-between text-[#6B7280]">
              <span>Included GST Component</span>
              <span className="font-mono">{formatInrExact(order.taxAmount)}</span>
            </div>
            <div className="flex justify-between font-bold text-sm pt-2 border-t border-[#E5E7EB]">
              <span>Grand Total (INR)</span>
              <span className="font-mono">{formatInrExact(order.totalAmount)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Return / Replacement Request Form */}
      {showReturnForm && (
        <form
          onSubmit={handleReturnSubmit}
          className="p-6 bg-[#F6F7F9] border border-[#E5E7EB] rounded-2xl space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-[#111318]">
            Submit Return or Replacement Request
          </h2>
          <div className="flex gap-3">
            {(['RETURN', 'REPLACEMENT'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setReturnType(t)}
                className={`px-4 py-2 text-xs font-medium rounded-lg border ${
                  returnType === t
                    ? 'bg-[#111318] text-white border-[#111318]'
                    : 'bg-white text-[#111318] border-[#D1D5DB]'
                }`}
              >
                {t === 'RETURN' ? 'Return & Refund' : 'Request Replacement'}
              </button>
            ))}
          </div>
          <textarea
            required
            rows={3}
            value={returnReason}
            onChange={(e) => setReturnReason(e.target.value)}
            placeholder="Describe the issue (sizing mismatch, damaged parcel, wrong variant)..."
            className="w-full p-3 text-sm bg-white border border-[#D1D5DB] rounded-lg"
          />
          <button
            type="submit"
            className="px-5 py-2.5 text-sm font-medium bg-[#1E40AF] text-white rounded-lg"
          >
            Submit Request
          </button>
        </form>
      )}

      {/* Order Tracking Progress */}
      {activeStepIndex >= 0 && (
        <section className="bg-white border border-[#E5E7EB] rounded-2xl p-6">
          <h2 className="font-display text-base font-bold text-[#111318] mb-5">
            Shipment Tracking Progress
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {TIMELINE_STEPS.map((step, idx) => {
              const done = idx <= activeStepIndex;
              return (
                <div
                  key={step}
                  className={`p-3 rounded-xl border text-xs ${
                    done
                      ? 'border-[#1E40AF] bg-[#EFF6FF]/60 text-[#111318]'
                      : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#6B7280]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-semibold">
                    <CheckCircle2
                      className={`w-3.5 h-3.5 shrink-0 ${
                        done ? 'text-[#1E40AF]' : 'text-[#D1D5DB]'
                      }`}
                    />
                    <span className="truncate">{step}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Multi-Seller Packages & Payment Info */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 space-y-6">
          <section className="bg-white border border-[#E5E7EB] rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-[#111318]">
              Seller Fulfillment Packages ({sellerOrders.length})
            </h2>
            {sellerOrders.map((so: any) => (
              <div key={so.id} className="p-4 bg-[#F6F7F9] border border-[#E5E7EB] rounded-xl space-y-3">
                <div className="flex flex-wrap justify-between gap-2 text-xs">
                  <div>
                    <span className="font-mono font-semibold text-[#111318]">
                      {so.subOrderNumber}
                    </span>
                    <span className="text-[#525866]"> · Fulfilled by {so.sellerName}</span>
                  </div>
                  <span className="font-semibold text-[#1E40AF]">{so.status}</span>
                </div>
                {so.trackingNumber && (
                  <p className="text-xs text-[#525866]">
                    Tracking Ref: <span className="font-mono font-medium">{so.trackingNumber}</span>
                  </p>
                )}
                <div className="divide-y divide-[#E5E7EB]">
                  {items
                    .filter((i: any) => i.sellerOrderId === so.id)
                    .map((item: any) => (
                      <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={item.productImage}
                            alt={item.productName}
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 rounded-lg object-cover bg-white shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#111318] truncate">
                              {item.productName}
                            </p>
                            <p className="text-xs text-[#525866]">
                              Qty {item.quantity} × {formatInr(item.unitPrice)}
                            </p>
                          </div>
                        </div>
                        <span className="font-mono tabular-nums text-sm font-semibold">
                          {formatInr(item.lineTotal)}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            ))}
          </section>

          {/* Chronological Timeline Log */}
          <section className="bg-white border border-[#E5E7EB] rounded-2xl p-6">
            <h2 className="font-display text-base font-bold text-[#111318] mb-4">
              Order Activity Log
            </h2>
            <div className="space-y-3">
              {timeline.map((ev: any) => (
                <div key={ev.id} className="pb-3 border-b border-[#F3F4F6] last:border-0 text-sm">
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-[#111318]">{ev.status}</span>
                    <span className="text-xs font-mono text-[#6B7280]">
                      {new Date(ev.createdAt).toLocaleString('en-IN')}
                    </span>
                  </div>
                  {ev.note && <p className="text-xs text-[#525866] mt-0.5">{ev.note}</p>}
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside className="lg:col-span-4 space-y-6">
          <div className="bg-[#F6F7F9] border border-[#E5E7EB] rounded-2xl p-5 space-y-2.5 text-sm">
            <h2 className="font-display text-base font-bold text-[#111318]">Payment Breakdown</h2>
            <div className="flex justify-between">
              <span className="text-[#525866]">Subtotal</span>
              <span className="font-mono tabular-nums">{formatInrExact(order.subtotal)}</span>
            </div>
            {order.discountAmount > 0 && (
              <div className="flex justify-between text-[#15803D]">
                <span>Coupon ({order.couponCode})</span>
                <span className="font-mono tabular-nums">
                  −{formatInrExact(order.discountAmount)}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-[#525866]">Delivery</span>
              <span className="font-mono tabular-nums">
                {order.deliveryCharge === 0 ? 'Free' : formatInrExact(order.deliveryCharge)}
              </span>
            </div>
            <div className="flex justify-between font-bold text-base pt-2.5 border-t border-[#D1D5DB]">
              <span>Total Paid</span>
              <span className="font-mono tabular-nums">{formatInrExact(order.totalAmount)}</span>
            </div>
            {payments.map((p: any) => (
              <div key={p.id} className="pt-2 text-xs text-[#525866] border-t border-[#E5E7EB]">
                <p className="font-mono">{p.transactionRef}</p>
                <p>
                  {p.gatewayMode} · {p.status}
                </p>
              </div>
            ))}
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 text-xs space-y-1.5">
            <h2 className="font-display text-sm font-bold text-[#111318]">Delivery Address</h2>
            <p className="font-semibold text-[#111318]">{order.addressSnapshot.fullName}</p>
            <p className="text-[#525866]">{order.addressSnapshot.line1}</p>
            {order.addressSnapshot.line2 && (
              <p className="text-[#525866]">{order.addressSnapshot.line2}</p>
            )}
            <p className="text-[#525866]">
              {order.addressSnapshot.city}, {order.addressSnapshot.state} —{' '}
              <span className="font-mono">{order.addressSnapshot.pincode}</span>
            </p>
            <p className="font-mono text-[#525866]">{order.addressSnapshot.phone}</p>
          </div>

          {returns.length > 0 && (
            <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 text-xs space-y-2">
              <h2 className="font-display text-sm font-bold text-[#111318]">
                Returns &amp; Refunds
              </h2>
              {returns.map((r: any) => (
                <div key={r.id} className="p-3 bg-[#F6F7F9] rounded-lg space-y-1">
                  <p className="font-semibold text-[#111318]">
                    {r.type} · {r.status}
                  </p>
                  <p className="text-[#525866]">Refund: {r.refundStatus}</p>
                  <p className="text-[#525866]">{r.reason}</p>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => navigate('/support')}
            className="w-full py-2.5 text-xs font-medium border border-[#D1D5DB] hover:border-[#111318] rounded-lg"
          >
            Need help with this order? Open Support Ticket
          </button>
        </aside>
      </div>
    </div>
  );
}
