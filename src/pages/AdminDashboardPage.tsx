import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  FileText,
  FolderTree,
  IndianRupee,
  Package,
  RotateCcw,
  Settings,
  Shield,
  ShoppingCart,
  Store,
  Tag,
  Users,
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
import { formatDateShort, formatInr, formatInrExact } from '../types/jaiora';

type AdminTab =
  | 'overview'
  | 'sellers'
  | 'customers'
  | 'categories'
  | 'products'
  | 'orders'
  | 'returns'
  | 'payouts'
  | 'promotions'
  | 'audit'
  | 'settings';

export function AdminDashboardPage() {
  const { user, navigate, toast } = useApp();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<any | null>(null);
  const [sellersList, setSellersList] = useState<any[]>([]);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [categoriesList, setCategoriesList] = useState<any[]>([]);
  const [productsList, setProductsList] = useState<any[]>([]);
  const [ordersList, setOrdersList] = useState<any[]>([]);
  const [paymentsList, setPaymentsList] = useState<any[]>([]);
  const [returnsList, setReturnsList] = useState<any[]>([]);
  const [payoutsData, setPayoutsData] = useState<{ payouts: any[]; sellerBalances: any[] } | null>(
    null
  );
  const [couponsList, setCouponsList] = useState<any[]>([]);
  const [bannersList, setBannersList] = useState<any[]>([]);
  const [auditList, setAuditList] = useState<any[]>([]);
  const [settingsMap, setSettingsMap] = useState<Record<string, string>>({});

  // Forms
  const [newCategory, setNewCategory] = useState({ name: '', description: '' });
  const [newCoupon, setNewCoupon] = useState({
    code: '',
    title: '',
    discountType: 'PERCENT' as 'PERCENT' | 'FLAT',
    discountValue: '10',
    minOrderAmount: '500',
    maxDiscount: '1000',
  });
  const [recordForm, setRecordForm] = useState<{
    payoutId: number | null;
    payoutReference: string;
    payoutDate: string;
    adminNotes: string;
  }>({
    payoutId: null,
    payoutReference: '',
    payoutDate: new Date().toISOString().slice(0, 10),
    adminNotes: '',
  });
  const [manualPayout, setManualPayout] = useState({
    sellerId: '',
    amount: '',
    payoutReference: '',
    payoutDate: new Date().toISOString().slice(0, 10),
    adminNotes: '',
  });

  const isAdmin = user?.role === 'ADMIN';

  const loadTab = async (targetTab: AdminTab) => {
    if (!isAdmin) return;
    try {
      switch (targetTab) {
        case 'overview':
          setOverview(await apiRequest('/api/admin/overview'));
          break;
        case 'sellers': {
          const res = await apiRequest<{ sellers: any[] }>('/api/admin/sellers');
          setSellersList(res.sellers);
          break;
        }
        case 'customers': {
          const res = await apiRequest<{ users: any[] }>('/api/admin/customers');
          setUsersList(res.users);
          break;
        }
        case 'categories': {
          const res = await apiRequest<{ categories: any[] }>('/api/admin/categories');
          setCategoriesList(res.categories);
          break;
        }
        case 'products': {
          const res = await apiRequest<{ products: any[] }>('/api/admin/products');
          setProductsList(res.products);
          break;
        }
        case 'orders': {
          const [oRes, pRes] = await Promise.all([
            apiRequest<{ orders: any[] }>('/api/admin/orders'),
            apiRequest<{ payments: any[] }>('/api/admin/payments'),
          ]);
          setOrdersList(oRes.orders);
          setPaymentsList(pRes.payments);
          break;
        }
        case 'returns': {
          const res = await apiRequest<{ returns: any[] }>('/api/admin/returns');
          setReturnsList(res.returns);
          break;
        }
        case 'payouts':
          setPayoutsData(await apiRequest('/api/admin/payouts'));
          break;
        case 'promotions': {
          const [cRes, bRes] = await Promise.all([
            apiRequest<{ coupons: any[] }>('/api/admin/coupons'),
            apiRequest<{ banners: any[] }>('/api/admin/banners'),
          ]);
          setCouponsList(cRes.coupons);
          setBannersList(bRes.banners);
          break;
        }
        case 'audit': {
          const res = await apiRequest<{ logs: any[] }>('/api/admin/audit-logs');
          setAuditList(res.logs);
          break;
        }
        case 'settings': {
          const res = await apiRequest<{ settings: Record<string, string> }>('/api/admin/settings');
          setSettingsMap(res.settings);
          break;
        }
      }
    } catch (err: any) {
      toast(err?.message || 'Failed to load admin module.', 'error');
    }
  };

  useEffect(() => {
    loadTab(tab);
  }, [tab, isAdmin]);

  if (!user || !isAdmin) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <Shield className="w-10 h-10 text-[#B91C1C] mx-auto" />
        <h1 className="font-display text-2xl font-bold text-[#111318]">
          Administrator Access Required
        </h1>
        <p className="text-sm text-[#525866] leading-relaxed">
          Role-based access control restricts this console strictly to JAIORA Administrators. If you are setting up this marketplace for the first time, sign in and activate Admin access from My Profile.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate(user ? '/profile' : '/auth')}
            className="px-5 py-2.5 text-sm font-medium bg-[#1E40AF] text-white rounded-lg"
          >
            {user ? 'Go to My Profile' : 'Sign In'}
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="px-5 py-2.5 text-sm font-medium border border-[#D1D5DB] rounded-lg"
          >
            Return to Storefront
          </button>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview & Analytics', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'sellers', label: 'Sellers & Approvals', icon: <Store className="w-4 h-4" /> },
    { id: 'customers', label: 'Customers & Roles', icon: <Users className="w-4 h-4" /> },
    { id: 'categories', label: 'Categories', icon: <FolderTree className="w-4 h-4" /> },
    { id: 'products', label: 'Product Moderation', icon: <Package className="w-4 h-4" /> },
    { id: 'orders', label: 'Orders & Payments', icon: <ShoppingCart className="w-4 h-4" /> },
    { id: 'returns', label: 'Returns & Refunds', icon: <RotateCcw className="w-4 h-4" /> },
    { id: 'payouts', label: 'Commissions & Payouts', icon: <IndianRupee className="w-4 h-4" /> },
    { id: 'promotions', label: 'Coupons & Banners', icon: <Tag className="w-4 h-4" /> },
    { id: 'audit', label: 'Audit Logs', icon: <Activity className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings & Legal Pages', icon: <Settings className="w-4 h-4" /> },
  ];

  // Action Helpers
  const approveSeller = async (id: number) => {
    await apiRequest(`/api/admin/sellers/${id}/approve`, { method: 'POST', body: {} });
    toast('Seller approved and granted Seller Hub access.', 'success');
    loadTab('sellers');
  };

  const rejectSeller = async (id: number) => {
    await apiRequest(`/api/admin/sellers/${id}/reject`, {
      method: 'POST',
      body: { reason: 'Business verification documents require clarification.' },
    });
    toast('Seller application rejected.', 'info');
    loadTab('sellers');
  };

  const updateCommission = async (id: number, rate: number) => {
    try {
      await apiRequest(`/api/admin/sellers/${id}/commission`, {
        method: 'PATCH',
        body: { commissionRate: rate },
      });
      toast('Commission rate updated.', 'success');
      loadTab('sellers');
    } catch (err: any) {
      toast(err?.message || 'Update failed.', 'error');
    }
  };

  const updateUser = async (id: number, body: Record<string, unknown>) => {
    await apiRequest(`/api/admin/users/${id}`, { method: 'PATCH', body });
    toast('User permissions updated.', 'success');
    loadTab('customers');
  };

  const addCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/categories', { method: 'POST', body: newCategory });
      setNewCategory({ name: '', description: '' });
      toast('Category created.', 'success');
      loadTab('categories');
    } catch (err: any) {
      toast(err?.message || 'Failed to create category.', 'error');
    }
  };

  const toggleCategory = async (cat: any) => {
    await apiRequest(`/api/admin/categories/${cat.id}`, {
      method: 'PUT',
      body: { isActive: !cat.isActive },
    });
    loadTab('categories');
  };

  const deleteCategory = async (id: number) => {
    try {
      await apiRequest(`/api/admin/categories/${id}`, { method: 'DELETE' });
      toast('Category deleted.', 'info');
      loadTab('categories');
    } catch (err: any) {
      toast(err?.message || 'Cannot delete category with existing products.', 'error');
    }
  };

  const moderateProduct = async (id: number, body: Record<string, unknown>) => {
    await apiRequest(`/api/admin/products/${id}`, { method: 'PATCH', body });
    toast('Product updated.', 'success');
    loadTab('products');
  };

  const updateOrderStatus = async (id: number, status: string) => {
    await apiRequest(`/api/admin/orders/${id}/status`, { method: 'PATCH', body: { status } });
    toast(`Order updated to ${status}.`, 'success');
    loadTab('orders');
  };

  const updateReturn = async (id: number, status: string, refundStatus: string) => {
    await apiRequest(`/api/admin/returns/${id}`, {
      method: 'PATCH',
      body: { status, refundStatus },
    });
    toast('Return & refund status updated.', 'success');
    loadTab('returns');
  };

  const handleRecordPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recordForm.payoutId) return;
    try {
      await apiRequest(`/api/admin/payouts/${recordForm.payoutId}/record`, {
        method: 'POST',
        body: {
          payoutReference: recordForm.payoutReference,
          payoutDate: recordForm.payoutDate,
          adminNotes: recordForm.adminNotes,
        },
      });
      toast('Manual payout recorded in seller ledger.', 'success');
      setRecordForm({
        payoutId: null,
        payoutReference: '',
        payoutDate: new Date().toISOString().slice(0, 10),
        adminNotes: '',
      });
      loadTab('payouts');
    } catch (err: any) {
      toast(err?.message || 'Could not record payout.', 'error');
    }
  };

  const handleManualPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/payouts/manual', {
        method: 'POST',
        body: {
          sellerId: Number(manualPayout.sellerId),
          amount: Number(manualPayout.amount),
          payoutReference: manualPayout.payoutReference,
          payoutDate: manualPayout.payoutDate,
          adminNotes: manualPayout.adminNotes,
        },
      });
      toast('Direct manual payout recorded.', 'success');
      setManualPayout({
        sellerId: '',
        amount: '',
        payoutReference: '',
        payoutDate: new Date().toISOString().slice(0, 10),
        adminNotes: '',
      });
      loadTab('payouts');
    } catch (err: any) {
      toast(err?.message || 'Failed to record manual payout.', 'error');
    }
  };

  const createCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/coupons', {
        method: 'POST',
        body: {
          code: newCoupon.code,
          title: newCoupon.title,
          discountType: newCoupon.discountType,
          discountValue: Number(newCoupon.discountValue),
          minOrderAmount: Number(newCoupon.minOrderAmount),
          maxDiscount: newCoupon.maxDiscount ? Number(newCoupon.maxDiscount) : null,
        },
      });
      setNewCoupon({
        code: '',
        title: '',
        discountType: 'PERCENT',
        discountValue: '10',
        minOrderAmount: '500',
        maxDiscount: '1000',
      });
      toast('Coupon created.', 'success');
      loadTab('promotions');
    } catch (err: any) {
      toast(err?.message || 'Failed to create coupon.', 'error');
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        body: { settings: settingsMap },
      });
      toast('Marketplace settings and legal pages saved.', 'success');
    } catch (err: any) {
      toast(err?.message || 'Save failed.', 'error');
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* Admin Sidebar */}
        <aside className="w-full lg:w-64 shrink-0 bg-[#F6F7F9] border border-[#E5E7EB] rounded-2xl p-4 space-y-4">
          <div className="px-2 pb-3 border-b border-[#E5E7EB]">
            <p className="text-[11px] font-semibold text-[#1E40AF]">JAIORA Governance</p>
            <p className="font-display text-base font-bold text-[#111318] mt-0.5">
              Admin Dashboard
            </p>
            <p className="text-xs text-[#525866] truncate">{user.email}</p>
          </div>
          <nav className="space-y-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2.5 transition-colors ${
                  tab === item.id
                    ? 'bg-[#111318] text-white'
                    : 'text-[#525866] hover:bg-white hover:text-[#111318]'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => navigate('/support')}
              className="w-full px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2.5 text-[#1E40AF] hover:bg-white"
            >
              <FileText className="w-4 h-4" />
              Open Support Desk →
            </button>
          </nav>
        </aside>

        {/* Admin Content Viewport */}
        <main className="flex-1 min-w-0 w-full space-y-6">
          {tab === 'overview' && overview && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#111318]">
                  Marketplace Overview
                </h1>
                <p className="text-xs text-[#525866] mt-0.5">
                  Live PostgreSQL KPIs across customers, sellers, commissions, payouts, and support.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                {[
                  { label: 'Total Revenue', value: formatInr(overview.metrics.totalRevenue) },
                  {
                    label: 'Platform Commissions',
                    value: formatInr(overview.metrics.platformCommissions),
                  },
                  { label: 'Total Orders', value: String(overview.metrics.totalOrders) },
                  { label: 'Approved Sellers', value: String(overview.metrics.totalSellers) },
                  {
                    label: 'Pending Approvals',
                    value: String(overview.metrics.pendingSellerApprovals),
                  },
                  { label: 'Total Customers', value: String(overview.metrics.totalCustomers) },
                  { label: 'Catalog Products', value: String(overview.metrics.totalProducts) },
                  { label: 'Low-Stock Items', value: String(overview.metrics.lowStockProducts) },
                  { label: 'Pending Payouts', value: formatInr(overview.metrics.pendingPayouts) },
                  { label: 'Open Tickets', value: String(overview.metrics.openSupportTickets) },
                ].map((m) => (
                  <div key={m.label} className="p-4 bg-white border border-[#E5E7EB] rounded-xl">
                    <p className="text-xs text-[#525866]">{m.label}</p>
                    <p className="font-mono tabular-nums text-lg font-bold text-[#111318] mt-1">
                      {m.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="p-6 bg-white border border-[#E5E7EB] rounded-2xl">
                <h2 className="font-display text-base font-bold text-[#111318] mb-4">
                  Revenue &amp; Commission Analytics (INR ₹)
                </h2>
                {overview.salesAnalytics.length > 0 ? (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={overview.salesAnalytics}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                        <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(val: any) => formatInr(Number(val))} />
                        <Bar dataKey="revenue" name="GMV Revenue" fill="#1E40AF" radius={[4, 4, 0, 0]} />
                        <Bar
                          dataKey="commission"
                          name="Platform Commission"
                          fill="#15803D"
                          radius={[4, 4, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="text-sm text-[#525866] py-8 text-center">
                    Place a customer order to see live GMV and commission trends here.
                  </p>
                )}
              </div>

              {/* Recent Transactional Email Log (Dev Mode Verification) */}
              <div className="bg-white border border-[#E5E7EB] rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold text-[#111318]">
                    Recent JAIORA Transactional Email Dispatches
                  </h2>
                  <span className="text-xs text-[#6B7280]">SMTP / Dev Preview Log</span>
                </div>
                <div className="divide-y divide-[#F3F4F6] text-xs">
                  {(overview.recentEmailLogs || []).length === 0 ? (
                    <p className="p-5 text-[#525866]">No emails dispatched in this session yet.</p>
                  ) : (
                    overview.recentEmailLogs.map((m: any) => (
                      <div key={m.id} className="p-4 flex justify-between gap-4">
                        <div>
                          <p className="font-semibold text-[#111318]">{m.subject}</p>
                          <p className="text-[#525866] mt-0.5">To: {m.to}</p>
                          <p className="text-[#6B7280] mt-0.5">{m.body}</p>
                        </div>
                        <span className="font-mono text-[11px] text-[#6B7280] shrink-0">
                          {m.mode}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'sellers' && (
            <div className="space-y-4">
              <h1 className="font-display text-2xl font-bold text-[#111318]">
                Seller Approvals &amp; Commission Governance ({sellersList.length})
              </h1>
              <div className="bg-white border border-[#E5E7EB] rounded-2xl overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-[#F6F7F9] text-left text-[#525866]">
                      <th className="py-3 px-4">Business</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Sales</th>
                      <th className="py-3 px-4 text-right">Commission %</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {sellersList.map((s) => (
                      <tr key={s.id}>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-[#111318]">{s.businessName}</p>
                          <p className="text-[#525866]">
                            {s.contactName} · {s.email} · {s.phone}
                          </p>
                          <p className="text-[#6B7280]">{s.businessAddress}</p>
                        </td>
                        <td className="py-3 px-4 font-semibold">{s.approvalStatus}</td>
                        <td className="py-3 px-4 text-right font-mono">
                          {formatInr(s.financials.totalSales)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <input
                            type="number"
                            min={0}
                            max={50}
                            step="0.5"
                            defaultValue={s.commissionRate}
                            onBlur={(e) => updateCommission(s.id, Number(e.target.value))}
                            className="w-16 h-8 px-2 text-right font-mono border border-[#D1D5DB] rounded"
                          />
                        </td>
                        <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                          {s.approvalStatus !== 'APPROVED' && (
                            <button
                              type="button"
                              onClick={() => approveSeller(s.id)}
                              className="px-3 py-1.5 bg-[#15803D] text-white rounded-md font-medium"
                            >
                              Approve
                            </button>
                          )}
                          {s.approvalStatus === 'PENDING' && (
                            <button
                              type="button"
                              onClick={() => rejectSeller(s.id)}
                              className="px-3 py-1.5 bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] rounded-md font-medium"
                            >
                              Reject
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'customers' && (
            <div className="space-y-4">
              <h1 className="font-display text-2xl font-bold text-[#111318]">
                Customers &amp; Role-Based Access Control ({usersList.length})
              </h1>
              <div className="bg-white border border-[#E5E7EB] rounded-2xl overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-[#F6F7F9] text-left text-[#525866]">
                      <th className="py-3 px-4">User</th>
                      <th className="py-3 px-4">Auth</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {usersList.map((u) => (
                      <tr key={u.id}>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-[#111318]">{u.fullName}</p>
                          <p className="text-[#525866]">{u.email}</p>
                        </td>
                        <td className="py-3 px-4">
                          {u.authProvider} · {u.isEmailVerified ? 'Verified' : 'Pending OTP'}
                        </td>
                        <td className="py-3 px-4">
                          <select
                            value={u.role}
                            onChange={(e) => updateUser(u.id, { role: e.target.value })}
                            className="h-8 px-2 border border-[#D1D5DB] rounded"
                          >
                            {['CUSTOMER', 'SELLER', 'SUPPORT_AGENT', 'ADMIN'].map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => updateUser(u.id, { isActive: !u.isActive })}
                            className={`font-medium ${
                              u.isActive ? 'text-[#15803D]' : 'text-[#B91C1C]'
                            }`}
                          >
                            {u.isActive ? 'Active (Suspend)' : 'Suspended (Restore)'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'categories' && (
            <div className="space-y-6">
              <h1 className="font-display text-2xl font-bold text-[#111318]">
                Category Management ({categoriesList.length})
              </h1>
              <form
                onSubmit={addCategory}
                className="p-4 bg-[#F6F7F9] border border-[#E5E7EB] rounded-2xl flex flex-col sm:flex-row gap-3"
              >
                <input
                  required
                  value={newCategory.name}
                  onChange={(e) => setNewCategory({ ...newCategory, name: e.target.value })}
                  placeholder="New Category Name"
                  className="h-10 px-3 text-sm bg-white border border-[#D1D5DB] rounded-lg flex-1"
                />
                <input
                  value={newCategory.description}
                  onChange={(e) =>
                    setNewCategory({ ...newCategory, description: e.target.value })
                  }
                  placeholder="Short Description"
                  className="h-10 px-3 text-sm bg-white border border-[#D1D5DB] rounded-lg flex-1"
                />
                <button
                  type="submit"
                  className="h-10 px-5 text-xs font-medium bg-[#1E40AF] text-white rounded-lg"
                >
                  Add Category
                </button>
              </form>

              <div className="bg-white border border-[#E5E7EB] rounded-2xl overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-[#F6F7F9] text-left text-[#525866]">
                      <th className="py-3 px-4">Name</th>
                      <th className="py-3 px-4">Slug</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {categoriesList.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2.5 px-4 font-semibold text-[#111318]">{c.name}</td>
                        <td className="py-2.5 px-4 font-mono text-[#525866]">{c.slug}</td>
                        <td className="py-2.5 px-4">{c.isActive ? 'Active' : 'Inactive'}</td>
                        <td className="py-2.5 px-4 text-right space-x-3">
                          <button
                            type="button"
                            onClick={() => toggleCategory(c)}
                            className="text-[#1E40AF] font-medium hover:underline"
                          >
                            {c.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteCategory(c.id)}
                            className="text-[#B91C1C] font-medium hover:underline"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'products' && (
            <div className="space-y-4">
              <h1 className="font-display text-2xl font-bold text-[#111318]">
                Marketplace Product Moderation ({productsList.length})
              </h1>
              <div className="bg-white border border-[#E5E7EB] rounded-2xl overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-[#F6F7F9] text-left text-[#525866]">
                      <th className="py-3 px-4">Product</th>
                      <th className="py-3 px-4">Seller</th>
                      <th className="py-3 px-4 text-right">Price</th>
                      <th className="py-3 px-4">Moderation</th>
                      <th className="py-3 px-4 text-right">Merchandising</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {productsList.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-[#111318]">{p.name}</p>
                          <p className="text-[#6B7280]">
                            {p.categoryName} · Stock {p.stock}
                          </p>
                        </td>
                        <td className="py-3 px-4">{p.sellerName}</td>
                        <td className="py-3 px-4 text-right font-mono">
                          {formatInr(p.discountedPrice)}
                        </td>
                        <td className="py-3 px-4">
                          <select
                            value={p.moderationStatus}
                            onChange={(e) =>
                              moderateProduct(p.id, { moderationStatus: e.target.value })
                            }
                            className="h-8 px-2 border border-[#D1D5DB] rounded"
                          >
                            <option value="APPROVED">APPROVED</option>
                            <option value="PENDING">PENDING</option>
                            <option value="REJECTED">REJECTED</option>
                          </select>
                        </td>
                        <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => moderateProduct(p.id, { isFeatured: !p.isFeatured })}
                            className={`px-2 py-1 rounded border ${
                              p.isFeatured
                                ? 'bg-[#111318] text-white border-[#111318]'
                                : 'border-[#D1D5DB]'
                            }`}
                          >
                            Featured
                          </button>
                          <button
                            type="button"
                            onClick={() => moderateProduct(p.id, { isFlashDeal: !p.isFlashDeal })}
                            className={`px-2 py-1 rounded border ${
                              p.isFlashDeal
                                ? 'bg-[#1E40AF] text-white border-[#1E40AF]'
                                : 'border-[#D1D5DB]'
                            }`}
                          >
                            Flash Deal
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'orders' && (
            <div className="space-y-6">
              <h1 className="font-display text-2xl font-bold text-[#111318]">
                Orders &amp; Payment Ledger
              </h1>

              <div className="bg-white border border-[#E5E7EB] rounded-2xl overflow-x-auto">
                <div className="px-5 py-3.5 border-b border-[#E5E7EB] font-display text-sm font-bold">
                  Customer Orders ({ordersList.length})
                </div>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-[#F6F7F9] text-left text-[#525866]">
                      <th className="py-3 px-4">Order</th>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Payment</th>
                      <th className="py-3 px-4 text-right">Total</th>
                      <th className="py-3 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {ordersList.map((o) => (
                      <tr key={o.id}>
                        <td className="py-3 px-4 font-mono font-semibold">
                          <button
                            type="button"
                            onClick={() => navigate(`/orders/${o.id}`)}
                            className="text-[#1E40AF] hover:underline"
                          >
                            {o.orderNumber}
                          </button>
                        </td>
                        <td className="py-3 px-4">
                          {o.customerName} ({o.customerEmail})
                        </td>
                        <td className="py-3 px-4">
                          {o.paymentMethod} · {o.paymentStatus}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold">
                          {formatInrExact(o.totalAmount)}
                        </td>
                        <td className="py-3 px-4">
                          <select
                            value={o.status}
                            onChange={(e) => updateOrderStatus(o.id, e.target.value)}
                            className="h-8 px-2 border border-[#D1D5DB] rounded"
                          >
                            {[
                              'Order Placed',
                              'Order Confirmed',
                              'Processing',
                              'Packed',
                              'Shipped',
                              'Out for Delivery',
                              'Delivered',
                              'Cancelled',
                              'Returned',
                              'Refund Initiated',
                              'Refund Completed',
                            ].map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="bg-white border border-[#E5E7EB] rounded-2xl overflow-x-auto">
                <div className="px-5 py-3.5 border-b border-[#E5E7EB] font-display text-sm font-bold">
                  Payment Transactions ({paymentsList.length})
                </div>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-[#F6F7F9] text-left text-[#525866]">
                      <th className="py-2.5 px-4">Ref</th>
                      <th className="py-2.5 px-4">Order</th>
                      <th className="py-2.5 px-4">Mode</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {paymentsList.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 px-4 font-mono">{p.transactionRef}</td>
                        <td className="py-2.5 px-4 font-mono">{p.orderNumber}</td>
                        <td className="py-2.5 px-4">{p.gatewayMode}</td>
                        <td className="py-2.5 px-4 font-semibold">{p.status}</td>
                        <td className="py-2.5 px-4 text-right font-mono">
                          {formatInrExact(p.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'returns' && (
            <div className="space-y-4">
              <h1 className="font-display text-2xl font-bold text-[#111318]">
                Returns &amp; Refunds Management ({returnsList.length})
              </h1>
              <div className="bg-white border border-[#E5E7EB] rounded-2xl overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-[#F6F7F9] text-left text-[#525866]">
                      <th className="py-3 px-4">Order</th>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Type &amp; Reason</th>
                      <th className="py-3 px-4 text-right">Refund</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {returnsList.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-[#525866]">
                          No return or refund requests submitted yet.
                        </td>
                      </tr>
                    ) : (
                      returnsList.map((r) => (
                        <tr key={r.id}>
                          <td className="py-3 px-4 font-mono font-semibold">{r.orderNumber}</td>
                          <td className="py-3 px-4">{r.customerName}</td>
                          <td className="py-3 px-4">
                            <p className="font-semibold">
                              {r.type} · {r.status} (Refund: {r.refundStatus})
                            </p>
                            <p className="text-[#525866]">{r.reason}</p>
                          </td>
                          <td className="py-3 px-4 text-right font-mono">
                            {formatInrExact(r.refundAmount)}
                          </td>
                          <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                            {r.status === 'REQUESTED' && (
                              <button
                                type="button"
                                onClick={() => updateReturn(r.id, 'APPROVED', 'INITIATED')}
                                className="px-2.5 py-1 bg-[#1E40AF] text-white rounded"
                              >
                                Approve &amp; Initiate Refund
                              </button>
                            )}
                            {r.refundStatus !== 'COMPLETED' && (
                              <button
                                type="button"
                                onClick={() => updateReturn(r.id, 'COMPLETED', 'COMPLETED')}
                                className="px-2.5 py-1 bg-[#15803D] text-white rounded"
                              >
                                Complete Refund
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'payouts' && payoutsData && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#111318]">
                  Seller Balances &amp; Recorded Payout Management
                </h1>
                <p className="text-xs text-[#525866] mt-1">
                  Phase 1 settlements are manually recorded ledger entries — never automatic bank transfers. Every recorded payout appends an immutable debit to the seller financial ledger.
                </p>
              </div>

              {/* Seller Balances */}
              <div className="bg-white border border-[#E5E7EB] rounded-2xl overflow-x-auto">
                <div className="px-5 py-3.5 border-b border-[#E5E7EB] font-display text-sm font-bold">
                  Approved Seller Financial Balances
                </div>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-[#F6F7F9] text-left text-[#525866]">
                      <th className="py-2.5 px-4">Seller</th>
                      <th className="py-2.5 px-4 text-right">Sales</th>
                      <th className="py-2.5 px-4 text-right">Commission</th>
                      <th className="py-2.5 px-4 text-right">Net Earnings</th>
                      <th className="py-2.5 px-4 text-right">Recorded Paid</th>
                      <th className="py-2.5 px-4 text-right">Available</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {payoutsData.sellerBalances.map((sb) => (
                      <tr key={sb.sellerId}>
                        <td className="py-2.5 px-4 font-semibold text-[#111318]">
                          {sb.businessName}{' '}
                          <span className="font-mono font-normal text-[#6B7280]">
                            ({sb.commissionRate}%)
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono">
                          {formatInrExact(sb.totalSales)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-[#15803D]">
                          {formatInrExact(sb.platformCommission)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono">
                          {formatInrExact(sb.netEarnings)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono">
                          {formatInrExact(sb.recordedPaidPayout)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-[#1E40AF]">
                          {formatInrExact(sb.availableBalance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Payout Requests */}
              <div className="bg-white border border-[#E5E7EB] rounded-2xl overflow-x-auto">
                <div className="px-5 py-3.5 border-b border-[#E5E7EB] font-display text-sm font-bold">
                  Payout Requests &amp; Settlement History
                </div>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-[#F6F7F9] text-left text-[#525866]">
                      <th className="py-2.5 px-4">Seller</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4">Reference / Date</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {payoutsData.payouts.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-[#525866]">
                          No payout requests yet.
                        </td>
                      </tr>
                    ) : (
                      payoutsData.payouts.map((p) => (
                        <tr key={p.id}>
                          <td className="py-2.5 px-4 font-semibold">{p.sellerName}</td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold">
                            {formatInrExact(p.amount)}
                          </td>
                          <td className="py-2.5 px-4 font-medium">{p.status}</td>
                          <td className="py-2.5 px-4 font-mono">
                            {p.payoutReference ? `${p.payoutReference} (${p.payoutDate})` : '—'}
                          </td>
                          <td className="py-2.5 px-4 text-right space-x-2 whitespace-nowrap">
                            {p.status === 'Payout Requested' && (
                              <>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await apiRequest(`/api/admin/payouts/${p.id}/approve`, {
                                      method: 'POST',
                                      body: {},
                                    });
                                    toast('Payout approved.', 'success');
                                    loadTab('payouts');
                                  }}
                                  className="px-2.5 py-1 bg-[#1E40AF] text-white rounded"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await apiRequest(`/api/admin/payouts/${p.id}/reject`, {
                                      method: 'POST',
                                      body: { reason: 'Pending reconciliation review' },
                                    });
                                    toast('Payout rejected.', 'info');
                                    loadTab('payouts');
                                  }}
                                  className="px-2.5 py-1 bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] rounded"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            {(p.status === 'Payout Requested' ||
                              p.status === 'Payout Approved') && (
                              <button
                                type="button"
                                onClick={() =>
                                  setRecordForm({
                                    payoutId: p.id,
                                    payoutReference: `SET-${Date.now().toString().slice(-6)}`,
                                    payoutDate: new Date().toISOString().slice(0, 10),
                                    adminNotes: '',
                                  })
                                }
                                className="px-2.5 py-1 bg-[#15803D] text-white rounded"
                              >
                                Record Payout
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {recordForm.payoutId && (
                <form
                  onSubmit={handleRecordPayout}
                  className="p-5 bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl space-y-3"
                >
                  <h2 className="font-display text-sm font-bold text-[#1E3A8A]">
                    Record Manual Payout Entry (Request #{recordForm.payoutId})
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      required
                      value={recordForm.payoutReference}
                      onChange={(e) =>
                        setRecordForm({ ...recordForm, payoutReference: e.target.value })
                      }
                      placeholder="Settlement Reference (e.g. NEFT-REC-001)"
                      className="h-9 px-3 text-xs font-mono bg-white border border-[#D1D5DB] rounded-lg"
                    />
                    <input
                      type="date"
                      required
                      value={recordForm.payoutDate}
                      onChange={(e) =>
                        setRecordForm({ ...recordForm, payoutDate: e.target.value })
                      }
                      className="h-9 px-3 text-xs bg-white border border-[#D1D5DB] rounded-lg"
                    />
                    <input
                      value={recordForm.adminNotes}
                      onChange={(e) =>
                        setRecordForm({ ...recordForm, adminNotes: e.target.value })
                      }
                      placeholder="Admin Notes"
                      className="h-9 px-3 text-xs bg-white border border-[#D1D5DB] rounded-lg"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-medium bg-[#15803D] text-white rounded-lg"
                    >
                      Confirm &amp; Record Manual Payout
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecordForm({ ...recordForm, payoutId: null })}
                      className="px-4 py-2 text-xs text-[#525866]"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {/* Direct Manual Payout Form */}
              <form
                onSubmit={handleManualPayout}
                className="p-5 bg-[#F6F7F9] border border-[#E5E7EB] rounded-2xl space-y-3"
              >
                <h2 className="font-display text-sm font-bold text-[#111318]">
                  Record Direct Manual Payout for Seller
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <select
                    required
                    value={manualPayout.sellerId}
                    onChange={(e) =>
                      setManualPayout({ ...manualPayout, sellerId: e.target.value })
                    }
                    className="h-9 px-3 text-xs bg-white border border-[#D1D5DB] rounded-lg"
                  >
                    <option value="">Select Seller</option>
                    {payoutsData.sellerBalances.map((sb) => (
                      <option key={sb.sellerId} value={sb.sellerId}>
                        {sb.businessName} (Avail: {formatInr(sb.availableBalance)})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    required
                    min={1}
                    step="0.01"
                    value={manualPayout.amount}
                    onChange={(e) => setManualPayout({ ...manualPayout, amount: e.target.value })}
                    placeholder="Amount (₹)"
                    className="h-9 px-3 text-xs font-mono bg-white border border-[#D1D5DB] rounded-lg"
                  />
                  <input
                    required
                    value={manualPayout.payoutReference}
                    onChange={(e) =>
                      setManualPayout({ ...manualPayout, payoutReference: e.target.value })
                    }
                    placeholder="Manual Ref ID"
                    className="h-9 px-3 text-xs font-mono bg-white border border-[#D1D5DB] rounded-lg"
                  />
                  <button
                    type="submit"
                    className="h-9 px-4 text-xs font-medium bg-[#111318] text-white rounded-lg"
                  >
                    Record Manual Entry
                  </button>
                </div>
              </form>
            </div>
          )}

          {tab === 'promotions' && (
            <div className="space-y-6">
              <h1 className="font-display text-2xl font-bold text-[#111318]">
                Coupons &amp; Storefront Banners
              </h1>

              <form
                onSubmit={createCoupon}
                className="p-5 bg-[#F6F7F9] border border-[#E5E7EB] rounded-2xl grid grid-cols-1 sm:grid-cols-3 gap-3"
              >
                <input
                  required
                  value={newCoupon.code}
                  onChange={(e) =>
                    setNewCoupon({ ...newCoupon, code: e.target.value.toUpperCase() })
                  }
                  placeholder="Code (e.g. DIWALI20)"
                  className="h-9 px-3 text-xs font-mono bg-white border border-[#D1D5DB] rounded-lg"
                />
                <input
                  required
                  value={newCoupon.title}
                  onChange={(e) => setNewCoupon({ ...newCoupon, title: e.target.value })}
                  placeholder="Offer description"
                  className="h-9 px-3 text-xs bg-white border border-[#D1D5DB] rounded-lg sm:col-span-2"
                />
                <select
                  value={newCoupon.discountType}
                  onChange={(e) =>
                    setNewCoupon({ ...newCoupon, discountType: e.target.value as any })
                  }
                  className="h-9 px-3 text-xs bg-white border border-[#D1D5DB] rounded-lg"
                >
                  <option value="PERCENT">Percentage (%)</option>
                  <option value="FLAT">Flat Discount (₹)</option>
                </select>
                <input
                  type="number"
                  required
                  value={newCoupon.discountValue}
                  onChange={(e) => setNewCoupon({ ...newCoupon, discountValue: e.target.value })}
                  placeholder="Value"
                  className="h-9 px-3 text-xs font-mono bg-white border border-[#D1D5DB] rounded-lg"
                />
                <button
                  type="submit"
                  className="h-9 px-4 text-xs font-medium bg-[#1E40AF] text-white rounded-lg"
                >
                  Create Coupon
                </button>
              </form>

              <div className="bg-white border border-[#E5E7EB] rounded-2xl overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-[#F6F7F9] text-left text-[#525866]">
                      <th className="py-2.5 px-4">Code</th>
                      <th className="py-2.5 px-4">Description</th>
                      <th className="py-2.5 px-4">Used</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {couponsList.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2.5 px-4 font-mono font-bold">{c.code}</td>
                        <td className="py-2.5 px-4">{c.title}</td>
                        <td className="py-2.5 px-4 font-mono">
                          {c.usedCount}/{c.usageLimit}
                        </td>
                        <td className="py-2.5 px-4 text-right space-x-3">
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/admin/coupons/${c.id}`, {
                                method: 'PATCH',
                                body: { isActive: !c.isActive },
                              });
                              loadTab('promotions');
                            }}
                            className="text-[#1E40AF] font-medium"
                          >
                            {c.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/admin/coupons/${c.id}`, { method: 'DELETE' });
                              loadTab('promotions');
                            }}
                            className="text-[#B91C1C]"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 space-y-3">
                <h2 className="font-display text-sm font-bold">Active Banners ({bannersList.length})</h2>
                {bannersList.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-4 text-xs py-2 border-b border-[#F3F4F6] last:border-0"
                  >
                    <div>
                      <p className="font-semibold text-[#111318]">{b.title}</p>
                      <p className="text-[#525866]">{b.subtitle}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/admin/banners/${b.id}`, {
                          method: 'PATCH',
                          body: { isActive: !b.isActive },
                        });
                        loadTab('promotions');
                      }}
                      className="text-[#1E40AF] font-medium shrink-0"
                    >
                      {b.isActive ? 'Active (Disable)' : 'Disabled (Enable)'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'audit' && (
            <div className="space-y-4">
              <h1 className="font-display text-2xl font-bold text-[#111318]">
                Financial &amp; Administrative Audit Logs
              </h1>
              <div className="bg-white border border-[#E5E7EB] rounded-2xl overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-[#F6F7F9] text-left text-[#525866]">
                      <th className="py-2.5 px-4">Timestamp</th>
                      <th className="py-2.5 px-4">Actor</th>
                      <th className="py-2.5 px-4">Action</th>
                      <th className="py-2.5 px-4">Entity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {auditList.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-[#525866]">
                          Administrative actions will be recorded here automatically.
                        </td>
                      </tr>
                    ) : (
                      auditList.map((log) => (
                        <tr key={log.id}>
                          <td className="py-2.5 px-4 font-mono whitespace-nowrap">
                            {formatDateShort(log.createdAt)}
                          </td>
                          <td className="py-2.5 px-4">{log.actorEmail}</td>
                          <td className="py-2.5 px-4 font-mono font-semibold">{log.action}</td>
                          <td className="py-2.5 px-4 font-mono text-[#525866]">
                            {log.entityType} #{log.entityId}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <form onSubmit={saveSettings} className="space-y-6">
              <div className="flex items-center justify-between">
                <h1 className="font-display text-2xl font-bold text-[#111318]">
                  Website Settings &amp; Editable Legal Pages
                </h1>
                <button
                  type="submit"
                  className="px-5 py-2.5 text-sm font-medium bg-[#1E40AF] text-white rounded-lg"
                >
                  Save All Changes
                </button>
              </div>

              <div className="p-6 bg-white border border-[#E5E7EB] rounded-2xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { key: 'default_commission_rate', label: 'Default Seller Commission (%)' },
                  { key: 'free_delivery_threshold', label: 'Free Delivery Above (₹)' },
                  { key: 'standard_delivery_fee', label: 'Standard Delivery Fee (₹)' },
                  { key: 'gst_rate_percent', label: 'Included GST Rate (%)' },
                ].map((f) => (
                  <div key={f.key}>
                    <label className="block text-xs font-semibold text-[#525866] mb-1">
                      {f.label}
                    </label>
                    <input
                      value={settingsMap[f.key] || ''}
                      onChange={(e) =>
                        setSettingsMap({ ...settingsMap, [f.key]: e.target.value })
                      }
                      className="w-full h-10 px-3 text-sm font-mono border border-[#D1D5DB] rounded-lg"
                    />
                  </div>
                ))}
              </div>

              <div className="p-6 bg-white border border-[#E5E7EB] rounded-2xl space-y-4">
                <h2 className="font-display text-base font-bold text-[#111318]">
                  Editable Business &amp; Legal Pages
                </h2>
                {[
                  { key: 'page_about', label: 'About JAIORA' },
                  { key: 'page_contact', label: 'Contact Us' },
                  { key: 'page_privacy', label: 'Privacy Policy' },
                  { key: 'page_terms', label: 'Terms and Conditions' },
                  { key: 'page_shipping', label: 'Shipping Policy' },
                  { key: 'page_cancellation', label: 'Cancellation Policy' },
                  { key: 'page_returns', label: 'Return and Refund Policy' },
                  { key: 'page_seller_terms', label: 'Seller Terms and Conditions' },
                  { key: 'page_faq', label: 'Frequently Asked Questions' },
                ].map((pg) => (
                  <div key={pg.key}>
                    <label className="block text-xs font-semibold text-[#525866] mb-1">
                      {pg.label}
                    </label>
                    <textarea
                      rows={3}
                      value={settingsMap[pg.key] || ''}
                      onChange={(e) =>
                        setSettingsMap({ ...settingsMap, [pg.key]: e.target.value })
                      }
                      className="w-full p-3 text-sm border border-[#D1D5DB] rounded-lg"
                    />
                  </div>
                ))}
              </div>
            </form>
          )}
        </main>
      </div>
    </div>
  );
}
