import { Router } from 'express';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  lte,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  banners,
  categories,
  coupons,
  orderItems,
  orders,
  productQuestions,
  productReviews,
  productVariants,
  products,
  recentlyViewed,
  sellers,
  users,
} from '../../db/schema.ts';
import { AuthRequest, optionalAuth, requireAuth } from '../authMiddleware.ts';
import { createNotification } from '../helpers.ts';
import { toNumber } from '../security.ts';
import { ensureSeeded, getPlatformSettingMap } from '../seed.ts';

export const catalogRouter = Router();

catalogRouter.get('/home', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();

    const [activeCategories, activeBanners, activeCoupons, allActiveProducts] =
      await Promise.all([
        db
          .select()
          .from(categories)
          .where(eq(categories.isActive, true))
          .orderBy(asc(categories.displayOrder), asc(categories.name)),
        db
          .select()
          .from(banners)
          .where(eq(banners.isActive, true))
          .orderBy(asc(banners.displayOrder)),
        db
          .select()
          .from(coupons)
          .where(eq(coupons.isActive, true))
          .orderBy(desc(coupons.createdAt)),
        db
          .select({
            product: products,
            categoryName: categories.name,
            categorySlug: categories.slug,
            sellerName: sellers.businessName,
          })
          .from(products)
          .innerJoin(categories, eq(products.categoryId, categories.id))
          .innerJoin(sellers, eq(products.sellerId, sellers.id))
          .where(
            and(
              eq(products.isActive, true),
              eq(products.moderationStatus, 'APPROVED'),
              eq(sellers.approvalStatus, 'APPROVED')
            )
          )
          .orderBy(desc(products.createdAt)),
      ]);

    const formatProduct = (row: (typeof allActiveProducts)[number]) => {
      const orig = toNumber(row.product.originalPrice);
      const disc = toNumber(row.product.discountedPrice);
      const discountPercent = orig > 0 ? Math.round(((orig - disc) / orig) * 100) : 0;
      return {
        ...row.product,
        originalPrice: orig,
        discountedPrice: disc,
        ratingAvg: toNumber(row.product.ratingAvg),
        discountPercent,
        categoryName: row.categoryName,
        categorySlug: row.categorySlug,
        sellerName: row.sellerName,
      };
    };

    const list = allActiveProducts.map(formatProduct);
    const brands = Array.from(new Set(list.map((p) => p.brand))).slice(0, 8);

    let recentList: ReturnType<typeof formatProduct>[] = [];
    if (req.authUser) {
      const recentRows = await db
        .select({ productId: recentlyViewed.productId })
        .from(recentlyViewed)
        .where(eq(recentlyViewed.userId, req.authUser.id))
        .orderBy(desc(recentlyViewed.viewedAt))
        .limit(6);
      const recentIds = recentRows.map((r) => r.productId);
      recentList = recentIds
        .map((id) => list.find((p) => p.id === id))
        .filter((p): p is ReturnType<typeof formatProduct> => Boolean(p));
    }

    res.json({
      banners: activeBanners,
      categories: activeCategories,
      flashDeals: list.filter((p) => p.isFlashDeal).slice(0, 6),
      trending: list.filter((p) => p.isTrending).slice(0, 6),
      bestSellers: list.filter((p) => p.isBestSeller).slice(0, 6),
      newArrivals: list.filter((p) => p.isNewArrival).slice(0, 6),
      featured: list.filter((p) => p.isFeatured).slice(0, 6),
      recentlyViewed: recentList,
      popularBrands: brands,
      coupons: activeCoupons,
    });
  } catch (err) {
    console.error('Home catalog error:', err);
    res.status(500).json({ error: 'Failed to load marketplace storefront.' });
  }
});

catalogRouter.get('/categories', async (_req, res) => {
  try {
    await ensureSeeded();
    const cats = await db
      .select()
      .from(categories)
      .where(eq(categories.isActive, true))
      .orderBy(asc(categories.displayOrder), asc(categories.name));

    const prodCounts = await db
      .select({
        categoryId: products.categoryId,
        total: count(),
      })
      .from(products)
      .where(and(eq(products.isActive, true), eq(products.moderationStatus, 'APPROVED')))
      .groupBy(products.categoryId);

    const countMap = new Map(prodCounts.map((c) => [c.categoryId, c.total]));
    res.json({
      categories: cats.map((c) => ({
        ...c,
        productCount: countMap.get(c.id) ?? 0,
      })),
    });
  } catch (err) {
    console.error('Categories error:', err);
    res.status(500).json({ error: 'Failed to load categories.' });
  }
});

catalogRouter.get('/products', async (req, res) => {
  try {
    await ensureSeeded();

    const q = String(req.query.q || '').trim();
    const categorySlug = String(req.query.category || '').trim();
    const brand = String(req.query.brand || '').trim();
    const sellerId = req.query.sellerId ? Number(req.query.sellerId) : null;
    const minPrice = req.query.minPrice ? Number(req.query.minPrice) : null;
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : null;
    const minRating = req.query.minRating ? Number(req.query.minRating) : null;
    const minDiscount = req.query.minDiscount ? Number(req.query.minDiscount) : null;
    const inStock = req.query.inStock === 'true';
    const sort = String(req.query.sort || 'featured');
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(40, Math.max(1, Number(req.query.limit || 12)));

    const conditions = [
      eq(products.isActive, true),
      eq(products.moderationStatus, 'APPROVED'),
      eq(sellers.approvalStatus, 'APPROVED'),
    ];

    if (q) {
      const pattern = `%${q}%`;
      conditions.push(
        or(
          ilike(products.name, pattern),
          ilike(products.brand, pattern),
          ilike(products.description, pattern),
          ilike(categories.name, pattern)
        )!
      );
    }

    if (categorySlug && categorySlug !== 'all') {
      conditions.push(eq(categories.slug, categorySlug));
    }

    if (brand) {
      conditions.push(eq(products.brand, brand));
    }

    if (sellerId && Number.isFinite(sellerId)) {
      conditions.push(eq(products.sellerId, sellerId));
    }

    if (minPrice !== null && Number.isFinite(minPrice)) {
      conditions.push(gte(sql`CAST(${products.discountedPrice} AS NUMERIC)`, minPrice));
    }

    if (maxPrice !== null && Number.isFinite(maxPrice)) {
      conditions.push(lte(sql`CAST(${products.discountedPrice} AS NUMERIC)`, maxPrice));
    }

    if (minRating !== null && Number.isFinite(minRating)) {
      conditions.push(gte(sql`CAST(${products.ratingAvg} AS NUMERIC)`, minRating));
    }

    if (inStock) {
      conditions.push(gte(products.stock, 1));
    }

    const rows = await db
      .select({
        product: products,
        categoryName: categories.name,
        categorySlug: categories.slug,
        sellerName: sellers.businessName,
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .innerJoin(sellers, eq(products.sellerId, sellers.id))
      .where(and(...conditions));

    let formatted = rows.map((row) => {
      const orig = toNumber(row.product.originalPrice);
      const disc = toNumber(row.product.discountedPrice);
      const discountPercent = orig > 0 ? Math.round(((orig - disc) / orig) * 100) : 0;
      return {
        ...row.product,
        originalPrice: orig,
        discountedPrice: disc,
        ratingAvg: toNumber(row.product.ratingAvg),
        discountPercent,
        categoryName: row.categoryName,
        categorySlug: row.categorySlug,
        sellerName: row.sellerName,
      };
    });

    if (minDiscount !== null && Number.isFinite(minDiscount)) {
      formatted = formatted.filter((p) => p.discountPercent >= minDiscount);
    }

    switch (sort) {
      case 'price_asc':
        formatted.sort((a, b) => a.discountedPrice - b.discountedPrice);
        break;
      case 'price_desc':
        formatted.sort((a, b) => b.discountedPrice - a.discountedPrice);
        break;
      case 'rating':
        formatted.sort((a, b) => b.ratingAvg - a.ratingAvg);
        break;
      case 'discount':
        formatted.sort((a, b) => b.discountPercent - a.discountPercent);
        break;
      case 'newest':
        formatted.sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        break;
      default:
        formatted.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));
        break;
    }

    const total = formatted.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = (page - 1) * limit;
    const paginated = formatted.slice(offset, offset + limit);

    const availableBrands = Array.from(new Set(rows.map((r) => r.product.brand))).sort();
    const availableSellers = Array.from(
      new Map(rows.map((r) => [r.product.sellerId, r.sellerName])).entries()
    ).map(([id, name]) => ({ id, name }));

    res.json({
      products: paginated,
      pagination: { page, limit, total, totalPages },
      facets: { brands: availableBrands, sellers: availableSellers },
    });
  } catch (err) {
    console.error('Products list error:', err);
    res.status(500).json({ error: 'Failed to load products.' });
  }
});

catalogRouter.get('/search/suggestions', async (req, res) => {
  try {
    await ensureSeeded();
    const q = String(req.query.q || '').trim();
    if (q.length < 1) {
      res.json({ products: [], categories: [], brands: [] });
      return;
    }
    const pattern = `%${q}%`;
    const [matchedProducts, matchedCategories] = await Promise.all([
      db
        .select({
          id: products.id,
          name: products.name,
          slug: products.slug,
          brand: products.brand,
          discountedPrice: products.discountedPrice,
          primaryImage: products.primaryImage,
        })
        .from(products)
        .where(
          and(
            eq(products.isActive, true),
            eq(products.moderationStatus, 'APPROVED'),
            or(ilike(products.name, pattern), ilike(products.brand, pattern))
          )
        )
        .limit(6),
      db
        .select({
          id: categories.id,
          name: categories.name,
          slug: categories.slug,
        })
        .from(categories)
        .where(and(eq(categories.isActive, true), ilike(categories.name, pattern)))
        .limit(4),
    ]);

    const brands = Array.from(new Set(matchedProducts.map((p) => p.brand)));
    res.json({
      products: matchedProducts.map((p) => ({
        ...p,
        discountedPrice: toNumber(p.discountedPrice),
      })),
      categories: matchedCategories,
      brands,
    });
  } catch (err) {
    console.error('Search suggestions error:', err);
    res.status(500).json({ error: 'Search failed.' });
  }
});

catalogRouter.get('/products/:slugOrId', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const param = String(req.params.slugOrId);
    const isNumeric = /^\d+$/.test(param);

    const rows = await db
      .select({
        product: products,
        categoryName: categories.name,
        categorySlug: categories.slug,
        sellerName: sellers.businessName,
        sellerAddress: sellers.businessAddress,
        sellerId: sellers.id,
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .innerJoin(sellers, eq(products.sellerId, sellers.id))
      .where(isNumeric ? eq(products.id, Number(param)) : eq(products.slug, param))
      .limit(1);

    const row = rows[0];
    if (!row) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const productId = row.product.id;

    if (req.authUser) {
      await db
        .insert(recentlyViewed)
        .values({
          userId: req.authUser.id,
          productId,
          viewedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [recentlyViewed.userId, recentlyViewed.productId],
          set: { viewedAt: new Date() },
        });
    }

    const [variants, reviews, questions, relatedRows] = await Promise.all([
      db.select().from(productVariants).where(eq(productVariants.productId, productId)),
      db
        .select({
          id: productReviews.id,
          rating: productReviews.rating,
          title: productReviews.title,
          comment: productReviews.comment,
          isVerifiedPurchase: productReviews.isVerifiedPurchase,
          createdAt: productReviews.createdAt,
          reviewerName: users.fullName,
        })
        .from(productReviews)
        .innerJoin(users, eq(productReviews.userId, users.id))
        .where(eq(productReviews.productId, productId))
        .orderBy(desc(productReviews.createdAt)),
      db
        .select({
          id: productQuestions.id,
          question: productQuestions.question,
          answer: productQuestions.answer,
          answeredAt: productQuestions.answeredAt,
          createdAt: productQuestions.createdAt,
          askedBy: users.fullName,
        })
        .from(productQuestions)
        .innerJoin(users, eq(productQuestions.userId, users.id))
        .where(eq(productQuestions.productId, productId))
        .orderBy(desc(productQuestions.createdAt)),
      db
        .select({
          product: products,
          categoryName: categories.name,
          categorySlug: categories.slug,
          sellerName: sellers.businessName,
        })
        .from(products)
        .innerJoin(categories, eq(products.categoryId, categories.id))
        .innerJoin(sellers, eq(products.sellerId, sellers.id))
        .where(
          and(
            eq(products.isActive, true),
            eq(products.moderationStatus, 'APPROVED'),
            ne(products.id, productId)
          )
        )
        .limit(4),
    ]);

    const orig = toNumber(row.product.originalPrice);
    const disc = toNumber(row.product.discountedPrice);
    const discountPercent = orig > 0 ? Math.round(((orig - disc) / orig) * 100) : 0;

    res.json({
      product: {
        ...row.product,
        originalPrice: orig,
        discountedPrice: disc,
        ratingAvg: toNumber(row.product.ratingAvg),
        discountPercent,
        categoryName: row.categoryName,
        categorySlug: row.categorySlug,
        seller: {
          id: row.sellerId,
          businessName: row.sellerName,
          businessAddress: row.sellerAddress,
        },
      },
      variants: variants.map((v) => ({
        ...v,
        priceOverride: v.priceOverride ? toNumber(v.priceOverride) : null,
      })),
      reviews,
      questions,
      relatedProducts: relatedRows.map((r) => {
        const o = toNumber(r.product.originalPrice);
        const d = toNumber(r.product.discountedPrice);
        return {
          ...r.product,
          originalPrice: o,
          discountedPrice: d,
          ratingAvg: toNumber(r.product.ratingAvg),
          discountPercent: o > 0 ? Math.round(((o - d) / o) * 100) : 0,
          categoryName: r.categoryName,
          categorySlug: r.categorySlug,
          sellerName: r.sellerName,
        };
      }),
    });
  } catch (err) {
    console.error('Product detail error:', err);
    res.status(500).json({ error: 'Failed to load product details.' });
  }
});

const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().min(3).max(120),
  comment: z.string().trim().min(5).max(1000),
});

catalogRouter.post('/products/:id/reviews', requireAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.params.id);
    const parsed = reviewSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid review data' });
      return;
    }

    const prodRows = await db
      .select({
        id: products.id,
        name: products.name,
        sellerId: products.sellerId,
        sellerUserId: sellers.userId,
        sellerEmail: sellers.email,
      })
      .from(products)
      .innerJoin(sellers, eq(products.sellerId, sellers.id))
      .where(eq(products.id, productId))
      .limit(1);

    if (!prodRows[0]) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const purchasedRows = await db
      .select({ id: orderItems.id })
      .from(orderItems)
      .innerJoin(orders, eq(orderItems.orderId, orders.id))
      .where(and(eq(orders.userId, req.authUser!.id), eq(orderItems.productId, productId)))
      .limit(1);

    const inserted = await db
      .insert(productReviews)
      .values({
        productId,
        userId: req.authUser!.id,
        rating: parsed.data.rating,
        title: parsed.data.title,
        comment: parsed.data.comment,
        isVerifiedPurchase: Boolean(purchasedRows[0]),
      })
      .returning();

    const allReviews = await db
      .select({ rating: productReviews.rating })
      .from(productReviews)
      .where(eq(productReviews.productId, productId));

    const avg =
      allReviews.reduce((sum, r) => sum + r.rating, 0) / Math.max(1, allReviews.length);

    await db
      .update(products)
      .set({
        ratingAvg: avg.toFixed(2),
        ratingCount: allReviews.length,
        updatedAt: new Date(),
      })
      .where(eq(products.id, productId));

    await createNotification({
      userId: prodRows[0].sellerUserId,
      title: 'Customer Review Received',
      message: `${req.authUser!.fullName} rated "${prodRows[0].name}" ${parsed.data.rating}/5 stars.`,
      type: 'SELLER_REVIEW',
      link: '/seller',
      emailTo: prodRows[0].sellerEmail,
    });

    res.status(201).json({ review: inserted[0], ratingAvg: Number(avg.toFixed(2)) });
  } catch (err) {
    console.error('Add review error:', err);
    res.status(500).json({ error: 'Failed to submit review.' });
  }
});

catalogRouter.post('/products/:id/questions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.params.id);
    const question = String(req.body?.question || '').trim();
    if (question.length < 5) {
      res.status(400).json({ error: 'Please enter a clear question (at least 5 characters).' });
      return;
    }
    const inserted = await db
      .insert(productQuestions)
      .values({
        productId,
        userId: req.authUser!.id,
        question,
      })
      .returning();
    res.status(201).json({ question: inserted[0] });
  } catch (err) {
    console.error('Ask question error:', err);
    res.status(500).json({ error: 'Failed to submit question.' });
  }
});

catalogRouter.post('/questions/:id/answer', requireAuth, async (req: AuthRequest, res) => {
  try {
    const qId = Number(req.params.id);
    const answer = String(req.body?.answer || '').trim();
    if (answer.length < 2) {
      res.status(400).json({ error: 'Answer cannot be empty.' });
      return;
    }

    const qRows = await db
      .select({
        id: productQuestions.id,
        productId: productQuestions.productId,
        sellerId: products.sellerId,
      })
      .from(productQuestions)
      .innerJoin(products, eq(productQuestions.productId, products.id))
      .where(eq(productQuestions.id, qId))
      .limit(1);

    if (!qRows[0]) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }

    const isOwnerSeller =
      req.authUser!.role === 'SELLER' && req.authUser!.sellerId === qRows[0].sellerId;
    if (req.authUser!.role !== 'ADMIN' && !isOwnerSeller) {
      res.status(403).json({ error: 'Only the product seller or an administrator can answer.' });
      return;
    }

    const updated = await db
      .update(productQuestions)
      .set({ answer, answeredBy: req.authUser!.id, answeredAt: new Date() })
      .where(eq(productQuestions.id, qId))
      .returning();

    res.json({ question: updated[0] });
  } catch (err) {
    console.error('Answer question error:', err);
    res.status(500).json({ error: 'Failed to post answer.' });
  }
});

catalogRouter.get('/pages', async (_req, res) => {
  try {
    await ensureSeeded();
    const map = await getPlatformSettingMap();
    res.json({
      supportEmail: map.support_email || 'support@jaiora.in',
      supportPhone: map.support_phone || '+91 80 4123 9800',
      freeDeliveryThreshold: Number(map.free_delivery_threshold || 499),
      standardDeliveryFee: Number(map.standard_delivery_fee || 49),
      pages: {
        about: map.page_about || '',
        contact: map.page_contact || '',
        privacy: map.page_privacy || '',
        terms: map.page_terms || '',
        shipping: map.page_shipping || '',
        cancellation: map.page_cancellation || '',
        returns: map.page_returns || '',
        seller_terms: map.page_seller_terms || '',
        faq: map.page_faq || '',
      },
    });
  } catch (err) {
    console.error('Pages load error:', err);
    res.status(500).json({ error: 'Failed to load business information pages.' });
  }
});
