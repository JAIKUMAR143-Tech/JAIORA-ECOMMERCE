export type UserRole = 'CUSTOMER' | 'SELLER' | 'ADMIN' | 'SUPPORT_AGENT';

export interface UserProfile {
  id: number;
  uid: string;
  fullName: string;
  email: string;
  phone?: string | null;
  role: UserRole;
  authProvider: string;
  isEmailVerified: boolean;
  isActive?: boolean;
  avatarUrl?: string | null;
  sellerId?: number | null;
  sellerApprovalStatus?: string | null;
}

export interface CategoryItem {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
  iconName: string;
  displayOrder: number;
  isActive: boolean;
  productCount?: number;
}

export interface ProductVariant {
  id: number;
  productId: number;
  color: string | null;
  size: string | null;
  sku: string;
  priceOverride: number | null;
  stock: number;
}

export interface ProductSummary {
  id: number;
  sellerId: number;
  categoryId: number;
  name: string;
  slug: string;
  brand: string;
  description: string;
  specifications?: Record<string, string>;
  originalPrice: number;
  discountedPrice: number;
  discountPercent: number;
  stock: number;
  lowStockThreshold: number;
  sku: string;
  primaryImage: string;
  images: string[];
  isFeatured: boolean;
  isFlashDeal: boolean;
  isTrending: boolean;
  isBestSeller: boolean;
  isNewArrival: boolean;
  isActive: boolean;
  moderationStatus?: string;
  ratingAvg: number;
  ratingCount: number;
  categoryName: string;
  categorySlug: string;
  sellerName: string;
  createdAt?: string;
}

export interface CartItemView {
  id: number;
  productId: number;
  slug: string;
  name: string;
  brand: string;
  primaryImage: string;
  sellerId: number;
  sellerName: string;
  variantId: number | null;
  variantLabel: string | null;
  quantity: number;
  savedForLater: boolean;
  unitPrice: number;
  originalPrice: number;
  lineTotal: number;
  availableStock: number;
  inStock: boolean;
}

export interface CartResponse {
  items: CartItemView[];
  savedForLater: CartItemView[];
  summary: {
    itemCount: number;
    subtotal: number;
    mrpTotal: number;
    productSavings: number;
    deliveryCharge: number;
    freeDeliveryThreshold: number;
    estimatedTotal: number;
  };
}

export interface AddressItem {
  id: number;
  userId: number;
  fullName: string;
  phone: string;
  line1: string;
  line2?: string | null;
  city: string;
  state: string;
  pincode: string;
  label: 'Home' | 'Work' | 'Other';
  isDefault: boolean;
}

export interface BannerItem {
  id: number;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaLink: string;
  imageUrl: string;
  placement: string;
  isActive: boolean;
}

export interface CouponItem {
  id: number;
  code: string;
  title: string;
  discountType: 'PERCENT' | 'FLAT';
  discountValue: number;
  minOrderAmount: number;
  maxDiscount?: number | null;
  usageLimit: number;
  usedCount: number;
  isActive: boolean;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  type: string;
  link?: string | null;
  isRead: boolean;
  emailDispatched: boolean;
  createdAt: string;
}

export const STUDIO_IMAGE_PRESETS = [
  {
    label: 'Flagship Smartphone',
    url: '/src/assets/images/product_flagship_phone_1796146997560.jpg',
  },
  {
    label: 'Wireless ANC Headphones',
    url: '/src/assets/images/product_audio_headphones_1796146997703.jpg',
  },
  {
    label: 'Menswear & Footwear',
    url: '/src/assets/images/product_mens_fashion_1796146999167.jpg',
  },
  {
    label: 'Womens Handloom Ethnic',
    url: '/src/assets/images/product_womens_ethnic_1796146999884.jpg',
  },
  {
    label: 'Kitchen & Homeware',
    url: '/src/assets/images/product_home_kitchen_1796147018879.jpg',
  },
  {
    label: 'Curated Collection Showcase',
    url: '/src/assets/images/hero_jaiora_showcase_1796146996681.jpg',
  },
];

export function formatInr(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  return `₹${Math.round(num).toLocaleString('en-IN')}`;
}

export function formatInrExact(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDateShort(dateStr: string | Date | null | undefined): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
