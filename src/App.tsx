import React from 'react';
import { X } from 'lucide-react';
import { CompareModal } from './components/CompareModal';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { AppProvider, useApp } from './context/AppContext';
import {
  AddressesPage,
  InfoPage,
  NotificationsPage,
  ProfilePage,
  SupportPage,
} from './pages/AccountPages';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AuthPage } from './pages/AuthPage';
import { CartPage, WishlistPage } from './pages/CartWishlistPage';
import { CatalogPage } from './pages/CatalogPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { HomePage } from './pages/HomePage';
import { OrderDetailPage, OrdersListPage } from './pages/OrdersPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { SellerHubPage } from './pages/SellerHubPage';

function ToastStack() {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 left-4 z-50 space-y-2 max-w-sm w-full pointer-events-none"
      role="status"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto px-4 py-3 rounded-xl shadow-lg border text-sm flex items-center justify-between gap-3 ${
            t.type === 'error'
              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
              : t.type === 'success'
              ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
              : 'bg-[#111318] border-[#111318] text-white'
          }`}
        >
          <span>{t.text}</span>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            aria-label="Dismiss notification"
            className="opacity-70 hover:opacity-100 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

function RouterView() {
  const { route, navigate } = useApp();
  const pathname = route.split('?')[0];

  if (pathname === '/' || pathname === '') return <HomePage />;
  if (pathname === '/auth' || pathname === '/login' || pathname === '/register') return <AuthPage />;
  if (pathname === '/catalog' || pathname === '/search') return <CatalogPage />;
  if (pathname === '/categories') return <CatalogPage categoriesOnly />;
  if (pathname.startsWith('/product/')) {
    const slug = decodeURIComponent(pathname.replace('/product/', ''));
    return <ProductDetailPage slug={slug} />;
  }
  if (pathname === '/cart') return <CartPage />;
  if (pathname === '/wishlist') return <WishlistPage />;
  if (pathname === '/checkout') return <CheckoutPage />;
  if (pathname === '/orders') return <OrdersListPage />;
  if (pathname.startsWith('/orders/')) {
    const id = Number(pathname.replace('/orders/', ''));
    if (Number.isFinite(id) && id > 0) return <OrderDetailPage orderId={id} />;
  }
  if (pathname === '/addresses') return <AddressesPage />;
  if (pathname === '/profile' || pathname === '/reviews') return <ProfilePage />;
  if (pathname === '/notifications') return <NotificationsPage />;
  if (pathname === '/support' || pathname === '/help') return <SupportPage />;
  if (pathname === '/seller') return <SellerHubPage />;
  if (pathname === '/admin') return <AdminDashboardPage />;
  if (pathname.startsWith('/info/')) {
    const slug = pathname.replace('/info/', '');
    return <InfoPage slug={slug} />;
  }

  return (
    <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
      <p className="font-mono text-xs font-semibold text-[#1E40AF]">404</p>
      <h1 className="font-display text-3xl font-bold text-[#111318]">Page not found</h1>
      <p className="text-sm text-[#525866]">
        The JAIORA page you requested does not exist or has moved.
      </p>
      <button
        type="button"
        onClick={() => navigate('/')}
        className="px-6 py-2.5 text-sm font-medium bg-[#1E40AF] text-white rounded-lg"
      >
        Return to Storefront
      </button>
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <div className="min-h-screen flex flex-col bg-white text-[#111318]">
        <Navbar />
        <div className="flex-1">
          <RouterView />
        </div>
        <Footer />
        <CompareModal />
        <ToastStack />
      </div>
    </AppProvider>
  );
}
