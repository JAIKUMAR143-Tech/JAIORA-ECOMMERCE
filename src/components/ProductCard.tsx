import React, { useState } from 'react';
import { GitCompareArrows, Heart, Package, ShoppingBag, Star } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatInr, type ProductSummary } from '../types/jaiora';

interface ProductCardProps {
  product: ProductSummary;
}

export function ProductCard({ product }: ProductCardProps) {
  const { navigate, addToCart, toggleWishlist, wishlistIds, compareList, toggleCompare } =
    useApp();
  const [imgError, setImgError] = useState(false);
  const [adding, setAdding] = useState(false);

  const isWishlisted = wishlistIds.has(product.id);
  const isCompared = compareList.some((p) => p.id === product.id);
  const outOfStock = product.stock <= 0;

  const handleAdd = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (outOfStock || adding) return;
    setAdding(true);
    await addToCart(product.id, null, 1);
    setAdding(false);
  };

  return (
    <article className="group bg-white border border-[#E5E7EB] rounded-xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      {/* Studio Media Slot (65-75% visual focus) */}
      <div
        onClick={() => navigate(`/product/${product.slug}`)}
        className="relative aspect-[4/3] bg-[#F6F7F9] overflow-hidden cursor-pointer"
      >
        {!imgError && product.primaryImage ? (
          <img
            src={product.primaryImage}
            alt={product.name}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#F3F4F6] to-[#E5E7EB]">
            <Package className="w-8 h-8 text-[#6B7280] mb-2" />
            <span className="text-xs font-medium text-[#525866] line-clamp-2">
              {product.name}
            </span>
          </div>
        )}

        {/* Quick Icon Controls */}
        <div className="absolute top-3 right-3 flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleCompare(product);
            }}
            aria-label={isCompared ? 'Remove from comparison' : 'Compare product'}
            title="Compare product"
            className={`w-9 h-9 rounded-lg flex items-center justify-center border transition-colors ${
              isCompared
                ? 'bg-[#1E40AF] text-white border-[#1E40AF]'
                : 'bg-white/95 text-[#111318] border-[#E5E7EB] hover:border-[#111318]'
            }`}
          >
            <GitCompareArrows className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleWishlist(product.id);
            }}
            aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
            title="Save to wishlist"
            className={`w-9 h-9 rounded-lg flex items-center justify-center border transition-colors ${
              isWishlisted
                ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                : 'bg-white/95 text-[#111318] border-[#E5E7EB] hover:border-[#111318]'
            }`}
          >
            <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>

      {/* Uniform Clean Metadata & Pricing Body */}
      <div className="p-4 flex flex-col flex-1">
        <div className="flex items-center gap-1.5 text-xs text-[#525866] mb-1">
          <span className="font-medium text-[#111318] truncate">{product.brand}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-0.5 tabular-nums">
            <Star className="w-3 h-3 fill-[#D97706] text-[#D97706]" />
            {product.ratingAvg.toFixed(1)}
          </span>
          {product.discountPercent > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-[#15803D] tabular-nums">
                {product.discountPercent}% off
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => navigate(`/product/${product.slug}`)}
          className="text-left font-semibold text-[15px] leading-snug text-[#111318] hover:text-[#1E40AF] transition-colors line-clamp-2 min-h-[42px]"
        >
          {product.name}
        </button>

        <p className="text-xs text-[#6B7280] mt-1.5 truncate">
          Sold by {product.sellerName}
        </p>

        <div className="mt-auto pt-3 flex items-end justify-between gap-3 border-t border-[#F3F4F6]">
          <div>
            <div className="flex items-baseline gap-2">
              <span className="font-mono tabular-nums text-base font-semibold text-[#111318]">
                {formatInr(product.discountedPrice)}
              </span>
              {product.originalPrice > product.discountedPrice && (
                <span className="font-mono tabular-nums text-xs text-[#6B7280] line-through">
                  {formatInr(product.originalPrice)}
                </span>
              )}
            </div>
            <p
              className={`text-[11px] mt-0.5 font-medium ${
                outOfStock
                  ? 'text-[#B91C1C]'
                  : product.stock <= product.lowStockThreshold
                  ? 'text-[#B45309]'
                  : 'text-[#15803D]'
              }`}
            >
              {outOfStock
                ? 'Out of Stock'
                : product.stock <= product.lowStockThreshold
                ? `Only ${product.stock} left`
                : 'In Stock'}
            </p>
          </div>

          <button
            type="button"
            disabled={outOfStock || adding}
            onClick={handleAdd}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#111318] text-white hover:bg-[#1E40AF] disabled:opacity-45 disabled:hover:bg-[#111318] transition-colors whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            {adding ? 'Adding...' : outOfStock ? 'Sold Out' : 'Add to Bag'}
          </button>
        </div>
      </div>
    </article>
  );
}
