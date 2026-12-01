import { Router } from 'express';
import { asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  auditLogs,
  banners,
  categories,
  coupons,
  orderStatusHistory,
  orders,
  payments,
  payoutRequests,
  platformSettings,
  products,
  returnRequests,
  sellerLedgerEntries,
  sellerOrders,
  sellers,
  supportTickets,
  users,
} from '../../db/schema.ts';
import { AuthRequest, requireAuth, requireRole } from '../authMiddleware.ts';
import { getRecentEmailLogs } from '../email.ts';
import {
  computeSellerFinancials,
  createNotification,
  recordAuditLog,
} from '../helpers.ts';
import { sanitizeUrl, toMoney, toNumber } from '../security.ts';
import { getPlatformSettingMap } from '../seed.ts';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole('ADMIN'));

// ==================================================
// ADMIN OVERVIEW & ANALYTICS
// ==================================================

adminRouter.get('/overview', async (_req, res) => {
  try {
    const [
      allUsers,
      allSellers,
      allProducts,
      allOrders,
      allSubOrders,
      allPayouts,
      allTickets,
    ] = await Promise.all([
      db.select().from(users),
      db.select().from(sellers),
      db.select().from(products),
      db.select().from(orders).orderBy(desc(orders.createdAt)),
      db.select().from(sellerOrders),
      db.select().from(payoutRequests),
      db.select().from(supportTickets),
    ]);

    const totalRevenue = allOrders
      .filter((o) => o.status !== 'Cancelled')
      .reduce((sum, o) => sum + toNumber(o.totalAmount), 0);

    const platformCommissions = allSubOrders
      .filter((so) => so.status !== 'Cancelled')
      .reduce((sum, so) => sum + toNumber(so.commissionAmount), 0);

    const pendingPayoutTotal = allPayouts
      .filter((p) => p.status === 'Payout Requested' || p.status === 'Payout Approved')
      .reduce((sum, p) => sum + toNumber(p.amount), 0);

    const dailyMap = new Map<string, { date: string; revenue: number; commission: number; orders: number }>();
    for (const o of allOrders) {
      if (o.status === 'Cancelled') continue;
      const d = new Date(o.createdAt).toISOString().slice(0, 10);
      const row = dailyMap.get(d) || { date: d, revenue: 0, commission: 0, orders: 0 };
      row.revenue = Math.round((row.revenue + toNumber(o.totalAmount)) * 100) / 100;
      row.orders += 1;
      dailyMap.set(d, row);
    }
    for (const so of allSubOrders) {
      if (so.status === 'Cancelled') continue;
      const d = new Date(so.createdAt).toISOString().slice(0, 10);
      const row = dailyMap.get(d);
      if (row) {
        row.commission = Math.round((row.commission + toNumber(so.commissionAmount)) * 100) / 100;
      }
    }

    res.json({
      metrics: {
        totalCustomers: allUsers.filter((u) => u.role === 'CUSTOMER').length,
        totalUsers: allUsers.length,
        totalSellers: allSellers.filter((s) => s.approvalStatus === 'APPROVED').length,
        pendingSellerApprovals: allSellers.filter((s) => s.approvalStatus === 'PENDING').length,
        totalProducts: allProducts.length,
        lowStockProducts: allProducts.filter((p) => p.isActive && p.stock <= p.lowStockThreshold).length,
        totalOrders: allOrders.length,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        platformCommissions: Math.round(platformCommissions * 100) / 100,
        pendingPayouts: Math.round(pendingPayoutTotal * 100) / 100,
        openSupportTickets: allTickets.filter((t) => !['Resolved', 'Closed'].includes(t.status)).length,
      },
      salesAnalytics: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
      recentEmailLogs: getRecentEmailLogs(12),
    });
  } catch (err) {
    console.error('Admin overview error:', err);
    res.status(500).json({ error: 'Failed to load admin overview.' });
  }
});

// ==================================================
// USERS & CUSTOMERS
// ==================================================

adminRouter.get('/customers', async (_req, res) => {
  try {
    const list = await db
      .select({
        id: users.id,
        uid: users.uid,
        fullName: users.fullName,
        email: users.email,
        phone: users.phone,
        role: users.role,
        authProvider: users.authProvider,
        isEmailVerified: users.isEmailVerified,
        isActive: users.isActive,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt));
    res.json({ users: list });
  } catch (err) {
    console.error('Admin customers error:', err);
    res.status(500).json({ error: 'Failed to load users.' });
  }
});

adminRouter.patch('/users/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const updates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
    if (
      req.body?.role &&
      ['CUSTOMER', 'SELLER', 'ADMIN', 'SUPPORT_AGENT'].includes(req.body.role)
    ) {
      updates.role = req.body.role;
    }
    if (typeof req.body?.isActive === 'boolean') {
      updates.isActive = req.body.isActive;
    }

    const [updated] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    await recordAuditLog({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'USER_UPDATED',
      entityType: 'user',
      entityId: id,
      details: updates,
    });

    res.json({ user: updated });
  } catch (err) {
    console.error('Admin update user error:', err);
    res.status(500).json({ error: 'Failed to update user.' });
  }
});

// ==================================================
// SELLERS, APPROVALS & COMMISSIONS
// ==================================================

adminRouter.get('/sellers', async (_req, res) => {
  try {
    const list = await db.select().from(sellers).orderBy(desc(sellers.createdAt));
    const enriched = await Promise.all(
      list.map(async (s) => {
        const fin = await computeSellerFinancials(s.id);
        return {
          ...s,
          commissionRate: toNumber(s.commissionRate),
          financials: {
            totalSales: fin.totalSales,
            platformCommission: fin.platformCommission,
            netEarnings: fin.netEarnings,
            availableBalance: fin.availableBalance,
            pendingPayout: fin.pendingPayout,
            recordedPaidPayout: fin.recordedPaidPayout,
          },
        };
      })
    );
    res.json({ sellers: enriched });
  } catch (err) {
    console.error('Admin sellers error:', err);
    res.status(500).json({ error: 'Failed to load sellers.' });
  }
});

adminRouter.post('/sellers/:id/approve', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const commissionRate =
      req.body?.commissionRate !== undefined
        ? toMoney(Math.max(0, Math.min(50, Number(req.body.commissionRate))))
        : undefined;

    const [seller] = await db
      .update(sellers)
      .set({
        approvalStatus: 'APPROVED',
        rejectionReason: null,
        approvedBy: req.authUser!.id,
        approvedAt: new Date(),
        ...(commissionRate ? { commissionRate } : {}),
        updatedAt: new Date(),
      })
      .where(eq(sellers.id, id))
      .returning();

    if (!seller) {
      res.status(404).json({ error: 'Seller not found.' });
      return;
    }

    // Grant SELLER role to user if they are currently CUSTOMER
    const uRows = await db.select().from(users).where(eq(users.id, seller.userId)).limit(1);
    if (uRows[0] && uRows[0].role === 'CUSTOMER') {
      await db
        .update(users)
        .set({ role: 'SELLER', updatedAt: new Date() })
        .where(eq(users.id, seller.userId));
    }

    await createNotification({
      userId: seller.userId,
      title: 'Seller Account Approved — Welcome to JAIORA Seller Hub',
      message: `Congratulations! "${seller.businessName}" has been approved with a ${seller.commissionRate}% platform commission rate. You can now add products and manage orders.`,
      type: 'SELLER_APPROVED',
      link: '/seller',
      emailTo: seller.email,
    });

    await recordAuditLog({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'SELLER_APPROVED',
      entityType: 'seller',
      entityId: seller.id,
      details: { businessName: seller.businessName, commissionRate: seller.commissionRate },
    });

    res.json({ message: 'Seller approved successfully.', seller });
  } catch (err) {
    console.error('Approve seller error:', err);
    res.status(500).json({ error: 'Failed to approve seller.' });
  }
});

adminRouter.post('/sellers/:id/reject', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const reason = String(req.body?.reason || 'Incomplete business verification details').trim();

    const [seller] = await db
      .update(sellers)
      .set({
        approvalStatus: 'REJECTED',
        rejectionReason: reason,
        updatedAt: new Date(),
      })
      .where(eq(sellers.id, id))
      .returning();

    if (!seller) {
      res.status(404).json({ error: 'Seller not found.' });
      return;
    }

    await createNotification({
      userId: seller.userId,
      title: 'Seller Application Update',
      message: `Your seller application for "${seller.businessName}" was not approved. Reason: ${reason}`,
      type: 'SELLER_REJECTED',
      link: '/seller',
      emailTo: seller.email,
    });

    await recordAuditLog({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'SELLER_REJECTED',
      entityType: 'seller',
      entityId: seller.id,
      details: { reason },
    });

    res.json({ message: 'Seller application rejected.', seller });
  } catch (err) {
    console.error('Reject seller error:', err);
    res.status(500).json({ error: 'Failed to reject seller.' });
  }
});

adminRouter.patch('/sellers/:id/commission', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const rate = Number(req.body?.commissionRate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 50) {
      res.status(400).json({ error: 'Commission rate must be between 0% and 50%.' });
      return;
    }
    const [updated] = await db
      .update(sellers)
      .set({ commissionRate: toMoney(rate), updatedAt: new Date() })
      .where(eq(sellers.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Seller not found.' });
      return;
    }

    await recordAuditLog({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'COMMISSION_UPDATED',
      entityType: 'seller',
      entityId: id,
      details: { commissionRate: rate },
    });

    res.json({ seller: updated });
  } catch (err) {
    console.error('Update commission error:', err);
    res.status(500).json({ error: 'Failed to update commission rate.' });
  }
});

// ==================================================
// CATEGORIES & PRODUCTS MODERATION
// ==================================================

adminRouter.get('/categories', async (_req, res) => {
  try {
    const list = await db
      .select()
      .from(categories)
      .orderBy(asc(categories.displayOrder), asc(categories.name));
    res.json({ categories: list });
  } catch (err) {
    console.error('Admin categories error:', err);
    res.status(500).json({ error: 'Failed to load categories.' });
  }
});

adminRouter.post('/categories', async (req: AuthRequest, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const description = String(req.body?.description || '').trim();
    const iconName = String(req.body?.iconName || 'Package').trim();
    if (name.length < 2) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    const [created] = await db
      .insert(categories)
      .values({ name, slug, description, iconName, isActive: true })
      .returning();

    await recordAuditLog({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'CATEGORY_CREATED',
      entityType: 'category',
      entityId: created.id,
      details: { name },
    });

    res.status(201).json({ category: created });
  } catch (err: any) {
    console.error('Create category error:', err);
    if (err?.code === '23505') {
      res.status(409).json({ error: 'A category with that name already exists.' });
      return;
    }
    res.status(500).json({ error: 'Failed to create category.' });
  }
});

adminRouter.put('/categories/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const updates: Partial<typeof categories.$inferInsert> = {};
    if (req.body?.name) updates.name = String(req.body.name).trim();
    if (req.body?.description !== undefined)
      updates.description = String(req.body.description).trim();
    if (typeof req.body?.isActive === 'boolean') updates.isActive = req.body.isActive;

    const [updated] = await db
      .update(categories)
      .set(updates)
      .where(eq(categories.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    res.json({ category: updated });
  } catch (err) {
    console.error('Update category error:', err);
    res.status(500).json({ error: 'Failed to update category.' });
  }
});

adminRouter.delete('/categories/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(categories).where(eq(categories.id, id));
    await recordAuditLog({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'CATEGORY_DELETED',
      entityType: 'category',
      entityId: id,
    });
    res.json({ message: 'Category deleted.' });
  } catch (err: any) {
    if (err?.code === '23503') {
      res.status(409).json({
        error: 'Cannot delete a category that has products assigned. Deactivate it instead.',
      });
      return;
    }
    res.status(500).json({ error: 'Failed to delete category.' });
  }
});

adminRouter.get('/products', async (_req, res) => {
  try {
    const rows = await db
      .select({
        product: products,
        categoryName: categories.name,
        sellerName: sellers.businessName,
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .innerJoin(sellers, eq(products.sellerId, sellers.id))
      .orderBy(desc(products.createdAt));

    res.json({
      products: rows.map((r) => ({
        ...r.product,
        originalPrice: toNumber(r.product.originalPrice),
        discountedPrice: toNumber(r.product.discountedPrice),
        ratingAvg: toNumber(r.product.ratingAvg),
        categoryName: r.categoryName,
        sellerName: r.sellerName,
      })),
    });
  } catch (err) {
    console.error('Admin products error:', err);
    res.status(500).json({ error: 'Failed to load products.' });
  }
});

adminRouter.patch('/products/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const updates: Partial<typeof products.$inferInsert> = { updatedAt: new Date() };
    if (typeof req.body?.isActive === 'boolean') updates.isActive = req.body.isActive;
    if (typeof req.body?.isFeatured === 'boolean') updates.isFeatured = req.body.isFeatured;
    if (typeof req.body?.isFlashDeal === 'boolean') updates.isFlashDeal = req.body.isFlashDeal;
    if (
      req.body?.moderationStatus &&
      ['APPROVED', 'PENDING', 'REJECTED'].includes(req.body.moderationStatus)
    ) {
      updates.moderationStatus = req.body.moderationStatus;
    }

    const [updated] = await db
      .update(products)
      .set(updates)
      .where(eq(products.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    await recordAuditLog({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'PRODUCT_MODERATED',
      entityType: 'product',
      entityId: id,
      details: updates,
    });

    res.json({ product: updated });
  } catch (err) {
    console.error('Admin product moderation error:', err);
    res.status(500).json({ error: 'Failed to update product.' });
  }
});

// ==================================================
// ORDERS, PAYMENTS, RETURNS & REFUNDS
// ==================================================

adminRouter.get('/orders', async (_req, res) => {
  try {
    const rows = await db
      .select({
        order: orders,
        customerName: users.fullName,
        customerEmail: users.email,
      })
      .from(orders)
      .innerJoin(users, eq(orders.userId, users.id))
      .orderBy(desc(orders.createdAt));

    res.json({
      orders: rows.map((r) => ({
        ...r.order,
        subtotal: toNumber(r.order.subtotal),
        discountAmount: toNumber(r.order.discountAmount),
        deliveryCharge: toNumber(r.order.deliveryCharge),
        totalAmount: toNumber(r.order.totalAmount),
        customerName: r.customerName,
        customerEmail: r.customerEmail,
      })),
    });
  } catch (err) {
    console.error('Admin orders error:', err);
    res.status(500).json({ error: 'Failed to load orders.' });
  }
});

adminRouter.patch('/orders/:id/status', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const status = String(req.body?.status || '').trim();
    const note = String(req.body?.note || `Admin updated order status to ${status}`).trim();

    const [updated] = await db
      .update(orders)
      .set({ status, updatedAt: new Date() })
      .where(eq(orders.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    await db
      .update(sellerOrders)
      .set({ status, updatedAt: new Date() })
      .where(eq(sellerOrders.orderId, id));

    await db.insert(orderStatusHistory).values({
      orderId: id,
      status,
      note,
      actorId: req.authUser!.id,
    });

    await createNotification({
      userId: updated.userId,
      title: `Order Update — ${updated.orderNumber}`,
      message: `Your order status has been updated to "${status}".`,
      type: 'ORDER_STATUS',
      link: `/orders/${updated.id}`,
    });

    await recordAuditLog({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'ORDER_STATUS_UPDATED',
      entityType: 'order',
      entityId: id,
      details: { status, note },
    });

    res.json({ order: updated });
  } catch (err) {
    console.error('Admin order status error:', err);
    res.status(500).json({ error: 'Failed to update order status.' });
  }
});

adminRouter.get('/payments', async (_req, res) => {
  try {
    const rows = await db
      .select({
        payment: payments,
        orderNumber: orders.orderNumber,
        customerEmail: users.email,
      })
      .from(payments)
      .innerJoin(orders, eq(payments.orderId, orders.id))
      .innerJoin(users, eq(payments.userId, users.id))
      .orderBy(desc(payments.createdAt));

    res.json({
      payments: rows.map((r) => ({
        ...r.payment,
        amount: toNumber(r.payment.amount),
        orderNumber: r.orderNumber,
        customerEmail: r.customerEmail,
      })),
    });
  } catch (err) {
    console.error('Admin payments error:', err);
    res.status(500).json({ error: 'Failed to load payments.' });
  }
});

adminRouter.get('/returns', async (_req, res) => {
  try {
    const rows = await db
      .select({
        ret: returnRequests,
        orderNumber: orders.orderNumber,
        customerName: users.fullName,
        customerEmail: users.email,
      })
      .from(returnRequests)
      .innerJoin(orders, eq(returnRequests.orderId, orders.id))
      .innerJoin(users, eq(returnRequests.userId, users.id))
      .orderBy(desc(returnRequests.createdAt));

    res.json({
      returns: rows.map((r) => ({
        ...r.ret,
        refundAmount: toNumber(r.ret.refundAmount),
        orderNumber: r.orderNumber,
        customerName: r.customerName,
        customerEmail: r.customerEmail,
      })),
    });
  } catch (err) {
    console.error('Admin returns error:', err);
    res.status(500).json({ error: 'Failed to load returns.' });
  }
});

adminRouter.patch('/returns/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const status = String(req.body?.status || '');
    const refundStatus = String(req.body?.refundStatus || '');
    const adminNotes = req.body?.adminNotes ? String(req.body.adminNotes).trim() : undefined;

    const existingRows = await db
      .select()
      .from(returnRequests)
      .where(eq(returnRequests.id, id))
      .limit(1);
    const ret = existingRows[0];
    if (!ret) {
      res.status(404).json({ error: 'Return request not found.' });
      return;
    }

    const [updated] = await db
      .update(returnRequests)
      .set({
        ...(status ? { status } : {}),
        ...(refundStatus ? { refundStatus } : {}),
        ...(adminNotes !== undefined ? { adminNotes } : {}),
        updatedAt: new Date(),
      })
      .where(eq(returnRequests.id, id))
      .returning();

    // Update parent order and record compensating ledger adjustment on refund completion
    if (refundStatus === 'COMPLETED' && ret.refundStatus !== 'COMPLETED') {
      await db
        .update(orders)
        .set({
          status: 'Refund Completed',
          paymentStatus: 'REFUNDED',
          updatedAt: new Date(),
        })
        .where(eq(orders.id, ret.orderId));

      await db.insert(orderStatusHistory).values({
        orderId: ret.orderId,
        status: 'Refund Completed',
        note: `Refund of ₹${toNumber(ret.refundAmount).toLocaleString('en-IN')} completed by JAIORA Admin.`,
        actorId: req.authUser!.id,
      });

      const subs = await db
        .select()
        .from(sellerOrders)
        .where(eq(sellerOrders.orderId, ret.orderId));

      for (const so of subs) {
        await db.insert(sellerLedgerEntries).values({
          sellerId: so.sellerId,
          sellerOrderId: so.id,
          entryType: 'REFUND_ADJUSTMENT',
          amount: toMoney(-toNumber(so.netSellerAmount)),
          description: `Return refund adjustment for ${so.subOrderNumber}`,
          referenceId: `RET-${ret.id}`,
          createdBy: req.authUser!.id,
        });
      }
    } else if (status === 'APPROVED') {
      await db
        .update(orders)
        .set({ status: 'Returned', updatedAt: new Date() })
        .where(eq(orders.id, ret.orderId));
    }

    await createNotification({
      userId: ret.userId,
      title: `Return / Refund Updated`,
      message: `Your ${ret.type.toLowerCase()} request is now "${updated.status}" (Refund: ${updated.refundStatus}).`,
      type: 'REFUND_UPDATED',
      link: `/orders/${ret.orderId}`,
    });

    await recordAuditLog({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'RETURN_UPDATED',
      entityType: 'return_request',
      entityId: id,
      details: { status, refundStatus, adminNotes },
    });

    res.json({ returnRequest: updated });
  } catch (err) {
    console.error('Admin return update error:', err);
    res.status(500).json({ error: 'Failed to update return request.' });
  }
});

// ==================================================
// COUPONS & BANNERS
// ==================================================

const couponSchema = z.object({
  code: z.string().trim().min(3).max(30),
  title: z.string().trim().min(3).max(160),
  discountType: z.enum(['PERCENT', 'FLAT']),
  discountValue: z.number().positive(),
  minOrderAmount: z.number().min(0).default(0),
  maxDiscount: z.number().positive().optional().nullable(),
  usageLimit: z.number().int().positive().default(500),
});

adminRouter.get('/coupons', async (_req, res) => {
  try {
    const list = await db.select().from(coupons).orderBy(desc(coupons.createdAt));
    res.json({
      coupons: list.map((c) => ({
        ...c,
        discountValue: toNumber(c.discountValue),
        minOrderAmount: toNumber(c.minOrderAmount),
        maxDiscount: c.maxDiscount ? toNumber(c.maxDiscount) : null,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load coupons.' });
  }
});

adminRouter.post('/coupons', async (req: AuthRequest, res) => {
  try {
    const parsed = couponSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid coupon data' });
      return;
    }
    const [created] = await db
      .insert(coupons)
      .values({
        code: parsed.data.code.toUpperCase(),
        title: parsed.data.title,
        discountType: parsed.data.discountType,
        discountValue: toMoney(parsed.data.discountValue),
        minOrderAmount: toMoney(parsed.data.minOrderAmount),
        maxDiscount: parsed.data.maxDiscount ? toMoney(parsed.data.maxDiscount) : null,
        usageLimit: parsed.data.usageLimit,
        isActive: true,
      })
      .returning();

    await recordAuditLog({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'COUPON_CREATED',
      entityType: 'coupon',
      entityId: created.id,
      details: { code: created.code },
    });

    res.status(201).json({ coupon: created });
  } catch (err: any) {
    if (err?.code === '23505') {
      res.status(409).json({ error: 'Coupon code already exists.' });
      return;
    }
    res.status(500).json({ error: 'Failed to create coupon.' });
  }
});

adminRouter.patch('/coupons/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [updated] = await db
      .update(coupons)
      .set({ isActive: Boolean(req.body?.isActive) })
      .where(eq(coupons.id, id))
      .returning();
    res.json({ coupon: updated });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update coupon.' });
  }
});

adminRouter.delete('/coupons/:id', async (req: AuthRequest, res) => {
  try {
    await db.delete(coupons).where(eq(coupons.id, Number(req.params.id)));
    res.json({ message: 'Coupon deleted.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete coupon.' });
  }
});

adminRouter.get('/banners', async (_req, res) => {
  try {
    const list = await db.select().from(banners).orderBy(asc(banners.displayOrder));
    res.json({ banners: list });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load banners.' });
  }
});

adminRouter.post('/banners', async (req: AuthRequest, res) => {
  try {
    const title = String(req.body?.title || '').trim();
    const subtitle = String(req.body?.subtitle || '').trim();
    const ctaLabel = String(req.body?.ctaLabel || 'Shop Now').trim();
    const ctaLink = String(req.body?.ctaLink || '/catalog').trim();
    const safeImg = sanitizeUrl(req.body?.imageUrl);
    if (!title || !safeImg) {
      res.status(400).json({ error: 'Title and valid image URL are required.' });
      return;
    }
    const [created] = await db
      .insert(banners)
      .values({ title, subtitle, ctaLabel, ctaLink, imageUrl: safeImg, isActive: true })
      .returning();
    res.status(201).json({ banner: created });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create banner.' });
  }
});

adminRouter.patch('/banners/:id', async (req: AuthRequest, res) => {
  try {
    const [updated] = await db
      .update(banners)
      .set({ isActive: Boolean(req.body?.isActive) })
      .where(eq(banners.id, Number(req.params.id)))
      .returning();
    res.json({ banner: updated });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update banner.' });
  }
});

adminRouter.delete('/banners/:id', async (req: AuthRequest, res) => {
  try {
    await db.delete(banners).where(eq(banners.id, Number(req.params.id)));
    res.json({ message: 'Banner deleted.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete banner.' });
  }
});

// ==================================================
// SELLER PAYOUT MANAGEMENT (RECORDED MANUAL PAYOUTS)
// ==================================================

adminRouter.get('/payouts', async (_req, res) => {
  try {
    const [allPayouts, allSellers] = await Promise.all([
      db
        .select({
          payout: payoutRequests,
          sellerName: sellers.businessName,
          sellerEmail: sellers.email,
          bankAccountMask: sellers.bankAccountMask,
        })
        .from(payoutRequests)
        .innerJoin(sellers, eq(payoutRequests.sellerId, sellers.id))
        .orderBy(desc(payoutRequests.createdAt)),
      db.select().from(sellers).where(eq(sellers.approvalStatus, 'APPROVED')),
    ]);

    const sellerBalances = await Promise.all(
      allSellers.map(async (s) => {
        const fin = await computeSellerFinancials(s.id);
        return {
          sellerId: s.id,
          businessName: s.businessName,
          commissionRate: toNumber(s.commissionRate),
          bankAccountMask: s.bankAccountMask,
          totalSales: fin.totalSales,
          platformCommission: fin.platformCommission,
          refundAdjustments: fin.refundAdjustments,
          netEarnings: fin.netEarnings,
          availableBalance: fin.availableBalance,
          pendingPayout: fin.pendingPayout,
          recordedPaidPayout: fin.recordedPaidPayout,
        };
      })
    );

    res.json({
      payouts: allPayouts.map((p) => ({
        ...p.payout,
        amount: toNumber(p.payout.amount),
        sellerName: p.sellerName,
        sellerEmail: p.sellerEmail,
        bankAccountMask: p.bankAccountMask,
      })),
      sellerBalances,
    });
  } catch (err) {
    console.error('Admin payouts error:', err);
    res.status(500).json({ error: 'Failed to load payouts.' });
  }
});

adminRouter.post('/payouts/:id/approve', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const adminNotes = String(req.body?.adminNotes || '').trim();
    const [updated] = await db
      .update(payoutRequests)
      .set({
        status: 'Payout Approved',
        adminNotes: adminNotes || null,
        processedBy: req.authUser!.id,
        updatedAt: new Date(),
      })
      .where(eq(payoutRequests.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Payout request not found.' });
      return;
    }

    const [seller] = await db.select().from(sellers).where(eq(sellers.id, updated.sellerId));
    if (seller) {
      await createNotification({
        userId: seller.userId,
        title: 'Payout Request Approved',
        message: `Your payout request of ₹${toNumber(updated.amount).toLocaleString('en-IN')} has been approved and queued for settlement recording.`,
        type: 'PAYOUT_UPDATE',
        link: '/seller',
        emailTo: seller.email,
      });
    }

    await recordAuditLog({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'PAYOUT_APPROVED',
      entityType: 'payout_request',
      entityId: id,
      details: { amount: updated.amount, adminNotes },
    });

    res.json({ payout: updated });
  } catch (err) {
    res.status(500).json({ error: 'Failed to approve payout.' });
  }
});

adminRouter.post('/payouts/:id/reject', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const reason = String(req.body?.reason || '').trim();
    if (reason.length < 3) {
      res.status(400).json({ error: 'Please provide a rejection reason.' });
      return;
    }

    const [updated] = await db
      .update(payoutRequests)
      .set({
        status: 'Payout Rejected',
        rejectionReason: reason,
        processedBy: req.authUser!.id,
        updatedAt: new Date(),
      })
      .where(eq(payoutRequests.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Payout request not found.' });
      return;
    }

    const [seller] = await db.select().from(sellers).where(eq(sellers.id, updated.sellerId));
    if (seller) {
      await createNotification({
        userId: seller.userId,
        title: 'Payout Request Rejected',
        message: `Your payout request of ₹${toNumber(updated.amount).toLocaleString('en-IN')} was rejected. Reason: ${reason}`,
        type: 'PAYOUT_UPDATE',
        link: '/seller',
        emailTo: seller.email,
      });
    }

    await recordAuditLog({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'PAYOUT_REJECTED',
      entityType: 'payout_request',
      entityId: id,
      details: { reason },
    });

    res.json({ payout: updated });
  } catch (err) {
    res.status(500).json({ error: 'Failed to reject payout.' });
  }
});

adminRouter.post('/payouts/:id/record', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const payoutReference = String(req.body?.payoutReference || '').trim();
    const payoutDate = String(
      req.body?.payoutDate || new Date().toISOString().slice(0, 10)
    ).trim();
    const adminNotes = String(req.body?.adminNotes || '').trim();

    if (payoutReference.length < 3) {
      res.status(400).json({ error: 'Please enter a settlement reference number.' });
      return;
    }

    const existingRows = await db
      .select()
      .from(payoutRequests)
      .where(eq(payoutRequests.id, id))
      .limit(1);
    const payout = existingRows[0];
    if (!payout) {
      res.status(404).json({ error: 'Payout request not found.' });
      return;
    }
    if (payout.status === 'Payout Recorded') {
      res.status(409).json({ error: 'This payout has already been recorded in the ledger.' });
      return;
    }

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(payoutRequests)
        .set({
          status: 'Payout Recorded',
          payoutReference,
          payoutDate,
          adminNotes: adminNotes || payout.adminNotes,
          processedBy: req.authUser!.id,
          updatedAt: new Date(),
        })
        .where(eq(payoutRequests.id, id))
        .returning();

      await tx.insert(sellerLedgerEntries).values({
        sellerId: payout.sellerId,
        entryType: 'PAYOUT_RECORDED',
        amount: toMoney(-toNumber(payout.amount)),
        description: `Manually recorded payout settlement (Ref: ${payoutReference}, Date: ${payoutDate}). Note: Manual ledger entry, not an automated bank transfer.`,
        referenceId: payoutReference,
        createdBy: req.authUser!.id,
      });

      return row;
    });

    const [seller] = await db.select().from(sellers).where(eq(sellers.id, payout.sellerId));
    if (seller) {
      await createNotification({
        userId: seller.userId,
        title: 'Payout Recorded in Ledger',
        message: `A manual payout entry of ₹${toNumber(payout.amount).toLocaleString('en-IN')} (Ref: ${payoutReference}) was recorded on ${payoutDate}.`,
        type: 'PAYOUT_RECORDED',
        link: '/seller',
        emailTo: seller.email,
      });
    }

    await recordAuditLog({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'PAYOUT_RECORDED',
      entityType: 'payout_request',
      entityId: id,
      details: { amount: payout.amount, payoutReference, payoutDate, adminNotes },
    });

    res.json({ payout: updated });
  } catch (err) {
    console.error('Record payout error:', err);
    res.status(500).json({ error: 'Failed to record payout entry.' });
  }
});

adminRouter.post('/payouts/manual', async (req: AuthRequest, res) => {
  try {
    const sellerId = Number(req.body?.sellerId);
    const amount = Number(req.body?.amount);
    const payoutReference = String(req.body?.payoutReference || '').trim();
    const payoutDate = String(
      req.body?.payoutDate || new Date().toISOString().slice(0, 10)
    ).trim();
    const adminNotes = String(req.body?.adminNotes || '').trim();

    if (!sellerId || !Number.isFinite(amount) || amount <= 0 || payoutReference.length < 3) {
      res.status(400).json({
        error: 'Seller, positive amount, and payout reference are required.',
      });
      return;
    }

    const fin = await computeSellerFinancials(sellerId);
    if (amount > fin.availableBalance) {
      res.status(400).json({
        error: `Amount exceeds seller available balance (₹${fin.availableBalance.toLocaleString('en-IN')}).`,
      });
      return;
    }

    const created = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(payoutRequests)
        .values({
          sellerId,
          amount: toMoney(amount),
          status: 'Payout Recorded',
          payoutReference,
          payoutDate,
          adminNotes: adminNotes || 'Recorded directly by administrator',
          processedBy: req.authUser!.id,
        })
        .returning();

      await tx.insert(sellerLedgerEntries).values({
        sellerId,
        entryType: 'PAYOUT_RECORDED',
        amount: toMoney(-amount),
        description: `Manually recorded payout settlement (Ref: ${payoutReference}, Date: ${payoutDate}).`,
        referenceId: payoutReference,
        createdBy: req.authUser!.id,
      });

      return row;
    });

    await recordAuditLog({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'MANUAL_PAYOUT_RECORDED',
      entityType: 'payout_request',
      entityId: created.id,
      details: { sellerId, amount, payoutReference, payoutDate },
    });

    res.status(201).json({ payout: created });
  } catch (err) {
    console.error('Manual payout error:', err);
    res.status(500).json({ error: 'Failed to record manual payout.' });
  }
});

// ==================================================
// AUDIT LOGS & WEBSITE SETTINGS / LEGAL PAGES
// ==================================================

adminRouter.get('/audit-logs', async (_req, res) => {
  try {
    const list = await db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(100);
    res.json({ logs: list });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load audit logs.' });
  }
});

adminRouter.get('/settings', async (_req, res) => {
  try {
    const map = await getPlatformSettingMap();
    // Never expose passcode hashes to client
    delete map.admin_passcode_hash;
    res.json({ settings: map });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load settings.' });
  }
});

adminRouter.put('/settings', async (req: AuthRequest, res) => {
  try {
    const entries = req.body?.settings;
    if (!entries || typeof entries !== 'object') {
      res.status(400).json({ error: 'Invalid settings payload.' });
      return;
    }

    const allowedKeys = new Set([
      'default_commission_rate',
      'free_delivery_threshold',
      'standard_delivery_fee',
      'gst_rate_percent',
      'support_email',
      'support_phone',
      'page_about',
      'page_contact',
      'page_privacy',
      'page_terms',
      'page_shipping',
      'page_cancellation',
      'page_returns',
      'page_seller_terms',
      'page_faq',
    ]);

    for (const [key, val] of Object.entries(entries)) {
      if (!allowedKeys.has(key)) continue;
      await db
        .insert(platformSettings)
        .values({
          key,
          value: String(val ?? ''),
          updatedBy: req.authUser!.id,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: platformSettings.key,
          set: {
            value: String(val ?? ''),
            updatedBy: req.authUser!.id,
            updatedAt: new Date(),
          },
        });
    }

    await recordAuditLog({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'SETTINGS_UPDATED',
      entityType: 'platform_settings',
      entityId: 'global',
      details: { keys: Object.keys(entries).filter((k) => allowedKeys.has(k)) },
    });

    res.json({ message: 'Platform settings and business pages updated.' });
  } catch (err) {
    console.error('Update settings error:', err);
    res.status(500).json({ error: 'Failed to update settings.' });
  }
});
