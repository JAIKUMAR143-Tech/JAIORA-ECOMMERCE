import React, { useEffect, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { SearchToolbar } from '../components/SearchToolbar';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import type { CategoryItem, ProductSummary } from '../types/jaiora';

interface CatalogResponse {
  products: ProductSummary[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
  facets: { brands: string[]; sellers: Array<{ id: number; name: string }> };
}

export function CatalogPage({ categoriesOnly = false }: { categoriesOnly?: boolean }) {
  const { route, navigate } = useApp();
  const queryString = route.includes('?') ? route.split('?')[1] : '';
  const urlParams = new URLSearchParams(queryString);

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [q, setQ] = useState(urlParams.get('q') || '');
  const [category, setCategory] = useState(urlParams.get('category') || 'all');
  const [brand, setBrand] = useState(urlParams.get('brand') || '');
  const [sellerId, setSellerId] = useState(urlParams.get('sellerId') || '');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minRating, setMinRating] = useState('');
  const [minDiscount, setMinDiscount] = useState('');
  const [inStock, setInStock] = useState(false);
  const [sort, setSort] = useState('featured');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const p = new URLSearchParams(route.includes('?') ? route.split('?')[1] : '');
    setQ(p.get('q') || '');
    setCategory(p.get('category') || 'all');
    setBrand(p.get('brand') || '');
    setSellerId(p.get('sellerId') || '');
    setPage(1);
  }, [route]);

  useEffect(() => {
    apiRequest<{ categories: CategoryItem[] }>('/api/catalog/categories', { skipAuth: true })
      .then((res) => setCategories(res.categories))
      .catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    if (categoriesOnly) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);

    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (category && category !== 'all') params.set('category', category);
    if (brand) params.set('brand', brand);
    if (sellerId) params.set('sellerId', sellerId);
    if (minPrice) params.set('minPrice', minPrice);
    if (maxPrice) params.set('maxPrice', maxPrice);
    if (minRating) params.set('minRating', minRating);
    if (minDiscount) params.set('minDiscount', minDiscount);
    if (inStock) params.set('inStock', 'true');
    params.set('sort', sort);
    params.set('page', String(page));
    params.set('limit', '9');

    apiRequest<CatalogResponse>(`/api/catalog/products?${params.toString()}`, {
      skipAuth: true,
    })
      .then((res) => {
        if (active) setCatalog(res);
      })
      .catch(() => {
        if (active) setCatalog(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    categoriesOnly,
    q,
    category,
    brand,
    sellerId,
    minPrice,
    maxPrice,
    minRating,
    minDiscount,
    inStock,
    sort,
    page,
  ]);

  const clearFilters = () => {
    setQ('');
    setCategory('all');
    setBrand('');
    setSellerId('');
    setMinPrice('');
    setMaxPrice('');
    setMinRating('');
    setMinDiscount('');
    setInStock(false);
    setSort('featured');
    setPage(1);
    navigate('/catalog');
  };

  if (categoriesOnly) {
    return (
      <div>
        <SearchToolbar />
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="mb-8">
            <h1 className="font-display text-3xl font-bold text-[#111318]">
              All Marketplace Categories
            </h1>
            <p className="text-sm text-[#525866] mt-1">
              Explore all {categories.length} departments on JAIORA.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => navigate(`/catalog?category=${cat.slug}`)}
                className="p-5 bg-white border border-[#E5E7EB] rounded-xl text-left hover:border-[#1E40AF] transition-colors flex flex-col justify-between"
              >
                <div>
                  <h2 className="font-display text-base font-semibold text-[#111318]">
                    {cat.name}
                  </h2>
                  <p className="text-xs text-[#525866] mt-1.5 leading-relaxed">
                    {cat.description || 'Browse curated products from verified sellers.'}
                  </p>
                </div>
                <p className="font-mono tabular-nums text-xs text-[#1E40AF] font-medium mt-4">
                  {cat.productCount ?? 0} product{(cat.productCount ?? 0) === 1 ? '' : 's'} →
                </p>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const filterPanel = (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-[#111318]">Filters</h2>
        <button
          type="button"
          onClick={clearFilters}
          className="text-xs text-[#1E40AF] hover:underline"
        >
          Reset all
        </button>
      </div>

      {/* Category */}
      <div>
        <label className="block text-xs font-semibold text-[#525866] mb-2">Category</label>
        <select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
          className="w-full h-9 px-2.5 text-sm bg-white border border-[#D1D5DB] rounded-lg"
        >
          <option value="all">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Price Range (INR) */}
      <div>
        <label className="block text-xs font-semibold text-[#525866] mb-2">Price Range (₹)</label>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min={0}
            value={minPrice}
            onChange={(e) => {
              setMinPrice(e.target.value);
              setPage(1);
            }}
            placeholder="Min ₹"
            className="h-9 px-2.5 text-sm bg-white border border-[#D1D5DB] rounded-lg font-mono"
          />
          <input
            type="number"
            min={0}
            value={maxPrice}
            onChange={(e) => {
              setMaxPrice(e.target.value);
              setPage(1);
            }}
            placeholder="Max ₹"
            className="h-9 px-2.5 text-sm bg-white border border-[#D1D5DB] rounded-lg font-mono"
          />
        </div>
      </div>

      {/* Brand */}
      {catalog?.facets.brands && catalog.facets.brands.length > 0 && (
        <div>
          <label className="block text-xs font-semibold text-[#525866] mb-2">Brand</label>
          <select
            value={brand}
            onChange={(e) => {
              setBrand(e.target.value);
              setPage(1);
            }}
            className="w-full h-9 px-2.5 text-sm bg-white border border-[#D1D5DB] rounded-lg"
          >
            <option value="">All Brands</option>
            {catalog.facets.brands.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Seller */}
      {catalog?.facets.sellers && catalog.facets.sellers.length > 0 && (
        <div>
          <label className="block text-xs font-semibold text-[#525866] mb-2">Seller</label>
          <select
            value={sellerId}
            onChange={(e) => {
              setSellerId(e.target.value);
              setPage(1);
            }}
            className="w-full h-9 px-2.5 text-sm bg-white border border-[#D1D5DB] rounded-lg"
          >
            <option value="">All Verified Sellers</option>
            {catalog.facets.sellers.map((s) => (
              <option key={s.id} value={String(s.id)}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Rating */}
      <div>
        <label className="block text-xs font-semibold text-[#525866] mb-2">Customer Rating</label>
        <div className="space-y-1.5 text-sm">
          {[
            { value: '', label: 'Any Rating' },
            { value: '4.5', label: '4.5 Stars & Above' },
            { value: '4', label: '4.0 Stars & Above' },
            { value: '3', label: '3.0 Stars & Above' },
          ].map((opt) => (
            <label key={opt.value} className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="rating"
                checked={minRating === opt.value}
                onChange={() => {
                  setMinRating(opt.value);
                  setPage(1);
                }}
              />
              <span className="text-xs text-[#111318]">{opt.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Discount */}
      <div>
        <label className="block text-xs font-semibold text-[#525866] mb-2">Discount</label>
        <select
          value={minDiscount}
          onChange={(e) => {
            setMinDiscount(e.target.value);
            setPage(1);
          }}
          className="w-full h-9 px-2.5 text-sm bg-white border border-[#D1D5DB] rounded-lg"
        >
          <option value="">Any Discount</option>
          <option value="10">10% off or more</option>
          <option value="20">20% off or more</option>
          <option value="30">30% off or more</option>
        </select>
      </div>

      {/* Availability */}
      <label className="flex items-center gap-2 cursor-pointer pt-2 border-t border-[#E5E7EB]">
        <input
          type="checkbox"
          checked={inStock}
          onChange={(e) => {
            setInStock(e.target.checked);
            setPage(1);
          }}
        />
        <span className="text-xs font-medium text-[#111318]">In Stock Only</span>
      </label>
    </div>
  );

  return (
    <div>
      <SearchToolbar initialQuery={q} />

      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E5E7EB]">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#111318]">
              {q
                ? `Search results for "${q}"`
                : category !== 'all'
                ? categories.find((c) => c.slug === category)?.name || 'Catalog'
                : 'All Marketplace Products'}
            </h1>
            <p className="text-xs text-[#525866] mt-1 font-mono tabular-nums">
              {catalog?.pagination.total ?? 0} item(s) found
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(true)}
              className="lg:hidden inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border border-[#D1D5DB] rounded-lg bg-white"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Filters
            </button>

            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              aria-label="Sort products"
              className="h-9 px-3 text-xs font-medium bg-white border border-[#D1D5DB] rounded-lg text-[#111318]"
            >
              <option value="featured">Sort: Featured</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="rating">Highest Rated</option>
              <option value="discount">Biggest Discount</option>
              <option value="newest">Newest Arrivals</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mt-8">
          {/* Desktop Filter Sidebar */}
          <aside className="hidden lg:block lg:col-span-3">
            <div className="p-5 bg-[#F6F7F9] border border-[#E5E7EB] rounded-xl sticky top-20">
              {filterPanel}
            </div>
          </aside>

          {/* Product Grid */}
          <div className="lg:col-span-9">
            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="border border-[#E5E7EB] rounded-xl h-80 bg-[#F6F7F9] animate-pulse"
                  />
                ))}
              </div>
            ) : catalog && catalog.products.length > 0 ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                  {catalog.products.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>

                {catalog.pagination.totalPages > 1 && (
                  <div className="mt-10 flex items-center justify-center gap-2">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => p - 1)}
                      className="px-4 py-2 text-xs font-medium border border-[#D1D5DB] rounded-lg disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <span className="text-xs font-mono tabular-nums text-[#525866] px-3">
                      Page {catalog.pagination.page} of {catalog.pagination.totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={page >= catalog.pagination.totalPages}
                      onClick={() => setPage((p) => p + 1)}
                      className="px-4 py-2 text-xs font-medium border border-[#D1D5DB] rounded-lg disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="p-12 text-center bg-[#F6F7F9] border border-[#E5E7EB] rounded-xl">
                <h3 className="font-display text-lg font-semibold text-[#111318]">
                  No matching products found
                </h3>
                <p className="text-sm text-[#525866] mt-1">
                  Try clearing one or more filters or searching another category.
                </p>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-5 px-5 py-2.5 text-sm font-medium bg-[#1E40AF] text-white rounded-lg"
                >
                  Clear All Filters
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Filters Modal */}
      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex justify-end lg:hidden">
          <div className="w-80 max-w-full bg-white h-full overflow-y-auto p-6">
            <div className="flex justify-end mb-2">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="p-2 rounded-lg hover:bg-[#F6F7F9]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {filterPanel}
          </div>
        </div>
      )}
    </div>
  );
}
