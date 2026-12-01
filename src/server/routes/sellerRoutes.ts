import { Router } from 'express';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  categories,
  orderItems,
  orderStatusHistory,
  orders,
  payments,
  payoutRequests,
  productReviews,
  productVariants,
  products,
  sellerLedgerEntries,
  sellerOrders,
  sellers,
  users,
} from '../../db/schema.ts';
import { AuthRequest, requireAuth, requireRole } from '../authMiddleware.ts';
import {
  computeSellerFinancials,
  createNotification,
  notifyAdmins,
} from '../helpers.ts';
import { sanitizeUrl, toMoney, toNumber } from '../security.ts';

export const sellerRouter = Router();

sellerRouter.use(requireAuth, requireRole('SELLER', 'ADMIN'));

async function getActiveSellerForRequest(req: AuthRequest) {
  const rows = await db
    .select()
    .from(sellers)
    .where(eq(sellers.userId, req.authUser!.id))
    .limit(1);
  return rows[0] ?? null;
}

sellerRouter.get('/dashboard', async (req: AuthRequest, res) => {
  try {
    const seller = await getActiveSellerForRequest(req);
    if (!seller) {
      res.status(404).json({ error: 'Seller profile not found. Please register as a seller first.' });
      return;
    }

    const [sellerProducts, subOrders, financials] = await Promise.all([
      db
        .select()
        .from(products)
        .where(eq(products.sellerId, seller.id))
        .orderBy(desc(products.createdAt)),
      db
        .select({
          sellerOrder: sellerOrders,
          orderNumber: orders.orderNumber,
          paymentMethod: orders.paymentMethod,
          paymentStatus: orders.paymentStatus,
          customerName: users.fullName,
        })
        .from(sellerOrders)
        .innerJoin(orders, eq(sellerOrders.orderId, orders.id))
        .innerJoin(users, eq(orders.userId, users.id))
        .where(eq(sellerOrders.sellerId, seller.id))
        .orderBy(desc(sellerOrders.createdAt)),
      computeSellerFinancials(seller.id),
    ]);

    const pendingStatuses = ['Order Placed', 'Order Confirmed', 'Processing', 'Packed', 'Shipped', 'Out for Delivery'];
    const pendingOrders = subOrders.filter((o) => pendingStatuses.includes(o.sellerOrder.status)).length;
    const completedOrders = subOrders.filter((o) => o.sellerOrder.status === 'Delivered').length;
    const activeProducts = sellerProducts.filter((p) => p.isActive).length;
    const lowStockProducts = sellerProducts.filter(
      (p) => p.isActive && p.stock <= p.lowStockThreshold
    );

    // Build chart series grouped by date
    const salesByDay = new Map<string, { date: string; sales: number; orders: number }>();
    for (const row of subOrders) {
      if (row.sellerOrder.status === 'Cancelled') continue;
      const day = new Date(row.sellerOrder.createdAt).toISOString().slice(0, 10);
      const entry = salesByDay.get(day) || { date: day, sales: 0, orders: 0 };
      entry.sales = Math.round((entry.sales + toNumber(row.sellerOrder.subtotal)) * 100) / 100;
      entry.orders += 1;
      salesByDay.set(day, entry);
    }

    res.json({
      seller,
      kpis: {
        totalSales: financials.totalSales,
        totalOrders: subOrders.length,
        pendingOrders,
        completedOrders,
        activeProducts,
        lowStockCount: lowStockProducts.length,
        grossEarnings: financials.grossEarnings,
        platformCommission: financials.platformCommission,
        netEarnings: financials.netEarnings,
        availableBalance: financials.availableBalance,
        pendingPayout: financials.pendingPayout,
        recordedPaidPayout: financials.recordedPaidPayout,
      },
      lowStockProducts: lowStockProducts.map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        stock: p.stock,
        lowStockThreshold: p.lowStockThreshold,
      })),
      salesChart: Array.from(salesByDay.values()).sort((a, b) => a.date.localeCompare(b.date)),
    });
  } catch (err) {
    console.error('Seller dashboard error:', err);
    res.status(500).json({ error: 'Failed to load seller dashboard.' });
  }
});

sellerRouter.put('/profile', async (req: AuthRequest, res) => {
  try {
    const seller = await getActiveSellerForRequest(req);
    if (!seller) {
      res.status(404).json({ error: 'Seller profile not found.' });
      return;
    }
    const businessName = String(req.body?.businessName || seller.businessName).trim();
    const contactName = String(req.body?.contactName || seller.contactName).trim();
    const phone = String(req.body?.phone || seller.phone).trim();
    const businessAddress = String(req.body?.businessAddress || seller.businessAddress).trim();
    const gstin = req.body?.gstin !== undefined ? String(req.body.gstin).trim() : seller.gstin;
    const bankAccountMask =
      req.body?.bankAccountMask !== undefined
        ? String(req.body.bankAccountMask).trim()
        : seller.bankAccountMask;

    const [updated] = await db
      .update(sellers)
      .set({
        businessName,
        contactName,
        phone,
        businessAddress,
        gstin,
        bankAccountMask,
        updatedAt: new Date(),
      })
      .where(eq(sellers.id, seller.id))
      .returning();

    res.json({ seller: updated });
  } catch (err) {
    console.error('Seller profile update error:', err);
    res.status(500).json({ error: 'Failed to update seller profile.' });
  }
});

// ==================================================
// SELLER PRODUCTS & INVENTORY
// ==================================================

const productSchema = z.object({
  categoryId: z.number().int().positive(),
  name: z.string().trim().min(3).max(180),
  brand: z.string().trim().min(2).max(80),
  description: z.string().trim().min(10).max(3000),
  originalPrice: z.number().positive(),
  discountedPrice: z.number().positive(),
  stock: z.number().int().min(0),
  lowStockThreshold: z.number().int().min(1).default(5),
  sku: z.string().trim().min(3).max(60),
  primaryImage: z.string().trim().min(5).max(500),
  images: z.array(z.string().trim()).optional(),
  specifications: z.record(z.string(), z.string()).optional(),
  variants: z
    .array(
      z.object({
        color: z.string().trim().optional().nullable(),
        size: z.string().trim().optional().nullable(),
        sku: z.string().trim().min(2),
        priceOverride: z.number().positive().optional().nullable(),
        stock: z.number().int().min(0),
      })
    )
    .optional(),
});

sellerRouter.get('/products', async (req: AuthRequest, res) => {
  try {
    const seller = await getActiveSellerForRequest(req);
    if (!seller) {
      res.status(404).json({ error: 'Seller profile not found.' });
      return;
    }

    const rows = await db
      .select({
        product: products,
        categoryName: categories.name,
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .where(eq(products.sellerId, seller.id))
      .orderBy(desc(products.createdAt));

    const prodIds = rows.map((r) => r.product.id);
    const variants = prodIds.length
      ? await db
          .select()
          .from(productVariants)
          .where(inArray(productVariants.productId, prodIds))
      : [];

    res.json({
      products: rows.map((r) => ({
        ...r.product,
        originalPrice: toNumber(r.product.originalPrice),
        discountedPrice: toNumber(r.product.discountedPrice),
        ratingAvg: toNumber(r.product.ratingAvg),
        categoryName: r.categoryName,
        variants: variants.filter((v) => v.productId === r.product.id),
      })),
    });
  } catch (err) {
    console.error('Seller products error:', err);
    res.status(500).json({ error: 'Failed to load seller products.' });
  }
});

sellerRouter.post('/products', async (req: AuthRequest, res) => {
  try {
    const seller = await getActiveSellerForRequest(req);
    if (!seller || seller.approvalStatus !== 'APPROVED') {
      res.status(403).json({ error: 'Your seller account must be approved before adding products.' });
      return;
    }

    const parsed = productSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid product data' });
      return;
    }

    if (parsed.data.discountedPrice > parsed.data.originalPrice) {
      res.status(400).json({ error: 'Discounted price cannot exceed original MRP.' });
      return;
    }

    const safeImg = sanitizeUrl(parsed.data.primaryImage);
    if (!safeImg) {
      res.status(400).json({ error: 'Please provide a valid product image URL.' });
      return;
    }

    const safeGallery = (parsed.data.images || [safeImg])
      .map((u) => sanitizeUrl(u))
      .filter((u): u is string => Boolean(u));

    const slug = `${parsed.data.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')}-${Date.now().toString(36)}`;

    const [created] = await db
      .insert(products)
      .values({
        sellerId: seller.id,
        categoryId: parsed.data.categoryId,
        name: parsed.data.name,
        slug,
        brand: parsed.data.brand,
        description: parsed.data.description,
        specifications: parsed.data.specifications || {},
        originalPrice: toMoney(parsed.data.originalPrice),
        discountedPrice: toMoney(parsed.data.discountedPrice),
        stock: parsed.data.stock,
        lowStockThreshold: parsed.data.lowStockThreshold,
        sku: parsed.data.sku.toUpperCase(),
        primaryImage: safeImg,
        images: safeGallery.length ? safeGallery : [safeImg],
        isNewArrival: true,
        isActive: true,
        moderationStatus: 'APPROVED',
      })
      .returning();

    if (parsed.data.variants && parsed.data.variants.length > 0) {
      await db.insert(productVariants).values(
        parsed.data.variants.map((v) => ({
          productId: created.id,
          color: v.color || null,
          size: v.size || null,
          sku: v.sku.toUpperCase(),
          priceOverride: v.priceOverride ? toMoney(v.priceOverride) : null,
          stock: v.stock,
        }))
      );
    }

    res.status(201).json({ product: created });
  } catch (err: any) {
    console.error('Seller add product error:', err);
    if (err?.code === '23505') {
      res.status(409).json({ error: 'A product with this SKU already exists.' });
      return;
    }
    res.status(500).json({ error: 'Failed to create product.' });
  }
});

sellerRouter.put('/products/:id', async (req: AuthRequest, res) => {
  try {
    const seller = await getActiveSellerForRequest(req);
    if (!seller) {
      res.status(404).json({ error: 'Seller not found.' });
      return;
    }

    const id = Number(req.params.id);
    const existing = await db
      .select()
      .from(products)
      .where(and(eq(products.id, id), eq(products.sellerId, seller.id)))
      .limit(1);
    if (!existing[0]) {
      res.status(404).json({ error: 'Product not found in your catalog.' });
      return;
    }

    const updates: Partial<typeof products.$inferInsert> = { updatedAt: new Date() };
    if (req.body?.name) updates.name = String(req.body.name).trim();
    if (req.body?.brand) updates.brand = String(req.body.brand).trim();
    if (req.body?.description) updates.description = String(req.body.description).trim();
    if (req.body?.categoryId) updates.categoryId = Number(req.body.categoryId);
    if (req.body?.originalPrice !== undefined)
      updates.originalPrice = toMoney(Number(req.body.originalPrice));
    if (req.body?.discountedPrice !== undefined)
      updates.discountedPrice = toMoney(Number(req.body.discountedPrice));
    if (req.body?.stock !== undefined)
      updates.stock = Math.max(0, Number(req.body.stock));
    if (req.body?.lowStockThreshold !== undefined)
      updates.lowStockThreshold = Math.max(1, Number(req.body.lowStockThreshold));
    if (typeof req.body?.isActive === 'boolean') updates.isActive = req.body.isActive;
    if (req.body?.primaryImage) {
      const safe = sanitizeUrl(req.body.primaryImage);
      if (safe) updates.primaryImage = safe;
    }

    const [updated] = await db
      .update(products)
      .set(updates)
      .where(and(eq(products.id, id), eq(products.sellerId, seller.id)))
      .returning();

    res.json({ product: updated });
  } catch (err) {
    console.error('Seller edit product error:', err);
    res.status(500).json({ error: 'Failed to update product.' });
  }
});

sellerRouter.delete('/products/:id', async (req: AuthRequest, res) => {
  try {
    const seller = await getActiveSellerForRequest(req);
    if (!seller) {
      res.status(404).json({ error: 'Seller not found.' });
      return;
    }
    const id = Number(req.params.id);
    // Soft-deactivate so existing order history stays intact
    const [updated] = await db
      .update(products)
      .set({ isActive: false, updatedAt: new Date() })
      .where(and(eq(products.id, id), eq(products.sellerId, seller.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Product not found in your catalog.' });
      return;
    }
    res.json({ message: 'Product deactivated from storefront.', product: updated });
  } catch (err) {
    console.error('Seller deactivate product error:', err);
    res.status(500).json({ error: 'Failed to deactivate product.' });
  }
});

// ==================================================
// SELLER FULFILLMENT ORDERS
// ==================================================

sellerRouter.get('/orders', async (req: AuthRequest, res) => {
  try {
    const seller = await getActiveSellerForRequest(req);
    if (!seller) {
      res.status(404).json({ error: 'Seller not found.' });
      return;
    }

    const rows = await db
      .select({
        sellerOrder: sellerOrders,
        orderNumber: orders.orderNumber,
        paymentMethod: orders.paymentMethod,
        paymentStatus: orders.paymentStatus,
        addressSnapshot: orders.addressSnapshot,
        customerName: users.fullName,
        customerEmail: users.email,
      })
      .from(sellerOrders)
      .innerJoin(orders, eq(sellerOrders.orderId, orders.id))
      .innerJoin(users, eq(orders.userId, users.id))
      .where(eq(sellerOrders.sellerId, seller.id))
      .orderBy(desc(sellerOrders.createdAt));

    const subIds = rows.map((r) => r.sellerOrder.id);
    const items = subIds.length
      ? await db
          .select()
          .from(orderItems)
          .where(inArray(orderItems.sellerOrderId, subIds))
      : [];

    res.json({
      orders: rows.map((r) => ({
        ...r.sellerOrder,
        subtotal: toNumber(r.sellerOrder.subtotal),
        commissionRate: toNumber(r.sellerOrder.commissionRate),
        commissionAmount: toNumber(r.sellerOrder.commissionAmount),
        netSellerAmount: toNumber(r.sellerOrder.netSellerAmount),
        orderNumber: r.orderNumber,
        paymentMethod: r.paymentMethod,
        paymentStatus: r.paymentStatus,
        addressSnapshot: r.addressSnapshot,
        customerName: r.customerName,
        customerEmail: r.customerEmail,
        items: items
          .filter((i) => i.sellerOrderId === r.sellerOrder.id)
          .map((i) => ({
            ...i,
            unitPrice: toNumber(i.unitPrice),
            lineTotal: toNumber(i.lineTotal),
          })),
      })),
    });
  } catch (err) {
    console.error('Seller orders error:', err);
    res.status(500).json({ error: 'Failed to load seller orders.' });
  }
});

const SELLER_FULFILLMENT_STATUSES = [
  'Order Confirmed',
  'Processing',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
] as const;

sellerRouter.patch('/orders/:id/status', async (req: AuthRequest, res) => {
  try {
    const seller = await getActiveSellerForRequest(req);
    if (!seller) {
      res.status(404).json({ error: 'Seller not found.' });
      return;
    }

    const subOrderId = Number(req.params.id);
    const status = String(req.body?.status || '');
    const trackingNumber = req.body?.trackingNumber
      ? String(req.body.trackingNumber).trim()
      : undefined;

    if (!SELLER_FULFILLMENT_STATUSES.includes(status as any)) {
      res.status(400).json({ error: 'Invalid fulfillment status.' });
      return;
    }

    const subRows = await db
      .select()
      .from(sellerOrders)
      .where(and(eq(sellerOrders.id, subOrderId), eq(sellerOrders.sellerId, seller.id)))
      .limit(1);
    const sub = subRows[0];
    if (!sub) {
      res.status(404).json({ error: 'Seller order not found.' });
      return;
    }

    const [parentOrder] = await db
      .select()
      .from(orders)
      .where(eq(orders.id, sub.orderId))
      .limit(1);

    await db.transaction(async (tx) => {
      await tx
        .update(sellerOrders)
        .set({
          status,
          ...(trackingNumber !== undefined ? { trackingNumber } : {}),
          updatedAt: new Date(),
        })
        .where(eq(sellerOrders.id, sub.id));

      await tx.insert(orderStatusHistory).values({
        orderId: sub.orderId,
        sellerOrderId: sub.id,
        status,
        note: `${seller.businessName} updated sub-order ${sub.subOrderNumber} to ${status}${
          trackingNumber ? ` (Tracking: ${trackingNumber})` : ''
        }.`,
        actorId: req.authUser!.id,
      });

      // Synchronize parent order status
      const allSubs = await tx
        .select()
        .from(sellerOrders)
        .where(eq(sellerOrders.orderId, sub.orderId));
      const allDelivered = allSubs.every((s) =>
        s.id === sub.id ? status === 'Delivered' : s.status === 'Delivered'
      );
      const nextParentStatus = allDelivered ? 'Delivered' : status;

      const parentUpdates: Partial<typeof orders.$inferInsert> = {
        status: nextParentStatus,
        updatedAt: new Date(),
      };

      // If COD order is Delivered, collect COD payment and credit seller ledger
      if (
        status === 'Delivered' &&
        parentOrder &&
        parentOrder.paymentMethod === 'COD'
      ) {
        const existingLedger = await tx
          .select({ id: sellerLedgerEntries.id })
          .from(sellerLedgerEntries)
          .where(
            and(
              eq(sellerLedgerEntries.sellerOrderId, sub.id),
              eq(sellerLedgerEntries.entryType, 'GROSS_SALE')
            )
          )
          .limit(1);

        if (!existingLedger[0]) {
          await tx.insert(sellerLedgerEntries).values([
            {
              sellerId: seller.id,
              sellerOrderId: sub.id,
              entryType: 'GROSS_SALE',
              amount: sub.subtotal,
              description: `COD collected gross sale for ${sub.subOrderNumber}`,
              referenceId: parentOrder.orderNumber,
              createdBy: req.authUser!.id,
            },
            {
              sellerId: seller.id,
              sellerOrderId: sub.id,
              entryType: 'COMMISSION_FEE',
              amount: toMoney(-toNumber(sub.commissionAmount)),
              description: `JAIORA commission (${sub.commissionRate}%) for COD sub-order ${sub.subOrderNumber}`,
              referenceId: parentOrder.orderNumber,
              createdBy: req.authUser!.id,
            },
          ]);
        }

        if (allDelivered) {
          parentUpdates.paymentStatus = 'COD_COLLECTED';
          await tx
            .update(payments)
            .set({ status: 'COD_COLLECTED', updatedAt: new Date() })
            .where(eq(payments.orderId, parentOrder.id));
        }
      }

      await tx.update(orders).set(parentUpdates).where(eq(orders.id, sub.orderId));
    });

    if (parentOrder) {
      const cust = await db
        .select({ email: users.email })
        .from(users)
        .where(eq(users.id, parentOrder.userId))
        .limit(1);

      await createNotification({
        userId: parentOrder.userId,
        title: `Order ${status} — ${parentOrder.orderNumber}`,
        message: `Package ${sub.subOrderNumber} from ${seller.businessName} is now "${status}".`,
        type: 'ORDER_STATUS',
        link: `/orders/${parentOrder.id}`,
        emailTo: cust[0]?.email,
      });
    }

    res.json({ message: `Order updated to ${status}.` });
  } catch (err) {
    console.error('Seller order status error:', err);
    res.status(500).json({ error: 'Failed to update fulfillment status.' });
  }
});

// ==================================================
// SELLER REVIEWS, EARNINGS & PAYOUT REQUESTS
// ==================================================

sellerRouter.get('/reviews', async (req: AuthRequest, res) => {
  try {
    const seller = await getActiveSellerForRequest(req);
    if (!seller) {
      res.status(404).json({ error: 'Seller not found.' });
      return;
    }

    const rows = await db
      .select({
        review: productReviews,
        productName: products.name,
        reviewerName: users.fullName,
      })
      .from(productReviews)
      .innerJoin(products, eq(productReviews.productId, products.id))
      .innerJoin(users, eq(productReviews.userId, users.id))
      .where(eq(products.sellerId, seller.id))
      .orderBy(desc(productReviews.createdAt));

    res.json({
      reviews: rows.map((r) => ({
        ...r.review,
        productName: r.productName,
        reviewerName: r.reviewerName,
      })),
    });
  } catch (err) {
    console.error('Seller reviews error:', err);
    res.status(500).json({ error: 'Failed to load reviews.' });
  }
});

sellerRouter.get('/earnings', async (req: AuthRequest, res) => {
  try {
    const seller = await getActiveSellerForRequest(req);
    if (!seller) {
      res.status(404).json({ error: 'Seller not found.' });
      return;
    }

    const financials = await computeSellerFinancials(seller.id);
    res.json({
      seller: {
        id: seller.id,
        businessName: seller.businessName,
        commissionRate: toNumber(seller.commissionRate),
        bankAccountMask: seller.bankAccountMask,
      },
      financials: {
        ...financials,
        ledgerEntries: financials.ledgerEntries.map((e) => ({
          ...e,
          amount: toNumber(e.amount),
        })),
        payouts: financials.payouts.map((p) => ({
          ...p,
          amount: toNumber(p.amount),
        })),
      },
    });
  } catch (err) {
    console.error('Seller earnings error:', err);
    res.status(500).json({ error: 'Failed to load earnings ledger.' });
  }
});

sellerRouter.post('/payouts', async (req: AuthRequest, res) => {
  try {
    const seller = await getActiveSellerForRequest(req);
    if (!seller) {
      res.status(404).json({ error: 'Seller not found.' });
      return;
    }

    const amount = Number(req.body?.amount || 0);
    if (!Number.isFinite(amount) || amount < 100) {
      res.status(400).json({ error: 'Minimum payout request is ₹100.' });
      return;
    }

    const financials = await computeSellerFinancials(seller.id);
    if (amount > financials.availableBalance) {
      res.status(400).json({
        error: `Requested amount (₹${amount.toLocaleString('en-IN')}) exceeds your available balance of ₹${financials.availableBalance.toLocaleString('en-IN')}.`,
      });
      return;
    }

    const [created] = await db
      .insert(payoutRequests)
      .values({
        sellerId: seller.id,
        amount: toMoney(amount),
        status: 'Payout Requested',
      })
      .returning();

    await notifyAdmins({
      title: `Payout Request — ${seller.businessName}`,
      message: `${seller.businessName} requested a payout of ₹${amount.toLocaleString('en-IN')}.`,
      type: 'ADMIN_PAYOUT_REQUEST',
      link: '/admin',
    });

    res.status(201).json({
      message: 'Payout request submitted for admin review.',
      payout: { ...created, amount: toNumber(created.amount) },
    });
  } catch (err) {
    console.error('Seller payout request error:', err);
    res.status(500).json({ error: 'Failed to submit payout request.' });
  }
});
