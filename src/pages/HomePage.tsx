import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, ShieldCheck, Store, Truck } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { SearchToolbar } from '../components/SearchToolbar';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import type { BannerItem, CategoryItem, CouponItem, ProductSummary } from '../types/jaiora';

interface HomeData {
  banners: BannerItem[];
  categories: CategoryItem[];
  flashDeals: ProductSummary[];
  trending: ProductSummary[];
  bestSellers: ProductSummary[];
  newArrivals: ProductSummary[];
  featured: ProductSummary[];
  recentlyViewed: ProductSummary[];
  popularBrands: string[];
  coupons: CouponItem[];
}

type ShelfTab =
  | 'featured'
  | 'flashDeals'
  | 'trending'
  | 'bestSellers'
  | 'newArrivals'
  | 'recentlyViewed';

export function HomePage() {
  const { navigate } = useApp();
  const [data, setData] = useState<HomeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ShelfTab>('featured');

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<HomeData>('/api/catalog/home')
      .then((res) => {
        if (active) {
          setData(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Unable to load storefront catalog.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const heroBanner = data?.banners[0];

  const tabs: Array<{ id: ShelfTab; label: string; items: ProductSummary[] }> = [
    { id: 'featured', label: 'Featured', items: data?.featured || [] },
    { id: 'flashDeals', label: 'Flash Deals', items: data?.flashDeals || [] },
    { id: 'trending', label: 'Trending', items: data?.trending || [] },
    { id: 'bestSellers', label: 'Best Sellers', items: data?.bestSellers || [] },
    { id: 'newArrivals', label: 'New Arrivals', items: data?.newArrivals || [] },
    ...(data?.recentlyViewed?.length
      ? [{ id: 'recentlyViewed' as ShelfTab, label: 'Recently Viewed', items: data.recentlyViewed }]
      : []),
  ];

  const currentItems = tabs.find((t) => t.id === activeTab)?.items || [];

  return (
    <div>
      <SearchToolbar />

      {/* 1. Architectural Editorial Hero Split */}
      <section className="border-b border-[#E5E7EB] bg-white">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-center">
              <p className="text-xs font-medium text-[#525866] mb-3">
                India Multi-Vendor Marketplace · Prices in INR (₹)
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-[-0.03em] text-[#111318] leading-[1.08]">
                Discover More. Shop Better.
              </h1>
              <p className="text-[15px] text-[#525866] mt-5 leading-relaxed max-w-lg">
                {heroBanner?.subtitle ||
                  'Shop directly from verified Indian electronics makers, Jaipur handloom collectives, and contemporary homeware studios — backed by GST invoicing and transparent returns.'}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => navigate('/catalog')}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-white bg-[#1E40AF] hover:bg-[#1E3A8A] rounded-lg transition-colors whitespace-nowrap"
                >
                  {heroBanner?.ctaLabel || 'Explore Collection'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/seller')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-[#111318] bg-white border border-[#D1D5DB] hover:border-[#111318] rounded-lg transition-colors whitespace-nowrap"
                >
                  Sell on JAIORA
                </button>
              </div>

              {data?.coupons && data.coupons.length > 0 && (
                <div className="mt-8 pt-6 border-t border-[#E5E7EB] text-xs text-[#525866] space-y-1">
                  <p className="font-semibold text-[#111318]">Active Storefront Offers</p>
                  <p>
                    Use code{' '}
                    <span className="font-mono font-semibold text-[#1E40AF]">
                      {data.coupons[0].code}
                    </span>{' '}
                    — {data.coupons[0].title}
                  </p>
                </div>
              )}
            </div>

            <div className="lg:col-span-7">
              <div className="w-full h-full min-h-[280px] lg:min-h-[420px] rounded-2xl overflow-hidden bg-[#F6F7F9] border border-[#E5E7EB]">
                <img
                  src={
                    heroBanner?.imageUrl ||
                    '/src/assets/images/hero_jaiora_showcase_1796146996681.jpg'
                  }
                  alt="JAIORA curated flagship technology, watches, and woven apparel"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Curated Product Collection with Interactive Segmented Filter */}
      <section className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#111318]">
              Curated Marketplace Selection
            </h2>
            <p className="text-sm text-[#525866] mt-1">
              Verified inventory directly from approved JAIORA sellers across India.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg overflow-x-auto">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tab.id
                    ? 'bg-white text-[#111318] shadow-xs font-semibold'
                    : 'text-[#525866] hover:text-[#111318]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="p-6 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-sm text-[#991B1B]">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="border border-[#E5E7EB] rounded-xl overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-[#F3F4F6]" />
                <div className="p-4 space-y-3">
                  <div className="h-3 bg-[#E5E7EB] rounded w-1/3" />
                  <div className="h-4 bg-[#E5E7EB] rounded w-5/6" />
                  <div className="h-8 bg-[#F3F4F6] rounded w-full mt-4" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {currentItems.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>

            <div className="mt-10 flex justify-center">
              <button
                type="button"
                onClick={() => navigate('/catalog')}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium text-[#111318] bg-white border border-[#D1D5DB] hover:border-[#111318] rounded-lg transition-colors"
              >
                Browse Full Catalog
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </>
        )}
      </section>

      {/* 3. 16-Category Directory & Popular Brands */}
      <section className="bg-[#F6F7F9] border-y border-[#E5E7EB] py-14">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#111318]">
                Shop by Department
              </h2>
              <p className="text-sm text-[#525866] mt-1">
                All 16 marketplace categories managed live by JAIORA administrators.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/categories')}
              className="text-sm font-medium text-[#1E40AF] hover:underline whitespace-nowrap"
            >
              View All Categories →
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {(data?.categories || []).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => navigate(`/catalog?category=${cat.slug}`)}
                className="p-4 bg-white border border-[#E5E7EB] rounded-xl text-left hover:border-[#1E40AF] transition-colors group"
              >
                <p className="text-sm font-semibold text-[#111318] group-hover:text-[#1E40AF] transition-colors">
                  {cat.name}
                </p>
                <p className="text-xs text-[#6B7280] mt-1 line-clamp-1">
                  {cat.description || 'Explore curated selection'}
                </p>
              </button>
            ))}
          </div>

          {data?.popularBrands && data.popularBrands.length > 0 && (
            <div className="mt-10 pt-8 border-t border-[#E5E7EB] flex flex-wrap items-center gap-x-8 gap-y-3">
              <span className="text-xs font-semibold text-[#525866]">Popular Brands</span>
              {data.popularBrands.map((brand) => (
                <button
                  key={brand}
                  type="button"
                  onClick={() => navigate(`/catalog?brand=${encodeURIComponent(brand)}`)}
                  className="font-display text-sm font-semibold text-[#111318] hover:text-[#1E40AF] transition-colors"
                >
                  {brand}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 4. Marketplace Guarantees & Multi-Vendor Invitation */}
      <section className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-14">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pb-14 border-b border-[#E5E7EB]">
          <div className="space-y-2">
            <ShieldCheck className="w-5 h-5 text-[#1E40AF]" />
            <h3 className="text-sm font-semibold text-[#111318]">Verified Indian Sellers</h3>
            <p className="text-sm text-[#525866] leading-relaxed">
              Every vendor passes manual business review before listing products on JAIORA.
            </p>
          </div>
          <div className="space-y-2">
            <Truck className="w-5 h-5 text-[#1E40AF]" />
            <h3 className="text-sm font-semibold text-[#111318]">Free Delivery Above ₹499</h3>
            <p className="text-sm text-[#525866] leading-relaxed">
              Multi-seller orders split automatically so each seller dispatches without delay.
            </p>
          </div>
          <div className="space-y-2">
            <CheckCircle2 className="w-5 h-5 text-[#1E40AF]" />
            <h3 className="text-sm font-semibold text-[#111318]">COD &amp; Simulated Gateway</h3>
            <p className="text-sm text-[#525866] leading-relaxed">
              Test complete prepaid checkout flows or place Cash on Delivery orders seamlessly.
            </p>
          </div>
          <div className="space-y-2">
            <Store className="w-5 h-5 text-[#1E40AF]" />
            <h3 className="text-sm font-semibold text-[#111318]">Grow With JAIORA Hub</h3>
            <p className="text-sm text-[#525866] leading-relaxed">
              Transparent commissions, real-time inventory alerts, and an auditable earnings ledger.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
