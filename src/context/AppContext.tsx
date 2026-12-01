import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import {
  apiRequest,
  getMemoryRefreshToken,
  registerFirebaseTokenProvider,
  setMemoryTokens,
} from '../lib/api';
import type { CartResponse, ProductSummary, UserProfile } from '../types/jaiora';

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface AppContextValue {
  route: string;
  navigate: (path: string) => void;
  user: UserProfile | null;
  authLoading: boolean;
  sellerProfile: any | null;
  cart: CartResponse | null;
  wishlistIds: Set<number>;
  compareList: ProductSummary[];
  unreadNotifications: number;
  deliveryPincode: string;
  setDeliveryPincode: (pin: string) => void;
  signInWithGoogle: () => Promise<void>;
  setJwtSession: (accessToken: string, refreshToken: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  refreshCart: () => Promise<void>;
  refreshWishlist: () => Promise<void>;
  addToCart: (productId: number, variantId?: number | null, quantity?: number) => Promise<boolean>;
  toggleWishlist: (productId: number) => Promise<void>;
  toggleCompare: (product: ProductSummary) => void;
  clearCompare: () => void;
  toast: (text: string, type?: 'success' | 'error' | 'info') => void;
  toasts: ToastMessage[];
  dismissToast: (id: number) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function normalizeRoute(hashOrPath: string): string {
  const cleaned = hashOrPath.replace(/^#/, '');
  return cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<string>(() =>
    normalizeRoute(window.location.hash || '/')
  );
  const [user, setUser] = useState<UserProfile | null>(null);
  const [sellerProfile, setSellerProfile] = useState<any | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [cart, setCart] = useState<CartResponse | null>(null);
  const [wishlistIds, setWishlistIds] = useState<Set<number>>(new Set());
  const [compareList, setCompareList] = useState<ProductSummary[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState<number>(0);
  const [deliveryPincode, setDeliveryPincode] = useState<string>('560038');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const toast = useCallback((text: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const navigate = useCallback((path: string) => {
    const normalized = normalizeRoute(path);
    window.location.hash = normalized;
    setRoute(normalized);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(normalizeRoute(window.location.hash || '/'));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const refreshCart = useCallback(async () => {
    try {
      const data = await apiRequest<CartResponse>('/api/cart');
      setCart(data);
    } catch {
      setCart(null);
    }
  }, []);

  const refreshWishlist = useCallback(async () => {
    try {
      const data = await apiRequest<{ items: Array<{ id: number }> }>('/api/wishlist');
      setWishlistIds(new Set(data.items.map((i) => i.id)));
    } catch {
      setWishlistIds(new Set());
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiRequest<{
        user: UserProfile;
        sellerProfile: any | null;
        unreadNotifications: number;
      }>('/api/auth/me');
      setUser(data.user);
      setSellerProfile(data.sellerProfile);
      setUnreadNotifications(data.unreadNotifications ?? 0);
      await Promise.all([refreshCart(), refreshWishlist()]);
    } catch {
      setUser(null);
      setSellerProfile(null);
      setCart(null);
      setWishlistIds(new Set());
      setUnreadNotifications(0);
    }
  }, [refreshCart, refreshWishlist]);

  // Listen to Firebase Auth state (Google Sign-In)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        registerFirebaseTokenProvider(() => fbUser.getIdToken());
        await refreshUser();
      } else {
        registerFirebaseTokenProvider(null);
        // Only clear user if not authenticated via JAIORA email JWT
        if (!getMemoryRefreshToken()) {
          setUser(null);
          setSellerProfile(null);
          setCart(null);
          setWishlistIds(new Set());
          setUnreadNotifications(0);
        }
      }
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, [refreshUser]);

  const signInWithGoogle = useCallback(async () => {
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      if (result.user) {
        setMemoryTokens(null, null);
        registerFirebaseTokenProvider(() => result.user.getIdToken());
        await refreshUser();
        toast(`Signed in as ${result.user.displayName || result.user.email}`, 'success');
      }
    } catch (err: any) {
      toast(err?.message || 'Google sign-in was cancelled or failed.', 'error');
      throw err;
    }
  }, [refreshUser, toast]);

  const setJwtSession = useCallback(
    async (accessToken: string, refreshToken: string) => {
      setMemoryTokens(accessToken, refreshToken);
      await refreshUser();
    },
    [refreshUser]
  );

  const logout = useCallback(async () => {
    try {
      const refresh = getMemoryRefreshToken();
      if (refresh) {
        await apiRequest('/api/auth/logout', {
          method: 'POST',
          body: { refreshToken: refresh },
          skipAuth: true,
        });
      }
      if (auth.currentUser) {
        await signOut(auth);
      }
    } catch {
      // Ignore logout network error
    } finally {
      setMemoryTokens(null, null);
      registerFirebaseTokenProvider(null);
      setUser(null);
      setSellerProfile(null);
      setCart(null);
      setWishlistIds(new Set());
      setUnreadNotifications(0);
      toast('Signed out of JAIORA.', 'info');
      navigate('/');
    }
  }, [navigate, toast]);

  const addToCart = useCallback(
    async (productId: number, variantId: number | null = null, quantity = 1) => {
      if (!user) {
        toast('Please sign in to add items to your bag.', 'info');
        navigate('/auth');
        return false;
      }
      try {
        const updated = await apiRequest<CartResponse>('/api/cart', {
          method: 'POST',
          body: { productId, variantId, quantity },
        });
        setCart(updated);
        toast('Added to shopping bag.', 'success');
        return true;
      } catch (err: any) {
        toast(err?.message || 'Could not add item to bag.', 'error');
        return false;
      }
    },
    [user, toast, navigate]
  );

  const toggleWishlist = useCallback(
    async (productId: number) => {
      if (!user) {
        toast('Sign in to save items to your wishlist.', 'info');
        navigate('/auth');
        return;
      }
      try {
        const res = await apiRequest<{ wishlisted: boolean }>('/api/wishlist/toggle', {
          method: 'POST',
          body: { productId },
        });
        setWishlistIds((prev) => {
          const next = new Set(prev);
          if (res.wishlisted) next.add(productId);
          else next.delete(productId);
          return next;
        });
        toast(
          res.wishlisted ? 'Saved to wishlist.' : 'Removed from wishlist.',
          'success'
        );
      } catch (err: any) {
        toast(err?.message || 'Failed to update wishlist.', 'error');
      }
    },
    [user, toast, navigate]
  );

  const toggleCompare = useCallback(
    (product: ProductSummary) => {
      setCompareList((prev) => {
        const exists = prev.some((p) => p.id === product.id);
        if (exists) {
          toast(`Removed ${product.brand} item from comparison.`, 'info');
          return prev.filter((p) => p.id !== product.id);
        }
        if (prev.length >= 3) {
          toast('You can compare up to 3 products side by side.', 'info');
          return prev;
        }
        toast('Added to product comparison.', 'success');
        return [...prev, product];
      });
    },
    [toast]
  );

  const clearCompare = useCallback(() => setCompareList([]), []);

  return (
    <AppContext.Provider
      value={{
        route,
        navigate,
        user,
        authLoading,
        sellerProfile,
        cart,
        wishlistIds,
        compareList,
        unreadNotifications,
        deliveryPincode,
        setDeliveryPincode,
        signInWithGoogle,
        setJwtSession,
        logout,
        refreshUser,
        refreshCart,
        refreshWishlist,
        addToCart,
        toggleWishlist,
        toggleCompare,
        clearCompare,
        toast,
        toasts,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
