import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  ChevronDown,
  Heart,
  LogOut,
  MapPin,
  Menu,
  Package,
  Shield,
  ShoppingBag,
  Store,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export function Navbar() {
  const { route, navigate, user, cart, unreadNotifications, logout } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const bagCount = cart?.summary.itemCount ?? 0;

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const navLinks = [
    { label: 'Shop', path: '/catalog' },
    { label: 'Categories', path: '/categories' },
    { label: 'Sell', path: '/seller' },
    { label: 'Orders', path: '/orders' },
    { label: 'Support', path: '/support' },
  ];

  const isActive = (path: string) =>
    path === '/' ? route === '/' : route.startsWith(path);

  return (
    <header className="sticky top-0 z-40 h-16 bg-white/95 backdrop-blur-sm border-b border-[#E5E7EB]">
      <div className="max-w-[1360px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line original JAIORA Brand Wordmark */}
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            navigate('/');
          }}
          className="flex items-center gap-2.5 text-[#111318] hover:opacity-85 transition-opacity whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] rounded"
          aria-label="JAIORA Home"
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="24" height="24" rx="5" fill="#111318" />
            <path
              d="M14.5 6.5V14.2C14.5 16.02 13.02 17.5 11.2 17.5C9.65 17.5 8.5 16.58 8.2 15.2"
              stroke="#FFFFFF"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            <circle cx="14.5" cy="6.5" r="1.4" fill="#60A5FA" />
          </svg>
          <span className="font-display text-xl font-extrabold tracking-[-0.03em] leading-none">
            JAIORA
          </span>
        </button>

        {/* Zone 2: 5 concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#525866]">
          {navLinks.map((item) => (
            <button
              key={item.path}
              type="button"
              onClick={() => navigate(item.path)}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                isActive(item.path)
                  ? 'text-[#111318] border-[#1E40AF] font-semibold'
                  : 'border-transparent hover:text-[#111318] hover:border-[#D1D5DB]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Primary action & compact account/bag access */}
        <div className="flex items-center gap-4 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/cart')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#111318] hover:text-[#1E40AF] transition-colors whitespace-nowrap shrink-0 py-2 px-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
            aria-label="Shopping Bag"
          >
            <ShoppingBag className="w-4 h-4" />
            <span className="hidden sm:inline">Bag</span>
            <span className="font-mono tabular-nums text-xs font-semibold text-[#1E40AF]">
              ({bagCount})
            </span>
          </button>

          {user ? (
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-[#111318] bg-[#F6F7F9] hover:bg-[#EBEEF2] rounded-lg border border-[#E5E7EB] transition-colors whitespace-nowrap shrink-0"
              >
                <span className="max-w-[110px] truncate">{user.fullName.split(' ')[0]}</span>
                {unreadNotifications > 0 && (
                  <span className="font-mono tabular-nums text-[11px] font-semibold text-[#1E40AF]">
                    · {unreadNotifications}
                  </span>
                )}
                <ChevronDown className="w-3.5 h-3.5 text-[#525866]" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-white border border-[#E5E7EB] rounded-xl shadow-lg py-2 z-50">
                  <div className="px-4 py-2.5 border-b border-[#E5E7EB]">
                    <p className="text-sm font-semibold text-[#111318] truncate">{user.fullName}</p>
                    <p className="text-xs text-[#525866] truncate">{user.email}</p>
                    <p className="text-[11px] font-medium text-[#1E40AF] mt-1">
                      Role: {user.role.replace('_', ' ')}
                    </p>
                  </div>

                  <div className="py-1">
                    {user.role === 'ADMIN' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          navigate('/admin');
                        }}
                        className="w-full px-4 py-2 text-left text-sm text-[#111318] hover:bg-[#F6F7F9] flex items-center gap-2.5 font-medium"
                      >
                        <Shield className="w-4 h-4 text-[#1E40AF]" />
                        Admin Dashboard
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        navigate('/seller');
                      }}
                      className="w-full px-4 py-2 text-left text-sm text-[#111318] hover:bg-[#F6F7F9] flex items-center gap-2.5"
                    >
                      <Store className="w-4 h-4 text-[#525866]" />
                      {user.role === 'SELLER' ? 'Seller Hub' : 'Sell on JAIORA'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        navigate('/orders');
                      }}
                      className="w-full px-4 py-2 text-left text-sm text-[#111318] hover:bg-[#F6F7F9] flex items-center gap-2.5"
                    >
                      <Package className="w-4 h-4 text-[#525866]" />
                      My Orders
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        navigate('/wishlist');
                      }}
                      className="w-full px-4 py-2 text-left text-sm text-[#111318] hover:bg-[#F6F7F9] flex items-center gap-2.5"
                    >
                      <Heart className="w-4 h-4 text-[#525866]" />
                      Wishlist
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        navigate('/addresses');
                      }}
                      className="w-full px-4 py-2 text-left text-sm text-[#111318] hover:bg-[#F6F7F9] flex items-center gap-2.5"
                    >
                      <MapPin className="w-4 h-4 text-[#525866]" />
                      My Addresses
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        navigate('/notifications');
                      }}
                      className="w-full px-4 py-2 text-left text-sm text-[#111318] hover:bg-[#F6F7F9] flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2.5">
                        <Bell className="w-4 h-4 text-[#525866]" />
                        Notifications
                      </span>
                      {unreadNotifications > 0 && (
                        <span className="font-mono tabular-nums text-xs font-semibold text-[#1E40AF]">
                          {unreadNotifications}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        navigate('/profile');
                      }}
                      className="w-full px-4 py-2 text-left text-sm text-[#111318] hover:bg-[#F6F7F9] flex items-center gap-2.5"
                    >
                      <User className="w-4 h-4 text-[#525866]" />
                      My Profile
                    </button>
                  </div>

                  <div className="pt-1 border-t border-[#E5E7EB]">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        logout();
                      }}
                      className="w-full px-4 py-2 text-left text-sm text-[#B91C1C] hover:bg-[#FEF2F2] flex items-center gap-2.5"
                    >
                      <LogOut className="w-4 h-4" />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => navigate('/auth')}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1E40AF] hover:bg-[#1E3A8A] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            className="md:hidden p-2 text-[#111318] hover:bg-[#F6F7F9] rounded-lg"
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden bg-white border-b border-[#E5E7EB] px-4 py-3 space-y-1 shadow-sm">
          {navLinks.map((item) => (
            <button
              key={item.path}
              type="button"
              onClick={() => {
                setMobileOpen(false);
                navigate(item.path);
              }}
              className={`block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
                isActive(item.path)
                  ? 'bg-[#F6F7F9] text-[#1E40AF] font-semibold'
                  : 'text-[#111318] hover:bg-[#F6F7F9]'
              }`}
            >
              {item.label}
            </button>
          ))}
          {user?.role === 'ADMIN' && (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                navigate('/admin');
              }}
              className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-[#1E40AF] hover:bg-[#F6F7F9]"
            >
              Admin Dashboard
            </button>
          )}
        </div>
      )}
    </header>
  );
}
