import React, { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  LifeBuoy,
  MapPin,
  Plus,
  Send,
  Shield,
  Star,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import { formatDateShort, type AddressItem, type NotificationItem } from '../types/jaiora';

// ==================================================
// ADDRESS BOOK PAGE
// ==================================================

export function AddressesPage() {
  const { user, navigate, toast } = useApp();
  const [list, setList] = useState<AddressItem[]>([]);
  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    line1: '',
    line2: '',
    city: '',
    state: '',
    pincode: '',
    label: 'Home' as 'Home' | 'Work' | 'Other',
  });

  const load = async () => {
    if (!user) return;
    const res = await apiRequest<{ addresses: AddressItem[] }>('/api/addresses');
    setList(res.addresses);
  };

  useEffect(() => {
    load();
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold">Sign in to manage addresses</h1>
        <button
          type="button"
          onClick={() => navigate('/auth')}
          className="mt-5 px-5 py-2.5 text-sm font-medium bg-[#1E40AF] text-white rounded-lg"
        >
          Sign In
        </button>
      </div>
    );
  }

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/addresses', { method: 'POST', body: form });
      toast('Address saved.', 'success');
      setForm({
        fullName: '',
        phone: '',
        line1: '',
        line2: '',
        city: '',
        state: '',
        pincode: '',
        label: 'Home',
      });
      await load();
    } catch (err: any) {
      toast(err?.message || 'Could not save address.', 'error');
    }
  };

  const setDefault = async (id: number) => {
    await apiRequest(`/api/addresses/${id}/default`, { method: 'POST' });
    toast('Default address updated.', 'success');
    await load();
  };

  const remove = async (id: number) => {
    await apiRequest(`/api/addresses/${id}`, { method: 'DELETE' });
    toast('Address deleted.', 'info');
    await load();
  };

  return (
    <div className="max-w-[1100px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold text-[#111318]">My Delivery Addresses</h1>
        <p className="text-sm text-[#525866] mt-1">
          Manage your saved shipping locations across India.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-4">
          {list.length === 0 ? (
            <div className="p-8 bg-[#F6F7F9] border border-[#E5E7EB] rounded-xl text-sm text-[#525866]">
              No saved addresses yet. Add your primary delivery address on the right.
            </div>
          ) : (
            list.map((addr) => (
              <div
                key={addr.id}
                className="p-5 bg-white border border-[#E5E7EB] rounded-xl flex justify-between gap-4"
              >
                <div className="space-y-1 text-sm">
                  <p className="font-semibold text-[#111318]">
                    {addr.fullName} · {addr.label}
                    {addr.isDefault && (
                      <span className="ml-2 text-xs font-medium text-[#1E40AF]">(Default)</span>
                    )}
                  </p>
                  <p className="text-[#525866]">
                    {addr.line1}
                    {addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}, {addr.state} —{' '}
                    <span className="font-mono text-[#111318]">{addr.pincode}</span>
                  </p>
                  <p className="font-mono text-xs text-[#6B7280]">{addr.phone}</p>
                </div>
                <div className="flex flex-col items-end gap-2 text-xs shrink-0">
                  {!addr.isDefault && (
                    <button
                      type="button"
                      onClick={() => setDefault(addr.id)}
                      className="text-[#1E40AF] font-medium hover:underline"
                    >
                      Set Default
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => remove(addr.id)}
                    className="text-[#B91C1C] inline-flex items-center gap-1 hover:underline"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={handleAdd}
          className="lg:col-span-5 p-6 bg-[#F6F7F9] border border-[#E5E7EB] rounded-2xl space-y-3"
        >
          <h2 className="font-display text-base font-bold text-[#111318] flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#1E40AF]" />
            Add New Address
          </h2>
          <input
            required
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            placeholder="Full Name"
            className="w-full h-10 px-3 text-sm bg-white border border-[#D1D5DB] rounded-lg"
          />
          <input
            required
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            placeholder="Mobile Number"
            className="w-full h-10 px-3 text-sm bg-white border border-[#D1D5DB] rounded-lg"
          />
          <input
            required
            value={form.line1}
            onChange={(e) => setForm({ ...form, line1: e.target.value })}
            placeholder="House / Flat, Street Address"
            className="w-full h-10 px-3 text-sm bg-white border border-[#D1D5DB] rounded-lg"
          />
          <input
            value={form.line2}
            onChange={(e) => setForm({ ...form, line2: e.target.value })}
            placeholder="Landmark / Locality (Optional)"
            className="w-full h-10 px-3 text-sm bg-white border border-[#D1D5DB] rounded-lg"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              required
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              placeholder="City"
              className="h-10 px-3 text-sm bg-white border border-[#D1D5DB] rounded-lg"
            />
            <input
              required
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
              placeholder="State"
              className="h-10 px-3 text-sm bg-white border border-[#D1D5DB] rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              required
              maxLength={6}
              value={form.pincode}
              onChange={(e) => setForm({ ...form, pincode: e.target.value.replace(/\D/g, '') })}
              placeholder="6-Digit PIN"
              className="h-10 px-3 text-sm bg-white border border-[#D1D5DB] rounded-lg font-mono"
            />
            <select
              value={form.label}
              onChange={(e) => setForm({ ...form, label: e.target.value as any })}
              className="h-10 px-3 text-sm bg-white border border-[#D1D5DB] rounded-lg"
            >
              <option value="Home">Home</option>
              <option value="Work">Work</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <button
            type="submit"
            className="w-full h-10 text-sm font-medium bg-[#1E40AF] text-white rounded-lg"
          >
            Save Address
          </button>
        </form>
      </div>
    </div>
  );
}

// ==================================================
// PROFILE, PASSWORD, MY REVIEWS & ADMIN CLAIM
// ==================================================

export function ProfilePage() {
  const { user, navigate, refreshUser, toast } = useApp();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [myReviews, setMyReviews] = useState<any[]>([]);
  const [bootstrap, setBootstrap] = useState<{ hasAdmin: boolean; hasPasscodeConfigured: boolean } | null>(null);
  const [adminPasscode, setAdminPasscode] = useState('');

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setPhone(user.phone || '');
      apiRequest<{ reviews: any[] }>('/api/my-reviews')
        .then((r) => setMyReviews(r.reviews))
        .catch(() => setMyReviews([]));
      apiRequest<{ hasAdmin: boolean; hasPasscodeConfigured: boolean }>(
        '/api/auth/bootstrap-status',
        { skipAuth: true }
      )
        .then(setBootstrap)
        .catch(() => setBootstrap(null));
    }
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold">Sign in to manage your profile</h1>
        <button
          type="button"
          onClick={() => navigate('/auth')}
          className="mt-5 px-5 py-2.5 text-sm font-medium bg-[#1E40AF] text-white rounded-lg"
        >
          Sign In
        </button>
      </div>
    );
  }

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/auth/profile', {
        method: 'PUT',
        body: { fullName, phone },
      });
      await refreshUser();
      toast('Profile updated.', 'success');
    } catch (err: any) {
      toast(err?.message || 'Update failed.', 'error');
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      setCurrentPassword('');
      setNewPassword('');
      toast('Password updated successfully.', 'success');
    } catch (err: any) {
      toast(err?.message || 'Failed to update password.', 'error');
    }
  };

  const claimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/claim-admin', {
        method: 'POST',
        body: { passcode: adminPasscode },
      });
      await refreshUser();
      setAdminPasscode('');
      toast(res.message, 'success');
      navigate('/admin');
    } catch (err: any) {
      toast(err?.message || 'Could not claim admin role.', 'error');
    }
  };

  return (
    <div className="max-w-[1100px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <div>
        <h1 className="font-display text-3xl font-bold text-[#111318]">My Profile</h1>
        <p className="text-sm text-[#525866] mt-1">
          {user.email} · Account Role: <span className="font-semibold text-[#111318]">{user.role}</span> · Auth: {user.authProvider}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <form
          onSubmit={saveProfile}
          className="p-6 bg-white border border-[#E5E7EB] rounded-2xl space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-[#111318]">Personal Information</h2>
          <div>
            <label className="block text-xs font-semibold text-[#525866] mb-1">Full Name</label>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full h-10 px-3 text-sm border border-[#D1D5DB] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#525866] mb-1">Phone Number</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full h-10 px-3 text-sm border border-[#D1D5DB] rounded-lg"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 text-sm font-medium bg-[#1E40AF] text-white rounded-lg"
          >
            Save Changes
          </button>
        </form>

        <form
          onSubmit={changePassword}
          className="p-6 bg-white border border-[#E5E7EB] rounded-2xl space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-[#111318]">Security &amp; Password</h2>
          <div>
            <label className="block text-xs font-semibold text-[#525866] mb-1">
              Current Password (leave blank if Google-only account)
            </label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full h-10 px-3 text-sm border border-[#D1D5DB] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#525866] mb-1">
              New Password (min. 8 characters)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full h-10 px-3 text-sm border border-[#D1D5DB] rounded-lg"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 text-sm font-medium bg-[#111318] text-white rounded-lg"
          >
            Update Password
          </button>
        </form>
      </div>

      {/* First-Run / Passcode Admin Access Claim */}
      {user.role !== 'ADMIN' && bootstrap && (
        <form
          onSubmit={claimAdmin}
          className="p-6 bg-[#F6F7F9] border border-[#E5E7EB] rounded-2xl space-y-3"
        >
          <h2 className="font-display text-base font-bold text-[#111318] flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#1E40AF]" />
            {!bootstrap.hasAdmin
              ? 'First-Run Marketplace Administrator Setup'
              : 'Administrator Access Verification'}
          </h2>
          <p className="text-xs text-[#525866]">
            {!bootstrap.hasAdmin
              ? 'No marketplace administrator has been claimed yet. Choose an admin passcode (min 8 chars) to activate the JAIORA Admin Console for your account.'
              : 'Enter the configured JAIORA administrator passcode to activate admin privileges.'}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 max-w-md">
            <input
              type="password"
              required
              minLength={8}
              value={adminPasscode}
              onChange={(e) => setAdminPasscode(e.target.value)}
              placeholder={!bootstrap.hasAdmin ? 'Choose new admin passcode' : 'Enter admin passcode'}
              className="flex-1 h-10 px-3 text-sm bg-white border border-[#D1D5DB] rounded-lg"
            />
            <button
              type="submit"
              className="px-4 h-10 text-xs font-medium bg-[#1E40AF] text-white rounded-lg whitespace-nowrap"
            >
              Activate Admin Role
            </button>
          </div>
        </form>
      )}

      {/* My Product Reviews */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold text-[#111318]">
          My Product Reviews ({myReviews.length})
        </h2>
        {myReviews.length === 0 ? (
          <p className="text-sm text-[#525866]">You haven&apos;t reviewed any products yet.</p>
        ) : (
          <div className="space-y-3">
            {myReviews.map((r) => (
              <div key={r.id} className="p-4 bg-white border border-[#E5E7EB] rounded-xl">
                <div className="flex items-center justify-between gap-2 text-xs text-[#525866]">
                  <button
                    type="button"
                    onClick={() => navigate(`/product/${r.productSlug}`)}
                    className="font-semibold text-[#111318] hover:text-[#1E40AF]"
                  >
                    {r.productName}
                  </button>
                  <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#111318]">
                    <Star className="w-3.5 h-3.5 fill-[#D97706] text-[#D97706]" />
                    {r.rating}.0
                  </span>
                </div>
                <p className="text-sm font-medium text-[#111318] mt-1">{r.title}</p>
                <p className="text-xs text-[#525866] mt-1">{r.comment}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

// ==================================================
// JAIORA NOTIFICATIONS PAGE
// ==================================================

export function NotificationsPage() {
  const { user, navigate, refreshUser, toast } = useApp();
  const [list, setList] = useState<NotificationItem[]>([]);

  const load = async () => {
    if (!user) return;
    const res = await apiRequest<{ notifications: NotificationItem[] }>('/api/notifications');
    setList(res.notifications);
  };

  useEffect(() => {
    load();
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <Bell className="w-10 h-10 text-[#6B7280] mx-auto mb-3" />
        <h1 className="font-display text-2xl font-bold">Sign in to view notifications</h1>
        <button
          type="button"
          onClick={() => navigate('/auth')}
          className="mt-5 px-5 py-2.5 text-sm font-medium bg-[#1E40AF] text-white rounded-lg"
        >
          Sign In
        </button>
      </div>
    );
  }

  const markRead = async (id: number) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'POST' });
    await Promise.all([load(), refreshUser()]);
  };

  const markAll = async () => {
    await apiRequest('/api/notifications/read-all', { method: 'POST' });
    toast('All notifications marked as read.', 'success');
    await Promise.all([load(), refreshUser()]);
  };

  return (
    <div className="max-w-[960px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#111318]">
            JAIORA Notifications
          </h1>
          <p className="text-sm text-[#525866] mt-1">
            Order milestones, seller updates, payouts, and support replies.
          </p>
        </div>
        {list.some((n) => !n.isRead) && (
          <button
            type="button"
            onClick={markAll}
            className="px-4 py-2 text-xs font-medium border border-[#D1D5DB] hover:border-[#111318] rounded-lg inline-flex items-center gap-1.5"
          >
            <Check className="w-3.5 h-3.5" />
            Mark All Read
          </button>
        )}
      </div>

      {list.length === 0 ? (
        <div className="p-12 bg-[#F6F7F9] border border-[#E5E7EB] rounded-2xl text-center text-sm text-[#525866]">
          You are all caught up. No notifications yet.
        </div>
      ) : (
        <div className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] rounded-2xl overflow-hidden bg-white">
          {list.map((n) => (
            <div
              key={n.id}
              className={`p-5 flex items-start justify-between gap-4 ${
                n.isRead ? 'bg-white' : 'bg-[#EFF6FF]/40'
              }`}
            >
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#111318]">{n.title}</p>
                <p className="text-sm text-[#525866]">{n.message}</p>
                <p className="text-xs font-mono text-[#6B7280]">
                  {new Date(n.createdAt).toLocaleString('en-IN')}
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0 text-xs">
                {n.link && (
                  <button
                    type="button"
                    onClick={() => navigate(n.link!)}
                    className="font-medium text-[#1E40AF] hover:underline"
                  >
                    Open
                  </button>
                )}
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={() => markRead(n.id)}
                    className="text-[#525866] hover:text-[#111318]"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ==================================================
// SUPPORT TICKET SYSTEM (CUSTOMER & AGENT/ADMIN)
// ==================================================

const TICKET_CATEGORIES = [
  'Order Issues',
  'Payment Issues',
  'Delivery Issues',
  'Return and Replacement',
  'Refund Issues',
  'Account Issues',
  'Product Issues',
  'Other Issues',
];

export function SupportPage() {
  const { user, navigate, toast } = useApp();
  const [tickets, setTickets] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<{ ticket: any; messages: any[] } | null>(null);
  const [myOrders, setMyOrders] = useState<any[]>([]);
  const [showNew, setShowNew] = useState(false);

  const [form, setForm] = useState({
    subject: '',
    category: 'Order Issues',
    priority: 'Medium' as 'Low' | 'Medium' | 'High',
    description: '',
    orderId: '',
    attachmentName: '',
  });
  const [replyText, setReplyText] = useState('');

  const isStaff = user?.role === 'ADMIN' || user?.role === 'SUPPORT_AGENT';

  const loadTickets = async () => {
    if (!user) return;
    const res = await apiRequest<{ tickets: any[] }>('/api/support/tickets');
    setTickets(res.tickets);
    if (res.tickets.length > 0 && !selectedId) {
      setSelectedId(res.tickets[0].id);
    }
  };

  const loadDetail = async (id: number) => {
    try {
      const res = await apiRequest<{ ticket: any; messages: any[] }>(
        `/api/support/tickets/${id}`
      );
      setDetail(res);
    } catch {
      setDetail(null);
    }
  };

  useEffect(() => {
    if (user) {
      loadTickets();
      apiRequest<{ orders: any[] }>('/api/orders')
        .then((r) => setMyOrders(r.orders))
        .catch(() => setMyOrders([]));
    }
  }, [user]);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
  }, [selectedId]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <LifeBuoy className="w-10 h-10 text-[#6B7280] mx-auto mb-3" />
        <h1 className="font-display text-2xl font-bold text-[#111318]">
          JAIORA Help &amp; Support Center
        </h1>
        <p className="text-sm text-[#525866] mt-2">
          Sign in to open support tickets, track resolutions, or reply to our support agents.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/auth')}
            className="px-6 py-2.5 text-sm font-medium bg-[#1E40AF] text-white rounded-lg"
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => navigate('/info/faq')}
            className="px-5 py-2.5 text-sm font-medium border border-[#D1D5DB] rounded-lg"
          >
            Read FAQs
          </button>
        </div>
      </div>
    );
  }

  const createTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ ticket: any }>('/api/support/tickets', {
        method: 'POST',
        body: {
          subject: form.subject,
          category: form.category,
          priority: form.priority,
          description: form.description,
          orderId: form.orderId ? Number(form.orderId) : null,
          attachmentName: form.attachmentName || null,
        },
      });
      toast(`Support ticket ${res.ticket.ticketNumber} created.`, 'success');
      setShowNew(false);
      setForm({
        subject: '',
        category: 'Order Issues',
        priority: 'Medium',
        description: '',
        orderId: '',
        attachmentName: '',
      });
      await loadTickets();
      setSelectedId(res.ticket.id);
    } catch (err: any) {
      toast(err?.message || 'Failed to create ticket.', 'error');
    }
  };

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !replyText.trim()) return;
    try {
      await apiRequest(`/api/support/tickets/${selectedId}/messages`, {
        method: 'POST',
        body: { message: replyText },
      });
      setReplyText('');
      await Promise.all([loadDetail(selectedId), loadTickets()]);
    } catch (err: any) {
      toast(err?.message || 'Failed to send reply.', 'error');
    }
  };

  const updateStatus = async (status: string) => {
    if (!selectedId) return;
    try {
      await apiRequest(`/api/support/tickets/${selectedId}`, {
        method: 'PATCH',
        body: { status, assignSelf: true },
      });
      toast(`Ticket updated to ${status}.`, 'success');
      await Promise.all([loadDetail(selectedId), loadTickets()]);
    } catch (err: any) {
      toast(err?.message || 'Failed to update status.', 'error');
    }
  };

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#111318]">
            {isStaff ? 'JAIORA Support Agent Desk' : 'Customer Support Tickets'}
          </h1>
          <p className="text-sm text-[#525866] mt-1">
            {isStaff
              ? 'Respond to customer tickets and manage resolution statuses.'
              : 'Raise a ticket for order, payment, delivery, or return assistance.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNew((v) => !v)}
          className="px-4 py-2.5 text-sm font-medium bg-[#1E40AF] text-white rounded-lg inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          New Support Ticket
        </button>
      </div>

      {showNew && (
        <form
          onSubmit={createTicket}
          className="mb-8 p-6 bg-[#F6F7F9] border border-[#E5E7EB] rounded-2xl space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-[#111318]">Open a New Ticket</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              required
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              placeholder="Brief Subject"
              className="h-10 px-3 text-sm bg-white border border-[#D1D5DB] rounded-lg md:col-span-2"
            />
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="h-10 px-3 text-sm bg-white border border-[#D1D5DB] rounded-lg"
            >
              {TICKET_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value as any })}
              className="h-10 px-3 text-sm bg-white border border-[#D1D5DB] rounded-lg"
            >
              <option value="Low">Low Priority</option>
              <option value="Medium">Medium Priority</option>
              <option value="High">High Priority</option>
            </select>
            <select
              value={form.orderId}
              onChange={(e) => setForm({ ...form, orderId: e.target.value })}
              className="h-10 px-3 text-sm bg-white border border-[#D1D5DB] rounded-lg"
            >
              <option value="">Link Order (Optional)</option>
              {myOrders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.orderNumber} ({o.status})
                </option>
              ))}
            </select>
            <input
              value={form.attachmentName}
              onChange={(e) => setForm({ ...form, attachmentName: e.target.value })}
              placeholder="Attachment Filename (e.g. receipt.pdf)"
              className="h-10 px-3 text-sm bg-white border border-[#D1D5DB] rounded-lg"
            />
          </div>
          <textarea
            required
            rows={4}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Describe your issue clearly so our support team can assist right away..."
            className="w-full p-3 text-sm bg-white border border-[#D1D5DB] rounded-lg"
          />
          <div className="flex gap-3">
            <button
              type="submit"
              className="px-5 py-2.5 text-sm font-medium bg-[#1E40AF] text-white rounded-lg"
            >
              Submit Ticket
            </button>
            <button
              type="button"
              onClick={() => setShowNew(false)}
              className="px-4 py-2.5 text-sm text-[#525866]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Ticket List */}
        <div className="lg:col-span-4 border border-[#E5E7EB] rounded-2xl overflow-hidden bg-white divide-y divide-[#E5E7EB]">
          {tickets.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#525866]">
              No support tickets yet.
            </div>
          ) : (
            tickets.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedId(t.id)}
                className={`w-full p-4 text-left transition-colors ${
                  selectedId === t.id ? 'bg-[#EFF6FF]/60' : 'hover:bg-[#F9FAFB]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-semibold text-[#111318]">
                    {t.ticketNumber}
                  </span>
                  <span className="font-medium text-[#1E40AF]">{t.status}</span>
                </div>
                <p className="text-sm font-semibold text-[#111318] mt-1 line-clamp-1">
                  {t.subject}
                </p>
                <p className="text-xs text-[#6B7280] mt-1">
                  {t.category} · {t.priority} · {formatDateShort(t.updatedAt)}
                </p>
              </button>
            ))
          )}
        </div>

        {/* Conversation Thread */}
        <div className="lg:col-span-8 bg-white border border-[#E5E7EB] rounded-2xl p-6 min-h-[420px] flex flex-col">
          {detail ? (
            <>
              <div className="pb-4 border-b border-[#E5E7EB] flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-xs text-[#525866]">
                    {detail.ticket.ticketNumber} · {detail.ticket.category} · Priority:{' '}
                    {detail.ticket.priority}
                  </p>
                  <h2 className="font-display text-xl font-bold text-[#111318] mt-1">
                    {detail.ticket.subject}
                  </h2>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    Customer: {detail.ticket.customerName} ({detail.ticket.customerEmail})
                  </p>
                </div>

                {isStaff ? (
                  <select
                    value={detail.ticket.status}
                    onChange={(e) => updateStatus(e.target.value)}
                    className="h-9 px-3 text-xs font-medium border border-[#D1D5DB] rounded-lg"
                  >
                    {['Open', 'In Progress', 'Waiting for Customer', 'Resolved', 'Closed'].map(
                      (st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      )
                    )}
                  </select>
                ) : (
                  <span className="text-xs font-semibold text-[#1E40AF]">
                    Status: {detail.ticket.status}
                  </span>
                )}
              </div>

              <div className="flex-1 py-5 space-y-4 overflow-y-auto max-h-[380px]">
                {detail.messages.map((m) => {
                  const staffMsg = m.senderRole === 'ADMIN' || m.senderRole === 'SUPPORT_AGENT';
                  return (
                    <div
                      key={m.id}
                      className={`p-4 rounded-xl border text-sm ${
                        staffMsg
                          ? 'bg-[#EFF6FF]/60 border-[#BFDBFE] ml-6'
                          : 'bg-[#F6F7F9] border-[#E5E7EB] mr-6'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs text-[#525866] mb-1">
                        <span className="font-semibold text-[#111318]">
                          {m.senderName} ({m.senderRole.replace('_', ' ')})
                        </span>
                        <span className="font-mono">
                          {new Date(m.createdAt).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <p className="text-[#111318] whitespace-pre-wrap">{m.message}</p>
                      {m.attachmentName && (
                        <p className="text-xs font-mono text-[#1E40AF] mt-2">
                          Attachment: {m.attachmentName}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              <form onSubmit={sendReply} className="pt-4 border-t border-[#E5E7EB] flex gap-2">
                <input
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write a reply..."
                  className="flex-1 h-10 px-3.5 text-sm border border-[#D1D5DB] rounded-lg"
                />
                <button
                  type="submit"
                  className="px-4 h-10 text-xs font-medium bg-[#1E40AF] text-white rounded-lg inline-flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  Send
                </button>
              </form>
            </>
          ) : (
            <div className="m-auto text-center text-sm text-[#525866]">
              Select a support ticket to view conversation history.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ==================================================
// EDITABLE LEGAL & BUSINESS INFORMATION PAGES
// ==================================================

const PAGE_TITLES: Record<string, string> = {
  about: 'About JAIORA',
  contact: 'Contact Us',
  privacy: 'Privacy Policy',
  terms: 'Terms and Conditions',
  shipping: 'Shipping Policy',
  cancellation: 'Cancellation Policy',
  returns: 'Return and Refund Policy',
  seller_terms: 'Seller Terms and Conditions',
  faq: 'Frequently Asked Questions',
};

export function InfoPage({ slug }: { slug: string }) {
  const { navigate } = useApp();
  const [content, setContent] = useState<string>('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiRequest<{ pages: Record<string, string> }>('/api/catalog/pages', { skipAuth: true })
      .then((res) => setContent(res.pages[slug] || 'Content not available.'))
      .catch(() => setContent('Unable to load page content.'))
      .finally(() => setLoading(false));
  }, [slug]);

  return (
    <div className="max-w-[900px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex flex-wrap gap-3 text-xs text-[#525866] mb-8 pb-4 border-b border-[#E5E7EB]">
        {Object.entries(PAGE_TITLES).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => navigate(`/info/${key}`)}
            className={`hover:text-[#111318] ${
              slug === key ? 'font-semibold text-[#1E40AF] underline' : ''
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <h1 className="font-display text-3xl font-bold text-[#111318]">
        {PAGE_TITLES[slug] || 'JAIORA Information'}
      </h1>
      <p className="text-xs text-[#6B7280] mt-2">
        Managed dynamically by JAIORA Administrators · Discover More. Shop Better.
      </p>

      <div className="mt-8 bg-white border border-[#E5E7EB] rounded-2xl p-6 sm:p-8">
        {loading ? (
          <div className="space-y-3 animate-pulse">
            <div className="h-4 bg-[#E5E7EB] rounded w-3/4" />
            <div className="h-4 bg-[#E5E7EB] rounded w-full" />
            <div className="h-4 bg-[#E5E7EB] rounded w-5/6" />
          </div>
        ) : (
          <div className="text-[15px] text-[#374151] leading-relaxed whitespace-pre-line">
            {content}
          </div>
        )}
      </div>
    </div>
  );
}
