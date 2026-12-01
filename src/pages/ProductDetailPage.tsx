import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  GitCompareArrows,
  Heart,
  MapPin,
  ShieldCheck,
  ShoppingBag,
  Star,
  Store,
} from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import {
  formatDateShort,
  formatInr,
  type ProductSummary,
  type ProductVariant,
} from '../types/jaiora';

interface ProductDetailResponse {
  product: ProductSummary & {
    seller: { id: number; businessName: string; businessAddress: string };
  };
  variants: ProductVariant[];
  reviews: Array<{
    id: number;
    rating: number;
    title: string;
    comment: string;
    isVerifiedPurchase: boolean;
    createdAt: string;
    reviewerName: string;
  }>;
  questions: Array<{
    id: number;
    question: string;
    answer: string | null;
    answeredAt: string | null;
    createdAt: string;
    askedBy: string;
  }>;
  relatedProducts: ProductSummary[];
}

export function ProductDetailPage({ slug }: { slug: string }) {
  const {
    navigate,
    user,
    addToCart,
    toggleWishlist,
    wishlistIds,
    toggleCompare,
    compareList,
    deliveryPincode,
    toast,
  } = useApp();

  const [data, setData] = useState<ProductDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedImage, setSelectedImage] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(null);
  const [qty, setQty] = useState(1);
  const [activeTab, setActiveTab] = useState<'specs' | 'reviews' | 'qa'>('specs');

  // Review form state
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Q&A state
  const [questionText, setQuestionText] = useState('');
  const [answerDrafts, setAnswerDrafts] = useState<Record<number, string>>({});

  const loadProduct = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<ProductDetailResponse>(
        `/api/catalog/products/${encodeURIComponent(slug)}`
      );
      setData(res);
      setSelectedImage(0);
      setSelectedVariantId(res.variants[0]?.id ?? null);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProduct();
  }, [slug]);

  if (loading) {
    return (
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 animate-pulse">
          <div className="lg:col-span-7 aspect-[4/3] bg-[#F3F4F6] rounded-2xl" />
          <div className="lg:col-span-5 space-y-4">
            <div className="h-4 bg-[#E5E7EB] w-1/3 rounded" />
            <div className="h-8 bg-[#E5E7EB] w-5/6 rounded" />
            <div className="h-10 bg-[#F3F4F6] w-1/2 rounded" />
            <div className="h-32 bg-[#F3F4F6] rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-[#111318]">Product not found</h1>
        <p className="text-sm text-[#525866] mt-2">
          This listing may have been removed or deactivated by the seller.
        </p>
        <button
          type="button"
          onClick={() => navigate('/catalog')}
          className="mt-6 px-5 py-2.5 text-sm font-medium bg-[#1E40AF] text-white rounded-lg"
        >
          Back to Catalog
        </button>
      </div>
    );
  }

  const { product, variants, reviews, questions, relatedProducts } = data;
  const gallery =
    product.images && product.images.length > 0 ? product.images : [product.primaryImage];
  const activeVariant = variants.find((v) => v.id === selectedVariantId) || null;
  const displayPrice = activeVariant?.priceOverride ?? product.discountedPrice;
  const availableStock = activeVariant ? activeVariant.stock : product.stock;
  const isWishlisted = wishlistIds.has(product.id);
  const isCompared = compareList.some((p) => p.id === product.id);
  const canAnswerQa =
    user &&
    (user.role === 'ADMIN' ||
      (user.role === 'SELLER' && user.sellerId === product.seller.id));

  const handleBuyNow = async () => {
    const ok = await addToCart(product.id, selectedVariantId, qty);
    if (ok) navigate('/checkout');
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      navigate('/auth');
      return;
    }
    setSubmittingReview(true);
    try {
      await apiRequest(`/api/catalog/products/${product.id}/reviews`, {
        method: 'POST',
        body: { rating: reviewRating, title: reviewTitle, comment: reviewComment },
      });
      toast('Thank you! Your review has been published.', 'success');
      setReviewTitle('');
      setReviewComment('');
      await loadProduct();
    } catch (err: any) {
      toast(err?.message || 'Could not submit review.', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleQuestionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      navigate('/auth');
      return;
    }
    try {
      await apiRequest(`/api/catalog/products/${product.id}/questions`, {
        method: 'POST',
        body: { question: questionText },
      });
      toast('Your question was posted.', 'success');
      setQuestionText('');
      await loadProduct();
    } catch (err: any) {
      toast(err?.message || 'Failed to post question.', 'error');
    }
  };

  const handleAnswerSubmit = async (qId: number) => {
    const answer = (answerDrafts[qId] || '').trim();
    if (!answer) return;
    try {
      await apiRequest(`/api/catalog/questions/${qId}/answer`, {
        method: 'POST',
        body: { answer },
      });
      toast('Answer published.', 'success');
      setAnswerDrafts((prev) => ({ ...prev, [qId]: '' }));
      await loadProduct();
    } catch (err: any) {
      toast(err?.message || 'Failed to post answer.', 'error');
    }
  };

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-[#525866] mb-6">
        <button
          type="button"
          onClick={() => navigate('/catalog')}
          className="inline-flex items-center gap-1 hover:text-[#111318]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Catalog
        </button>
        <span>/</span>
        <button
          type="button"
          onClick={() => navigate(`/catalog?category=${product.categorySlug}`)}
          className="hover:text-[#111318]"
        >
          {product.categoryName}
        </button>
        <span>/</span>
        <span className="text-[#111318] truncate max-w-xs">{product.name}</span>
      </div>

      {/* Main Split: Sticky Gallery Left + Contiguous Purchase Module Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-7 lg:sticky lg:top-20 space-y-4">
          <div className="aspect-[4/3] bg-[#F6F7F9] border border-[#E5E7EB] rounded-2xl overflow-hidden">
            <img
              src={gallery[selectedImage] || product.primaryImage}
              alt={product.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          {gallery.length > 1 && (
            <div className="flex items-center gap-3 overflow-x-auto">
              {gallery.map((img, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedImage(idx)}
                  className={`w-20 h-16 rounded-lg overflow-hidden border-2 shrink-0 ${
                    selectedImage === idx ? 'border-[#1E40AF]' : 'border-[#E5E7EB]'
                  }`}
                >
                  <img
                    src={img}
                    alt={`${product.name} view ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Contiguous Purchase Module */}
        <div className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-2xl p-6 space-y-5">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#525866]">
              <span className="font-semibold text-[#111318]">{product.brand}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Star className="w-3.5 h-3.5 fill-[#D97706] text-[#D97706]" />
                {product.ratingAvg.toFixed(1)} ({product.ratingCount} reviews)
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{product.sku}</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-[#111318] mt-2 leading-tight">
              {product.name}
            </h1>
          </div>

          <div className="pb-5 border-b border-[#E5E7EB]">
            <div className="flex items-baseline gap-3">
              <span className="font-mono tabular-nums text-3xl font-bold text-[#111318]">
                {formatInr(displayPrice)}
              </span>
              {product.originalPrice > displayPrice && (
                <>
                  <span className="font-mono tabular-nums text-sm text-[#6B7280] line-through">
                    {formatInr(product.originalPrice)}
                  </span>
                  <span className="text-sm font-semibold text-[#15803D] tabular-nums">
                    {product.discountPercent}% off
                  </span>
                </>
              )}
            </div>
            <p className="text-xs text-[#6B7280] mt-1">
              Inclusive of all taxes (GST invoice included)
            </p>
          </div>

          {/* Variants */}
          {variants.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-[#525866]">Select Variant</p>
              <div className="flex flex-wrap gap-2">
                {variants.map((v) => {
                  const label = [v.color, v.size].filter(Boolean).join(' · ') || v.sku;
                  const active = v.id === selectedVariantId;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setSelectedVariantId(v.id);
                        setQty(1);
                      }}
                      className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
                        active
                          ? 'bg-[#111318] text-white border-[#111318]'
                          : 'bg-white text-[#111318] border-[#D1D5DB] hover:border-[#111318]'
                      }`}
                    >
                      {label}
                      {v.priceOverride ? ` (${formatInr(v.priceOverride)})` : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quantity & Availability */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-[#525866]">Qty</span>
              <div className="inline-flex items-center border border-[#D1D5DB] rounded-lg">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="w-9 h-9 text-sm font-semibold hover:bg-[#F6F7F9]"
                >
                  −
                </button>
                <span className="w-10 text-center font-mono tabular-nums text-sm font-medium">
                  {qty}
                </span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(Math.max(1, availableStock), q + 1))}
                  className="w-9 h-9 text-sm font-semibold hover:bg-[#F6F7F9]"
                >
                  +
                </button>
              </div>
            </div>

            <span
              className={`text-xs font-semibold ${
                availableStock <= 0
                  ? 'text-[#B91C1C]'
                  : availableStock <= 5
                  ? 'text-[#B45309]'
                  : 'text-[#15803D]'
              }`}
            >
              {availableStock <= 0
                ? 'Currently Out of Stock'
                : availableStock <= 5
                ? `Hurry — only ${availableStock} left`
                : `In Stock (${availableStock} units)`}
            </span>
          </div>

          {/* Primary Purchase Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              disabled={availableStock <= 0}
              onClick={() => addToCart(product.id, selectedVariantId, qty)}
              className="h-11 px-5 text-sm font-medium rounded-lg bg-[#1E40AF] hover:bg-[#1E3A8A] text-white inline-flex items-center justify-center gap-2 disabled:opacity-45 transition-colors"
            >
              <ShoppingBag className="w-4 h-4" />
              Add to Bag
            </button>
            <button
              type="button"
              disabled={availableStock <= 0}
              onClick={handleBuyNow}
              className="h-11 px-5 text-sm font-medium rounded-lg bg-[#111318] hover:bg-[#262933] text-white disabled:opacity-45 transition-colors"
            >
              Buy Now
            </button>
          </div>

          <div className="flex items-center gap-4 pt-1">
            <button
              type="button"
              onClick={() => toggleWishlist(product.id)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525866] hover:text-[#111318]"
            >
              <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-[#B91C1C] text-[#B91C1C]' : ''}`} />
              {isWishlisted ? 'Saved in Wishlist' : 'Add to Wishlist'}
            </button>
            <button
              type="button"
              onClick={() => toggleCompare(product)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525866] hover:text-[#111318]"
            >
              <GitCompareArrows className="w-4 h-4" />
              {isCompared ? 'In Comparison' : 'Compare'}
            </button>
          </div>

          {/* Seller & Delivery Meta */}
          <div className="pt-4 border-t border-[#E5E7EB] space-y-2.5 text-xs text-[#525866]">
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-[#1E40AF] shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-[#111318]">
                  Standard delivery to PIN {deliveryPincode} in 2–4 business days
                </p>
                <p>Free shipping on orders above ₹499 · Cash on Delivery eligible</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Store className="w-4 h-4 text-[#1E40AF] shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-[#111318]">
                  Sold by {product.seller.businessName}
                </p>
                <p>{product.seller.businessAddress}</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#15803D] shrink-0" />
              <span>7-Day JAIORA Easy Return &amp; Replacement Protection</span>
            </div>
          </div>
        </div>
      </div>

      {/* Product Tabs: Specifications, Reviews, Q&A */}
      <div className="mt-14 border-t border-[#E5E7EB] pt-10">
        <div className="flex items-center gap-2 border-b border-[#E5E7EB] mb-8">
          {[
            { id: 'specs', label: 'Description & Specifications' },
            { id: 'reviews', label: `Customer Reviews (${reviews.length})` },
            { id: 'qa', label: `Questions & Answers (${questions.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab.id
                  ? 'border-[#1E40AF] text-[#111318] font-semibold'
                  : 'border-transparent text-[#525866] hover:text-[#111318]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'specs' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-6">
              <h2 className="font-display text-lg font-bold text-[#111318] mb-3">
                Product Overview
              </h2>
              <p className="text-[15px] text-[#374151] leading-relaxed">
                {product.description}
              </p>
            </div>
            <div className="lg:col-span-6">
              <h2 className="font-display text-lg font-bold text-[#111318] mb-3">
                Technical Specifications
              </h2>
              <dl className="divide-y divide-[#E5E7EB] border-y border-[#E5E7EB]">
                {Object.entries(product.specifications || {}).map(([key, val]) => (
                  <div key={key} className="py-3 grid grid-cols-3 gap-4 text-sm">
                    <dt className="font-medium text-[#525866]">{key}</dt>
                    <dd className="col-span-2 text-[#111318]">{val}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        )}

        {activeTab === 'reviews' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-7 space-y-5">
              {reviews.length === 0 ? (
                <p className="text-sm text-[#525866]">
                  No reviews yet. Be the first customer to review this item.
                </p>
              ) : (
                reviews.map((rev) => (
                  <div key={rev.id} className="pb-5 border-b border-[#E5E7EB]">
                    <div className="flex items-center gap-2 text-xs text-[#525866]">
                      <span className="inline-flex items-center gap-0.5 font-mono font-semibold text-[#111318]">
                        <Star className="w-3.5 h-3.5 fill-[#D97706] text-[#D97706]" />
                        {rev.rating}.0
                      </span>
                      <span>·</span>
                      <span className="font-medium text-[#111318]">{rev.reviewerName}</span>
                      {rev.isVerifiedPurchase && (
                        <>
                          <span>·</span>
                          <span className="text-[#15803D] inline-flex items-center gap-0.5">
                            <Check className="w-3 h-3" /> Verified Purchase
                          </span>
                        </>
                      )}
                      <span>·</span>
                      <span>{formatDateShort(rev.createdAt)}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-[#111318] mt-1.5">{rev.title}</h3>
                    <p className="text-sm text-[#525866] mt-1 leading-relaxed">{rev.comment}</p>
                  </div>
                ))
              )}
            </div>

            <div className="lg:col-span-5">
              <form
                onSubmit={handleReviewSubmit}
                className="p-6 bg-[#F6F7F9] border border-[#E5E7EB] rounded-xl space-y-4"
              >
                <h3 className="font-display text-base font-bold text-[#111318]">
                  Write a Customer Review
                </h3>
                <div>
                  <label className="block text-xs font-semibold text-[#525866] mb-1.5">
                    Rating
                  </label>
                  <div className="flex gap-1.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setReviewRating(star)}
                        className={`px-3 py-1.5 rounded-md text-xs font-mono font-semibold border ${
                          reviewRating >= star
                            ? 'bg-[#111318] text-white border-[#111318]'
                            : 'bg-white text-[#525866] border-[#D1D5DB]'
                        }`}
                      >
                        {star}★
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#525866] mb-1">
                    Review Headline
                  </label>
                  <input
                    required
                    value={reviewTitle}
                    onChange={(e) => setReviewTitle(e.target.value)}
                    placeholder="Summarize your experience"
                    className="w-full h-10 px-3 text-sm bg-white border border-[#D1D5DB] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#525866] mb-1">
                    Details
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Share build quality, sizing, or delivery impressions"
                    className="w-full p-3 text-sm bg-white border border-[#D1D5DB] rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submittingReview}
                  className="px-5 py-2.5 text-sm font-medium bg-[#1E40AF] text-white rounded-lg hover:bg-[#1E3A8A] disabled:opacity-50"
                >
                  {submittingReview ? 'Submitting...' : 'Publish Review'}
                </button>
              </form>
            </div>
          </div>
        )}

        {activeTab === 'qa' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-7 space-y-5">
              {questions.map((q) => (
                <div key={q.id} className="pb-5 border-b border-[#E5E7EB] space-y-2">
                  <p className="text-sm font-semibold text-[#111318]">Q: {q.question}</p>
                  <p className="text-xs text-[#6B7280]">
                    Asked by {q.askedBy} · {formatDateShort(q.createdAt)}
                  </p>
                  {q.answer ? (
                    <p className="text-sm text-[#374151] bg-[#F6F7F9] p-3 rounded-lg">
                      <span className="font-semibold text-[#111318]">Answer: </span>
                      {q.answer}
                    </p>
                  ) : (
                    <p className="text-xs text-[#6B7280]">Awaiting seller response.</p>
                  )}

                  {canAnswerQa && !q.answer && (
                    <div className="flex gap-2 pt-1">
                      <input
                        value={answerDrafts[q.id] || ''}
                        onChange={(e) =>
                          setAnswerDrafts((p) => ({ ...p, [q.id]: e.target.value }))
                        }
                        placeholder="Write official seller/admin answer..."
                        className="flex-1 h-9 px-3 text-xs bg-white border border-[#D1D5DB] rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => handleAnswerSubmit(q.id)}
                        className="px-3.5 h-9 text-xs font-medium bg-[#111318] text-white rounded-lg"
                      >
                        Answer
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="lg:col-span-5">
              <form
                onSubmit={handleQuestionSubmit}
                className="p-6 bg-[#F6F7F9] border border-[#E5E7EB] rounded-xl space-y-4"
              >
                <h3 className="font-display text-base font-bold text-[#111318]">
                  Ask a Question About This Product
                </h3>
                <textarea
                  required
                  rows={3}
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  placeholder="Ask about compatibility, fabric weight, warranty, or delivery..."
                  className="w-full p-3 text-sm bg-white border border-[#D1D5DB] rounded-lg"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 text-sm font-medium bg-[#1E40AF] text-white rounded-lg"
                >
                  Post Question
                </button>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="mt-16 pt-10 border-t border-[#E5E7EB]">
          <h2 className="font-display text-2xl font-bold text-[#111318] mb-6">
            Related Products
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {relatedProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
