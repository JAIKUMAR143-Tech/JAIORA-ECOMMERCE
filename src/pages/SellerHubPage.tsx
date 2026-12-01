import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  IndianRupee,
  Package,
  Plus,
  ShoppingCart,
  Star,
  Store,
  UserCheck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import {
  STUDIO_IMAGE_PRESETS,
  formatDateShort,
  formatInr,
  formatInrExact,
  type CategoryItem,
} from '../types/jaiora';

type SellerTab =
  | 'overview'
  | 'products'
  | 'add-product'
  | 'orders'
  | 'earnings'
  | 'reviews'
  | 'profile';

export function SellerHubPage() {
  const { user, sellerProfile, navigate, refreshUser, toast } = useApp();
  const [tab, setTab] = useState<SellerTab>('overview');
  const [dashboard, setDashboard] = useState<any | null>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [earnings, setEarnings] = useState<any | null>(null);
  const [reviews, setReviews] = useState<any[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(false);

  // Seller onboarding form
  const [regForm, setRegForm] = useState({
    businessName: '',
    contactName: '',
    email: '',
    phone: '',
    businessAddress: '',
    gstin: '',
    panNumber: '',
    bankAccountMask: '',
  });

  // Add product form
  const [prodForm, setProdForm] = useState({
    categoryId: '',
    name: '',
    brand: '',
    sku: '',
    originalPrice: '',
    discountedPrice: '',
    stock: '20',
    lowStockThreshold: '5',
    primaryImage: STUDIO_IMAGE_PRESETS[0].url,
    description: '',
    variantColor: '',
    variantSize: '',
  });

  // Payout request
  const [payoutAmount, setPayoutAmount] = useState('');
  const [trackingDrafts, setTrackingDrafts] = useState<Record<number, string>>({});

  // Store profile form
  const [profileForm, setProfileForm] = useState({
    businessName: '',
    contactName: '',
    phone: '',
    businessAddress: '',
    gstin: '',
    bankAccountMask: '',
  });

  const isApprovedSeller =
    Boolean(sellerProfile && sellerProfile.approvalStatus === 'APPROVED') &&
    (user?.role === 'SELLER' || user?.role === 'ADMIN');

  useEffect(() => {
    if (user) {
      setRegForm((f) => ({
        ...f,
        contactName: f.contactName || user.fullName,
        email: f.email || user.email,
        phone: f.phone || user.phone || '',
      }));
    }
    apiRequest<{ categories: CategoryItem[] }>('/api/catalog/categories', { skipAuth: true })
      .then((res) => {
        setCategories(res.categories);
        if (res.categories[0]) {
          setProdForm((p) => ({ ...p, categoryId: p.categoryId || String(res.categories[0].id) }));
        }
      })
      .catch(() => setCategories([]));
  }, [user]);

  const loadSellerData = async () => {
    if (!isApprovedSeller) return;
    setLoading(true);
    try {
      const [dash, prods, ords, earn, revs] = await Promise.all([
        apiRequest('/api/seller/dashboard'),
        apiRequest<{ products: any[] }>('/api/seller/products'),
        apiRequest<{ orders: any[] }>('/api/seller/orders'),
        apiRequest('/api/seller/earnings'),
        apiRequest<{ reviews: any[] }>('/api/seller/reviews'),
      ]);
      setDashboard(dash);
      setProducts(prods.products);
      setOrders(ords.orders);
      setEarnings(earn);
      setReviews(revs.reviews);
      if (dash.seller) {
        setProfileForm({
          businessName: dash.seller.businessName || '',
          contactName: dash.seller.contactName || '',
          phone: dash.seller.phone || '',
          businessAddress: dash.seller.businessAddress || '',
          gstin: dash.seller.gstin || '',
          bankAccountMask: dash.seller.bankAccountMask || '',
        });
      }
    } catch (err: any) {
      toast(err?.message || 'Failed to load Seller Hub data.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSellerData();
  }, [isApprovedSeller]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <Store className="w-10 h-10 text-[#1E40AF] mx-auto mb-3" />
        <h1 className="font-display text-3xl font-bold text-[#111318]">
          JAIORA Seller Hub
        </h1>
        <p className="text-sm text-[#525866] mt-2 leading-relaxed">
          Sign in to register your Indian business, list products with variant inventory, fulfill multi-vendor orders, and track commissions &amp; payouts.
        </p>
        <button
          type="button"
          onClick={() => navigate('/auth')}
          className="mt-6 px-6 py-2.5 text-sm font-medium bg-[#1E40AF] text-white rounded-lg"
        >
          Sign In to Continue
        </button>
      </div>
    );
  }

  // Onboarding or Approval Pending / Rejected Screen
  if (!isApprovedSeller) {
    const handleRegisterSeller = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        const res = await apiRequest<{ message: string }>('/api/auth/seller-register', {
          method: 'POST',
          body: regForm,
        });
        toast(res.message, 'success');
        await refreshUser();
      } catch (err: any) {
        toast(err?.message || 'Registration failed.', 'error');
      }
    };

    return (
      <div className="max-w-2xl mx-auto px-4 py-12">
        <h1 className="font-display text-3xl font-bold text-[#111318]">
          Sell on JAIORA
        </h1>
        <p className="text-sm text-[#525866] mt-1">
          Reach shoppers across India with transparent commission rates and an auditable financial ledger.
        </p>

        {sellerProfile ? (
          <div className="mt-8 p-6 bg-[#F6F7F9] border border-[#E5E7EB] rounded-2xl space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#111318]">
              <UserCheck className="w-5 h-5 text-[#1E40AF]" />
              Application Status: {sellerProfile.approvalStatus}
            </div>
            <p className="text-sm text-[#525866]">
              Business: <span className="font-semibold text-[#111318]">{sellerProfile.businessName}</span>
            </p>
            {sellerProfile.approvalStatus === 'PENDING' && (
              <p className="text-xs text-[#525866] leading-relaxed">
                Your seller onboarding application is currently in the JAIORA Admin approval queue. Once approved by an administrator, your Seller Hub dashboard unlocks automatically.
              </p>
            )}
            {sellerProfile.approvalStatus === 'REJECTED' && (
              <p className="text-xs text-[#B91C1C]">
                Reason: {sellerProfile.rejectionReason || 'Please contact JAIORA support.'}
              </p>
            )}
            <div className="pt-2 flex gap-3">
              <button
                type="button"
                onClick={() => refreshUser()}
                className="px-4 py-2 text-xs font-medium bg-[#111318] text-white rounded-lg"
              >
                Refresh Status
              </button>
              <button
                type="button"
                onClick={() => navigate('/support')}
                className="px-4 py-2 text-xs font-medium border border-[#D1D5DB] rounded-lg"
              >
                Contact Support
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleRegisterSeller}
            className="mt-8 bg-white border border-[#E5E7EB] rounded-2xl p-6 sm:p-8 space-y-4"
          >
            <h2 className="font-display text-lg font-bold text-[#111318]">
              Seller Business Registration
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#525866] mb-1">
                  Business / Store Name *
                </label>
                <input
                  required
                  value={regForm.businessName}
                  onChange={(e) => setRegForm({ ...regForm, businessName: e.target.value })}
                  placeholder="e.g. Jaipur Handloom Studio"
                  className="w-full h-10 px-3 text-sm border border-[#D1D5DB] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#525866] mb-1">
                  Owner / Contact Full Name *
                </label>
                <input
                  required
                  value={regForm.contactName}
                  onChange={(e) => setRegForm({ ...regForm, contactName: e.target.value })}
                  className="w-full h-10 px-3 text-sm border border-[#D1D5DB] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#525866] mb-1">
                  Business Email *
                </label>
                <input
                  type="email"
                  required
                  value={regForm.email}
                  onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                  className="w-full h-10 px-3 text-sm border border-[#D1D5DB] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#525866] mb-1">
                  Mobile Number *
                </label>
                <input
                  required
                  value={regForm.phone}
                  onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                  placeholder="+91 98765 43210"
                  className="w-full h-10 px-3 text-sm border border-[#D1D5DB] rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#525866] mb-1">
                  Registered Business Address *
                </label>
                <input
                  required
                  value={regForm.businessAddress}
                  onChange={(e) => setRegForm({ ...regForm, businessAddress: e.target.value })}
                  placeholder="Street, Area, City, State, 6-digit PIN"
                  className="w-full h-10 px-3 text-sm border border-[#D1D5DB] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#525866] mb-1">
                  GSTIN (Optional)
                </label>
                <input
                  value={regForm.gstin}
                  onChange={(e) => setRegForm({ ...regForm, gstin: e.target.value.toUpperCase() })}
                  placeholder="29AABCU9603R1ZM"
                  className="w-full h-10 px-3 text-sm font-mono border border-[#D1D5DB] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#525866] mb-1">
                  PAN Number (Optional)
                </label>
                <input
                  value={regForm.panNumber}
                  onChange={(e) =>
                    setRegForm({ ...regForm, panNumber: e.target.value.toUpperCase() })
                  }
                  placeholder="AABCU9603R"
                  className="w-full h-10 px-3 text-sm font-mono border border-[#D1D5DB] rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#525866] mb-1">
                  Masked Settlement Account Reference (Phase 1 Record Keeping)
                </label>
                <input
                  value={regForm.bankAccountMask}
                  onChange={(e) => setRegForm({ ...regForm, bankAccountMask: e.target.value })}
                  placeholder="XXXX-XXXX-4821 (Do not enter full credentials)"
                  className="w-full h-10 px-3 text-sm font-mono border border-[#D1D5DB] rounded-lg"
                />
              </div>
            </div>
            <button
              type="submit"
              className="px-6 py-2.5 text-sm font-medium bg-[#1E40AF] hover:bg-[#1E3A8A] text-white rounded-lg"
            >
              Submit Seller Application
            </button>
          </form>
        )}
      </div>
    );
  }

  // Approved Seller Actions
  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const variants =
        prodForm.variantColor || prodForm.variantSize
          ? [
              {
                color: prodForm.variantColor || null,
                size: prodForm.variantSize || null,
                sku: `${prodForm.sku}-V1`,
                stock: Number(prodForm.stock),
              },
            ]
          : [];

      await apiRequest('/api/seller/products', {
        method: 'POST',
        body: {
          categoryId: Number(prodForm.categoryId),
          name: prodForm.name,
          brand: prodForm.brand,
          sku: prodForm.sku,
          originalPrice: Number(prodForm.originalPrice),
          discountedPrice: Number(prodForm.discountedPrice),
          stock: Number(prodForm.stock),
          lowStockThreshold: Number(prodForm.lowStockThreshold),
          primaryImage: prodForm.primaryImage,
          images: [prodForm.primaryImage],
          description: prodForm.description,
          variants,
        },
      });
      toast('Product listed on JAIORA storefront!', 'success');
      setProdForm((p) => ({
        ...p,
        name: '',
        sku: '',
        originalPrice: '',
        discountedPrice: '',
        description: '',
        variantColor: '',
        variantSize: '',
      }));
      await loadSellerData();
      setTab('products');
    } catch (err: any) {
      toast(err?.message || 'Failed to add product.', 'error');
    }
  };

  const handleQuickStock = async (id: number, stock: number, isActive: boolean) => {
    try {
      await apiRequest(`/api/seller/products/${id}`, {
        method: 'PUT',
        body: { stock: Math.max(0, stock), isActive },
      });
      toast('Inventory updated.', 'success');
      await loadSellerData();
    } catch (err: any) {
      toast(err?.message || 'Update failed.', 'error');
    }
  };

  const handleOrderStatus = async (subOrderId: number, status: string) => {
    try {
      await apiRequest(`/api/seller/orders/${subOrderId}/status`, {
        method: 'PATCH',
        body: { status, trackingNumber: trackingDrafts[subOrderId] || undefined },
      });
      toast(`Fulfillment status updated to ${status}.`, 'success');
      await loadSellerData();
    } catch (err: any) {
      toast(err?.message || 'Status update failed.', 'error');
    }
  };

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/seller/payouts', {
        method: 'POST',
        body: { amount: Number(payoutAmount) },
      });
      setPayoutAmount('');
      toast('Payout request submitted for admin approval.', 'success');
      await loadSellerData();
    } catch (err: any) {
      toast(err?.message || 'Payout request failed.', 'error');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/seller/profile', { method: 'PUT', body: profileForm });
      toast('Seller store profile updated.', 'success');
      await loadSellerData();
    } catch (err: any) {
      toast(err?.message || 'Update failed.', 'error');
    }
  };

  const navItems: Array<{ id: SellerTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'products', label: 'My Products & Stock', icon: <Package className="w-4 h-4" /> },
    { id: 'add-product', label: 'Add Product', icon: <Plus className="w-4 h-4" /> },
    { id: 'orders', label: 'Fulfillment Orders', icon: <ShoppingCart className="w-4 h-4" /> },
    { id: 'earnings', label: 'Earnings & Payouts', icon: <IndianRupee className="w-4 h-4" /> },
    { id: 'reviews', label: 'Customer Reviews', icon: <Star className="w-4 h-4" /> },
    { id: 'profile', label: 'Store Profile', icon: <Store className="w-4 h-4" /> },
  ];

  const kpis = dashboard?.kpis;

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* Sidebar */}
        <aside className="w-full lg:w-64 shrink-0 bg-[#F6F7F9] border border-[#E5E7EB] rounded-2xl p-4 space-y-4">
          <div className="px-2 pb-3 border-b border-[#E5E7EB]">
            <p className="text-[11px] font-semibold text-[#1E40AF]">JAIORA Seller Hub</p>
            <p className="font-display text-base font-bold text-[#111318] truncate mt-0.5">
              {dashboard?.seller?.businessName || sellerProfile?.businessName}
            </p>
            <p className="text-xs text-[#525866] font-mono mt-0.5">
              Commission: {dashboard?.seller?.commissionRate || sellerProfile?.commissionRate}%
            </p>
          </div>
          <nav className="space-y-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full px-3 py-2.5 rounded-lg text-sm font-medium flex items-center gap-2.5 transition-colors ${
                  tab === item.id
                    ? 'bg-[#111318] text-white'
                    : 'text-[#525866] hover:bg-white hover:text-[#111318]'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            ))}
          </nav>
        </aside>

        {/* Main Workspace */}
        <main className="flex-1 min-w-0 w-full space-y-6">
          {loading && !dashboard && (
            <div className="h-48 bg-[#F6F7F9] rounded-2xl animate-pulse" />
          )}

          {tab === 'overview' && kpis && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-bold text-[#111318]">
                    Seller Performance Overview
                  </h1>
                  <p className="text-xs text-[#525866] mt-0.5">
                    Real-time inventory, fulfillment metrics, and net earnings from your immutable ledger.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('add-product')}
                  className="px-4 py-2 text-xs font-medium bg-[#1E40AF] text-white rounded-lg inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Product
                </button>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Total Sales', value: formatInr(kpis.totalSales) },
                  { label: 'Net Earnings', value: formatInr(kpis.netEarnings) },
                  { label: 'Available Balance', value: formatInr(kpis.availableBalance) },
                  { label: 'Platform Commission', value: formatInr(kpis.platformCommission) },
                  { label: 'Total Sub-Orders', value: String(kpis.totalOrders) },
                  { label: 'Pending Fulfillment', value: String(kpis.pendingOrders) },
                  { label: 'Active Products', value: String(kpis.activeProducts) },
                  { label: 'Low-Stock Alerts', value: String(kpis.lowStockCount) },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="p-4 bg-white border border-[#E5E7EB] rounded-xl"
                  >
                    <p className="text-xs text-[#525866]">{stat.label}</p>
                    <p className="font-mono tabular-nums text-xl font-bold text-[#111318] mt-1">
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Sales Chart */}
              <div className="p-6 bg-white border border-[#E5E7EB] rounded-2xl">
                <h2 className="font-display text-base font-bold text-[#111318] mb-4">
                  Daily Sales (INR ₹)
                </h2>
                {dashboard.salesChart.length > 0 ? (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={dashboard.salesChart}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                        <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(val: any) => formatInr(Number(val))} />
                        <Bar dataKey="sales" fill="#1E40AF" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="text-sm text-[#525866] py-8 text-center">
                    Sales chart will populate automatically as customers place orders for your products.
                  </p>
                )}
              </div>

              {/* Low Stock Alerts */}
              {dashboard.lowStockProducts.length > 0 && (
                <div className="p-5 bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl space-y-2">
                  <h2 className="text-sm font-semibold text-[#92400E] flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4" />
                    Low-Stock Inventory Alerts ({dashboard.lowStockProducts.length})
                  </h2>
                  <div className="divide-y divide-[#FDE68A]/60 text-xs">
                    {dashboard.lowStockProducts.map((p: any) => (
                      <div key={p.id} className="py-2 flex items-center justify-between gap-4">
                        <span className="font-medium text-[#111318]">
                          {p.name} ({p.sku})
                        </span>
                        <span className="font-mono font-semibold text-[#B45309]">
                          {p.stock} left (Threshold: {p.lowStockThreshold})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'products' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h1 className="font-display text-2xl font-bold text-[#111318]">
                  My Products &amp; Inventory ({products.length})
                </h1>
                <button
                  type="button"
                  onClick={() => setTab('add-product')}
                  className="px-4 py-2 text-xs font-medium bg-[#1E40AF] text-white rounded-lg"
                >
                  + Add Product
                </button>
              </div>
              <div className="bg-white border border-[#E5E7EB] rounded-2xl overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-[#F6F7F9] text-left text-xs text-[#525866]">
                      <th className="py-3 px-4">Product</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4 text-right">Price (₹)</th>
                      <th className="py-3 px-4 text-right">Stock</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {products.map((p) => (
                      <tr key={p.id} className="hover:bg-[#F9FAFB]">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <img
                              src={p.primaryImage}
                              alt={p.name}
                              referrerPolicy="no-referrer"
                              className="w-10 h-10 rounded-md object-cover bg-[#F6F7F9] shrink-0"
                            />
                            <div>
                              <p className="font-medium text-[#111318] line-clamp-1">{p.name}</p>
                              <p className="text-xs font-mono text-[#6B7280]">{p.sku}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#525866]">{p.categoryName}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">
                          {formatInr(p.discountedPrice)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          <span
                            className={
                              p.stock <= p.lowStockThreshold
                                ? 'text-[#B45309] font-semibold'
                                : 'text-[#111318]'
                            }
                          >
                            {p.stock}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs">
                          {p.isActive ? 'Active' : 'Inactive'} · {p.moderationStatus}
                        </td>
                        <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleQuickStock(p.id, p.stock + 10, p.isActive)}
                            className="text-xs font-medium text-[#1E40AF] hover:underline"
                          >
                            +10 Stock
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuickStock(p.id, p.stock, !p.isActive)}
                            className="text-xs font-medium text-[#525866] hover:text-[#111318]"
                          >
                            {p.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'add-product' && (
            <form
              onSubmit={handleAddProduct}
              className="bg-white border border-[#E5E7EB] rounded-2xl p-6 space-y-5"
            >
              <h1 className="font-display text-2xl font-bold text-[#111318]">
                Add New Marketplace Product
              </h1>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-[#525866] mb-1">
                    Product Title *
                  </label>
                  <input
                    required
                    value={prodForm.name}
                    onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
                    placeholder="e.g. Jaipur Indigo Handwoven Cotton Kurta"
                    className="w-full h-10 px-3 text-sm border border-[#D1D5DB] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#525866] mb-1">
                    Category *
                  </label>
                  <select
                    required
                    value={prodForm.categoryId}
                    onChange={(e) => setProdForm({ ...prodForm, categoryId: e.target.value })}
                    className="w-full h-10 px-3 text-sm border border-[#D1D5DB] rounded-lg"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#525866] mb-1">Brand *</label>
                  <input
                    required
                    value={prodForm.brand}
                    onChange={(e) => setProdForm({ ...prodForm, brand: e.target.value })}
                    placeholder="Brand Name"
                    className="w-full h-10 px-3 text-sm border border-[#D1D5DB] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#525866] mb-1">SKU *</label>
                  <input
                    required
                    value={prodForm.sku}
                    onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value.toUpperCase() })}
                    placeholder="JAI-SKU-101"
                    className="w-full h-10 px-3 text-sm font-mono border border-[#D1D5DB] rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#525866] mb-1">
                      MRP (₹) *
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      value={prodForm.originalPrice}
                      onChange={(e) => setProdForm({ ...prodForm, originalPrice: e.target.value })}
                      className="w-full h-10 px-3 text-sm font-mono border border-[#D1D5DB] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#525866] mb-1">
                      Sale Price (₹) *
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      value={prodForm.discountedPrice}
                      onChange={(e) =>
                        setProdForm({ ...prodForm, discountedPrice: e.target.value })
                      }
                      className="w-full h-10 px-3 text-sm font-mono border border-[#D1D5DB] rounded-lg"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#525866] mb-1">
                      Opening Stock *
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      value={prodForm.stock}
                      onChange={(e) => setProdForm({ ...prodForm, stock: e.target.value })}
                      className="w-full h-10 px-3 text-sm font-mono border border-[#D1D5DB] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#525866] mb-1">
                      Low Stock Alert At
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={prodForm.lowStockThreshold}
                      onChange={(e) =>
                        setProdForm({ ...prodForm, lowStockThreshold: e.target.value })
                      }
                      className="w-full h-10 px-3 text-sm font-mono border border-[#D1D5DB] rounded-lg"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    value={prodForm.variantColor}
                    onChange={(e) => setProdForm({ ...prodForm, variantColor: e.target.value })}
                    placeholder="Variant Color (Optional)"
                    className="h-10 px-3 text-sm border border-[#D1D5DB] rounded-lg"
                  />
                  <input
                    value={prodForm.variantSize}
                    onChange={(e) => setProdForm({ ...prodForm, variantSize: e.target.value })}
                    placeholder="Variant Size (Optional)"
                    className="h-10 px-3 text-sm border border-[#D1D5DB] rounded-lg"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-[#525866] mb-1">
                    Product Image (Select Studio Preset or Enter HTTPS URL)
                  </label>
                  <div className="flex flex-wrap gap-2 mb-2">
                    {STUDIO_IMAGE_PRESETS.map((preset) => (
                      <button
                        key={preset.url}
                        type="button"
                        onClick={() => setProdForm({ ...prodForm, primaryImage: preset.url })}
                        className={`px-2.5 py-1.5 text-xs rounded-md border ${
                          prodForm.primaryImage === preset.url
                            ? 'bg-[#111318] text-white border-[#111318]'
                            : 'bg-[#F6F7F9] text-[#525866] border-[#E5E7EB]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <input
                    required
                    value={prodForm.primaryImage}
                    onChange={(e) => setProdForm({ ...prodForm, primaryImage: e.target.value })}
                    className="w-full h-10 px-3 text-xs font-mono border border-[#D1D5DB] rounded-lg"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-[#525866] mb-1">
                    Description *
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={prodForm.description}
                    onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })}
                    placeholder="Materials, dimensions, warranty, and key selling points..."
                    className="w-full p-3 text-sm border border-[#D1D5DB] rounded-lg"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="px-6 py-2.5 text-sm font-medium bg-[#1E40AF] text-white rounded-lg"
              >
                Publish Product to JAIORA
              </button>
            </form>
          )}

          {tab === 'orders' && (
            <div className="space-y-4">
              <h1 className="font-display text-2xl font-bold text-[#111318]">
                Seller Fulfillment Orders ({orders.length})
              </h1>
              {orders.length === 0 ? (
                <div className="p-10 bg-[#F6F7F9] border border-[#E5E7EB] rounded-2xl text-center text-sm text-[#525866]">
                  No orders assigned to your store yet.
                </div>
              ) : (
                <div className="space-y-4">
                  {orders.map((o) => (
                    <div
                      key={o.id}
                      className="p-5 bg-white border border-[#E5E7EB] rounded-2xl space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#F3F4F6] text-xs">
                        <div>
                          <span className="font-mono font-semibold text-[#111318]">
                            {o.subOrderNumber}
                          </span>
                          <span className="text-[#525866]">
                            {' '}
                            · Parent {o.orderNumber} · {o.customerName} · {o.paymentMethod} (
                            {o.paymentStatus})
                          </span>
                        </div>
                        <div className="font-mono tabular-nums text-[#111318]">
                          Gross {formatInr(o.subtotal)} · Comm −{formatInr(o.commissionAmount)} ·{' '}
                          <span className="font-bold text-[#15803D]">
                            Net {formatInr(o.netSellerAmount)}
                          </span>
                        </div>
                      </div>

                      <div className="text-xs text-[#525866]">
                        Ship to: {o.addressSnapshot.fullName}, {o.addressSnapshot.line1},{' '}
                        {o.addressSnapshot.city}, {o.addressSnapshot.state} —{' '}
                        <span className="font-mono">{o.addressSnapshot.pincode}</span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                        <input
                          value={trackingDrafts[o.id] ?? o.trackingNumber ?? ''}
                          onChange={(e) =>
                            setTrackingDrafts((d) => ({ ...d, [o.id]: e.target.value }))
                          }
                          placeholder="Tracking / AWB Reference"
                          className="h-9 px-3 text-xs font-mono border border-[#D1D5DB] rounded-lg w-56"
                        />
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-[#525866]">Status:</span>
                          <select
                            value={o.status}
                            onChange={(e) => handleOrderStatus(o.id, e.target.value)}
                            className="h-9 px-3 text-xs font-medium border border-[#D1D5DB] rounded-lg"
                          >
                            {[
                              'Order Confirmed',
                              'Processing',
                              'Packed',
                              'Shipped',
                              'Out for Delivery',
                              'Delivered',
                            ].map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'earnings' && earnings && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#111318]">
                  Earnings, Commissions &amp; Recorded Payouts
                </h1>
                <p className="text-xs text-[#525866] mt-1">
                  All seller balances derive strictly from immutable ledger entries. Phase 1 payouts are manually recorded by JAIORA administrators (not automatic bank transfers).
                </p>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Gross Earnings', value: formatInrExact(earnings.financials.grossEarnings) },
                  {
                    label: 'Platform Commission',
                    value: `−${formatInrExact(earnings.financials.platformCommission)}`,
                  },
                  {
                    label: 'Refund Adjustments',
                    value: formatInrExact(earnings.financials.refundAdjustments),
                  },
                  { label: 'Net Earnings', value: formatInrExact(earnings.financials.netEarnings) },
                  {
                    label: 'Available Balance',
                    value: formatInrExact(earnings.financials.availableBalance),
                  },
                  {
                    label: 'Pending Payout',
                    value: formatInrExact(earnings.financials.pendingPayout),
                  },
                  {
                    label: 'Recorded Paid Payout',
                    value: formatInrExact(earnings.financials.recordedPaidPayout),
                  },
                  {
                    label: 'Commission Rate',
                    value: `${earnings.seller.commissionRate}%`,
                  },
                ].map((m) => (
                  <div key={m.label} className="p-4 bg-white border border-[#E5E7EB] rounded-xl">
                    <p className="text-xs text-[#525866]">{m.label}</p>
                    <p className="font-mono tabular-nums text-lg font-bold text-[#111318] mt-1">
                      {m.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Request Payout Form */}
              <form
                onSubmit={handleRequestPayout}
                className="p-5 bg-[#F6F7F9] border border-[#E5E7EB] rounded-2xl flex flex-col sm:flex-row items-end gap-3"
              >
                <div className="flex-1 w-full">
                  <label className="block text-xs font-semibold text-[#525866] mb-1">
                    Request Payout Amount (INR ₹ · Max{' '}
                    {formatInrExact(earnings.financials.availableBalance)})
                  </label>
                  <input
                    type="number"
                    required
                    min={100}
                    step="0.01"
                    value={payoutAmount}
                    onChange={(e) => setPayoutAmount(e.target.value)}
                    placeholder="Enter INR amount"
                    className="w-full h-10 px-3 text-sm font-mono bg-white border border-[#D1D5DB] rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  className="h-10 px-5 text-xs font-medium bg-[#1E40AF] text-white rounded-lg whitespace-nowrap"
                >
                  Submit Payout Request
                </button>
              </form>

              {/* Payout History */}
              <div className="bg-white border border-[#E5E7EB] rounded-2xl overflow-x-auto">
                <div className="px-5 py-3.5 border-b border-[#E5E7EB] font-display text-sm font-bold text-[#111318]">
                  Payout Request &amp; Recorded Settlement History
                </div>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-[#F6F7F9] text-left text-[#525866]">
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4">Reference</th>
                      <th className="py-2.5 px-4">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {earnings.financials.payouts.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-[#525866]">
                          No payout requests yet.
                        </td>
                      </tr>
                    ) : (
                      earnings.financials.payouts.map((p: any) => (
                        <tr key={p.id}>
                          <td className="py-2.5 px-4 font-mono">{formatDateShort(p.createdAt)}</td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold">
                            {formatInrExact(p.amount)}
                          </td>
                          <td className="py-2.5 px-4 font-medium">{p.status}</td>
                          <td className="py-2.5 px-4 font-mono">{p.payoutReference || '—'}</td>
                          <td className="py-2.5 px-4 text-[#525866]">
                            {p.rejectionReason || p.adminNotes || '—'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Immutable Financial Ledger */}
              <div className="bg-white border border-[#E5E7EB] rounded-2xl overflow-x-auto">
                <div className="px-5 py-3.5 border-b border-[#E5E7EB] font-display text-sm font-bold text-[#111318]">
                  Immutable Seller Financial Ledger
                </div>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-[#F6F7F9] text-left text-[#525866]">
                      <th className="py-2.5 px-4">Timestamp</th>
                      <th className="py-2.5 px-4">Type</th>
                      <th className="py-2.5 px-4">Description</th>
                      <th className="py-2.5 px-4 text-right">Amount (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {earnings.financials.ledgerEntries.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-[#525866]">
                          Ledger entries appear automatically as prepaid or delivered COD orders settle.
                        </td>
                      </tr>
                    ) : (
                      earnings.financials.ledgerEntries.map((e: any) => (
                        <tr key={e.id}>
                          <td className="py-2.5 px-4 font-mono whitespace-nowrap">
                            {formatDateShort(e.createdAt)}
                          </td>
                          <td className="py-2.5 px-4 font-mono">{e.entryType}</td>
                          <td className="py-2.5 px-4 text-[#525866]">{e.description}</td>
                          <td
                            className={`py-2.5 px-4 text-right font-mono font-semibold ${
                              e.amount >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                            }`}
                          >
                            {e.amount >= 0 ? '+' : ''}
                            {formatInrExact(e.amount)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'reviews' && (
            <div className="space-y-4">
              <h1 className="font-display text-2xl font-bold text-[#111318]">
                Customer Reviews ({reviews.length})
              </h1>
              {reviews.length === 0 ? (
                <p className="text-sm text-[#525866]">No customer reviews received yet.</p>
              ) : (
                <div className="space-y-3">
                  {reviews.map((r) => (
                    <div key={r.id} className="p-4 bg-white border border-[#E5E7EB] rounded-xl">
                      <div className="flex justify-between text-xs text-[#525866]">
                        <span className="font-semibold text-[#111318]">{r.productName}</span>
                        <span className="font-mono font-semibold text-[#111318]">
                          {r.rating}.0 ★ · {r.reviewerName}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-[#111318] mt-1">{r.title}</p>
                      <p className="text-xs text-[#525866] mt-1">{r.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'profile' && (
            <form
              onSubmit={handleSaveProfile}
              className="bg-white border border-[#E5E7EB] rounded-2xl p-6 space-y-4 max-w-2xl"
            >
              <h1 className="font-display text-2xl font-bold text-[#111318]">
                Seller Store Profile
              </h1>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#525866] mb-1">
                    Business Name
                  </label>
                  <input
                    required
                    value={profileForm.businessName}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, businessName: e.target.value })
                    }
                    className="w-full h-10 px-3 text-sm border border-[#D1D5DB] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#525866] mb-1">
                    Contact Name
                  </label>
                  <input
                    required
                    value={profileForm.contactName}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, contactName: e.target.value })
                    }
                    className="w-full h-10 px-3 text-sm border border-[#D1D5DB] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#525866] mb-1">Phone</label>
                  <input
                    required
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    className="w-full h-10 px-3 text-sm border border-[#D1D5DB] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#525866] mb-1">GSTIN</label>
                  <input
                    value={profileForm.gstin}
                    onChange={(e) => setProfileForm({ ...profileForm, gstin: e.target.value })}
                    className="w-full h-10 px-3 text-sm font-mono border border-[#D1D5DB] rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#525866] mb-1">
                    Business Address
                  </label>
                  <input
                    required
                    value={profileForm.businessAddress}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, businessAddress: e.target.value })
                    }
                    className="w-full h-10 px-3 text-sm border border-[#D1D5DB] rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#525866] mb-1">
                    Masked Settlement Reference
                  </label>
                  <input
                    value={profileForm.bankAccountMask}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, bankAccountMask: e.target.value })
                    }
                    className="w-full h-10 px-3 text-sm font-mono border border-[#D1D5DB] rounded-lg"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 text-sm font-medium bg-[#1E40AF] text-white rounded-lg"
              >
                Save Store Profile
              </button>
            </form>
          )}
        </main>
      </div>
    </div>
  );
}
