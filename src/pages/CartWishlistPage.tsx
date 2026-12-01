import React, { useEffect, useState } from 'react';
import { ArrowRight, Bookmark, Heart, ShoppingBag, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import { formatInr, type CouponItem, type ProductSummary } from '../types/jaiora';

export function CartPage() {
  const { user, navigate, cart, refreshCart, toast } = useApp();
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [coupons, setCoupons] = useState<CouponItem[]>([]);

  useEffect(() => {
    if (user) refreshCart();
    apiRequest<{ coupons: CouponItem[] }>('/api/coupons/active', { skipAuth: true })
      .then((res) => setCoupons(res.coupons))
      .catch(() => setCoupons([]));
  }, [user, refreshCart]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <ShoppingBag className="w-10 h-10 text-[#6B7280] mx-auto mb-3" />
        <h1 className="font-display text-2xl font-bold text-[#111318]">
          Sign in to view your shopping bag
        </h1>
        <p className="text-sm text-[#525866] mt-2">
          Your JAIORA shopping bag and saved-for-later items persist automatically to your account.
        </p>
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

  const updateItem = async (id: number, body: Record<string, unknown>) => {
    setUpdatingId(id);
    try {
      await apiRequest(`/api/cart/${id}`, { method: 'PATCH', body });
      await refreshCart();
    } catch (err: any) {
      toast(err?.message || 'Could not update bag.', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const removeItem = async (id: number) => {
    setUpdatingId(id);
    try {
      await apiRequest(`/api/cart/${id}`, { method: 'DELETE' });
      await refreshCart();
      toast('Removed from shopping bag.', 'info');
    } catch (err: any) {
      toast(err?.message || 'Could not remove item.', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const items = cart?.items || [];
  const saved = cart?.savedForLater || [];
  const summary = cart?.summary;

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <h1 className="font-display text-3xl font-bold text-[#111318]">Shopping Bag</h1>
      <p className="text-sm text-[#525866] mt-1">
        {summary?.itemCount ?? 0} item(s) ready for checkout
      </p>

      {items.length === 0 ? (
        <div className="mt-8 p-12 bg-[#F6F7F9] border border-[#E5E7EB] rounded-2xl text-center">
          <h2 className="font-display text-lg font-semibold text-[#111318]">
            Your shopping bag is empty
          </h2>
          <p className="text-sm text-[#525866] mt-1">
            Browse verified Indian sellers across mobiles, fashion, electronics, and homeware.
          </p>
          <button
            type="button"
            onClick={() => navigate('/catalog')}
            className="mt-5 px-5 py-2.5 text-sm font-medium bg-[#1E40AF] text-white rounded-lg"
          >
            Continue Shopping
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mt-8 items-start">
          {/* Bag Line Items */}
          <div className="lg:col-span-8 space-y-4">
            {items.map((item) => (
              <div
                key={item.id}
                className="p-4 sm:p-5 bg-white border border-[#E5E7EB] rounded-xl flex flex-col sm:flex-row gap-4"
              >
                <img
                  src={item.primaryImage}
                  alt={item.name}
                  referrerPolicy="no-referrer"
                  onClick={() => navigate(`/product/${item.slug}`)}
                  className="w-full sm:w-28 h-28 object-cover rounded-lg bg-[#F6F7F9] cursor-pointer shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#525866]">
                        {item.brand} · Sold by {item.sellerName}
                      </p>
                      <button
                        type="button"
                        onClick={() => navigate(`/product/${item.slug}`)}
                        className="text-left font-semibold text-[15px] text-[#111318] hover:text-[#1E40AF] mt-0.5"
                      >
                        {item.name}
                      </button>
                      {item.variantLabel && (
                        <p className="text-xs text-[#6B7280] mt-0.5">
                          Variant: {item.variantLabel}
                        </p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono tabular-nums text-base font-semibold text-[#111318]">
                        {formatInr(item.lineTotal)}
                      </p>
                      {item.originalPrice > item.unitPrice && (
                        <p className="font-mono tabular-nums text-xs text-[#6B7280] line-through">
                          {formatInr(item.originalPrice * item.quantity)}
                        </p>
                      )}
                    </div>
                  </div>

                  {!item.inStock && (
                    <p className="text-xs font-medium text-[#B91C1C] mt-2">
                      Only {item.availableStock} unit(s) currently available.
                    </p>
                  )}

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#F3F4F6]">
                    <div className="inline-flex items-center border border-[#D1D5DB] rounded-lg">
                      <button
                        type="button"
                        disabled={updatingId === item.id}
                        onClick={() => updateItem(item.id, { quantity: item.quantity - 1 })}
                        className="w-8 h-8 text-sm font-semibold hover:bg-[#F6F7F9]"
                      >
                        −
                      </button>
                      <span className="w-9 text-center font-mono tabular-nums text-xs font-semibold">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={updatingId === item.id || item.quantity >= item.availableStock}
                        onClick={() => updateItem(item.id, { quantity: item.quantity + 1 })}
                        className="w-8 h-8 text-sm font-semibold hover:bg-[#F6F7F9] disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>

                    <div className="flex items-center gap-4 text-xs font-medium">
                      <button
                        type="button"
                        disabled={updatingId === item.id}
                        onClick={() => updateItem(item.id, { savedForLater: true })}
                        className="inline-flex items-center gap-1 text-[#525866] hover:text-[#111318]"
                      >
                        <Bookmark className="w-3.5 h-3.5" />
                        Save for Later
                      </button>
                      <button
                        type="button"
                        disabled={updatingId === item.id}
                        onClick={() => removeItem(item.id)}
                        className="inline-flex items-center gap-1 text-[#B91C1C] hover:underline"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Order Summary Sidebar */}
          {summary && (
            <aside className="lg:col-span-4 bg-[#F6F7F9] border border-[#E5E7EB] rounded-2xl p-6 space-y-4 lg:sticky lg:top-20">
              <h2 className="font-display text-lg font-bold text-[#111318]">Price Summary</h2>

              <dl className="space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-[#525866]">Total MRP</dt>
                  <dd className="font-mono tabular-nums text-[#111318]">
                    {formatInr(summary.mrpTotal)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#525866]">Catalog Discount</dt>
                  <dd className="font-mono tabular-nums text-[#15803D]">
                    −{formatInr(summary.productSavings)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#525866]">Subtotal</dt>
                  <dd className="font-mono tabular-nums text-[#111318]">
                    {formatInr(summary.subtotal)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#525866]">Delivery Charges</dt>
                  <dd className="font-mono tabular-nums text-[#111318]">
                    {summary.deliveryCharge === 0 ? (
                      <span className="text-[#15803D] font-sans font-medium">Free</span>
                    ) : (
                      formatInr(summary.deliveryCharge)
                    )}
                  </dd>
                </div>
              </dl>

              {summary.deliveryCharge > 0 && (
                <p className="text-xs text-[#525866]">
                  Add {formatInr(summary.freeDeliveryThreshold - summary.subtotal)} more for free
                  Pan-India delivery.
                </p>
              )}

              <div className="pt-4 border-t border-[#D1D5DB] flex justify-between items-baseline">
                <span className="font-semibold text-[#111318]">Estimated Total</span>
                <span className="font-mono tabular-nums text-xl font-bold text-[#111318]">
                  {formatInr(summary.estimatedTotal)}
                </span>
              </div>

              <button
                type="button"
                onClick={() => navigate('/checkout')}
                className="w-full h-11 px-5 text-sm font-medium bg-[#1E40AF] hover:bg-[#1E3A8A] text-white rounded-lg inline-flex items-center justify-center gap-2 transition-colors"
              >
                Proceed to Checkout
                <ArrowRight className="w-4 h-4" />
              </button>

              {coupons.length > 0 && (
                <div className="pt-3 border-t border-[#E5E7EB] space-y-1.5 text-xs text-[#525866]">
                  <p className="font-semibold text-[#111318]">Available Coupons at Checkout</p>
                  {coupons.slice(0, 3).map((c) => (
                    <p key={c.id}>
                      <span className="font-mono font-semibold text-[#1E40AF]">{c.code}</span> —{' '}
                      {c.title}
                    </p>
                  ))}
                </div>
              )}
            </aside>
          )}
        </div>
      )}

      {/* Saved for Later */}
      {saved.length > 0 && (
        <section className="mt-14 pt-10 border-t border-[#E5E7EB]">
          <h2 className="font-display text-xl font-bold text-[#111318] mb-5">
            Saved for Later ({saved.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {saved.map((item) => (
              <div
                key={item.id}
                className="p-4 bg-white border border-[#E5E7EB] rounded-xl flex gap-4 items-center"
              >
                <img
                  src={item.primaryImage}
                  alt={item.name}
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 object-cover rounded-lg bg-[#F6F7F9] shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#111318] truncate">{item.name}</p>
                  <p className="font-mono tabular-nums text-sm font-semibold text-[#111318] mt-1">
                    {formatInr(item.unitPrice)}
                  </p>
                  <div className="mt-2.5 flex items-center gap-3 text-xs font-medium">
                    <button
                      type="button"
                      onClick={() => updateItem(item.id, { savedForLater: false })}
                      className="text-[#1E40AF] hover:underline"
                    >
                      Move to Bag
                    </button>
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      className="text-[#B91C1C] hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export function WishlistPage() {
  const { user, navigate, refreshCart, refreshWishlist, toast } = useApp();
  const [items, setItems] = useState<Array<ProductSummary & { wishlistId: number }>>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await apiRequest<{ items: Array<ProductSummary & { wishlistId: number }> }>(
        '/api/wishlist'
      );
      setItems(res.items);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <Heart className="w-10 h-10 text-[#6B7280] mx-auto mb-3" />
        <h1 className="font-display text-2xl font-bold text-[#111318]">
          Sign in to view your wishlist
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

  const handleMoveToCart = async (productId: number) => {
    try {
      await apiRequest(`/api/wishlist/${productId}/move-to-cart`, { method: 'POST' });
      toast('Moved item to shopping bag.', 'success');
      await Promise.all([load(), refreshCart(), refreshWishlist()]);
    } catch (err: any) {
      toast(err?.message || 'Could not move item to bag.', 'error');
    }
  };

  const handleRemove = async (productId: number) => {
    try {
      await apiRequest('/api/wishlist/toggle', { method: 'POST', body: { productId } });
      await Promise.all([load(), refreshWishlist()]);
      toast('Removed from wishlist.', 'info');
    } catch (err: any) {
      toast(err?.message || 'Failed to remove item.', 'error');
    }
  };

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <h1 className="font-display text-3xl font-bold text-[#111318]">My Wishlist</h1>
      <p className="text-sm text-[#525866] mt-1">{items.length} saved product(s)</p>

      {loading ? (
        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-64 bg-[#F6F7F9] rounded-xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="mt-8 p-12 bg-[#F6F7F9] border border-[#E5E7EB] rounded-2xl text-center">
          <h2 className="font-display text-lg font-semibold text-[#111318]">
            No items saved yet
          </h2>
          <p className="text-sm text-[#525866] mt-1">
            Tap the heart icon on any product to track prices and availability here.
          </p>
          <button
            type="button"
            onClick={() => navigate('/catalog')}
            className="mt-5 px-5 py-2.5 text-sm font-medium bg-[#1E40AF] text-white rounded-lg"
          >
            Explore Marketplace
          </button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((item) => (
            <div
              key={item.id}
              className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden flex flex-col"
            >
              <img
                src={item.primaryImage}
                alt={item.name}
                referrerPolicy="no-referrer"
                onClick={() => navigate(`/product/${item.slug}`)}
                className="aspect-[4/3] w-full object-cover bg-[#F6F7F9] cursor-pointer"
              />
              <div className="p-4 flex flex-col flex-1">
                <p className="text-xs text-[#525866]">
                  {item.brand} · {item.stock > 0 ? 'In Stock' : 'Out of Stock'}
                </p>
                <button
                  type="button"
                  onClick={() => navigate(`/product/${item.slug}`)}
                  className="text-left font-semibold text-sm text-[#111318] hover:text-[#1E40AF] mt-1 line-clamp-2"
                >
                  {item.name}
                </button>
                <p className="font-mono tabular-nums text-base font-semibold text-[#111318] mt-2">
                  {formatInr(item.discountedPrice)}
                </p>
                <div className="mt-auto pt-4 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={item.stock <= 0}
                    onClick={() => handleMoveToCart(item.id)}
                    className="flex-1 py-2 text-xs font-medium bg-[#111318] hover:bg-[#1E40AF] text-white rounded-lg disabled:opacity-40"
                  >
                    Move to Bag
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemove(item.id)}
                    className="px-3 py-2 text-xs font-medium text-[#B91C1C] border border-[#FECACA] rounded-lg hover:bg-[#FEF2F2]"
                  >
                    Remove
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
