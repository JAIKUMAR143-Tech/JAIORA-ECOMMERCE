import { Router } from 'express';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  addresses,
  cartItems,
  coupons,
  notifications,
  orderItems,
  orderStatusHistory,
  orders,
  payments,
  productReviews,
  productVariants,
  products,
  returnRequests,
  sellerLedgerEntries,
  sellerOrders,
  sellers,
  supportTickets,
  ticketMessages,
  users,
  wishlists,
} from '../../db/schema.ts';
import { AuthRequest, requireAuth, requireRole } from '../authMiddleware.ts';
import { createNotification, notifyAdmins } from '../helpers.ts';
import {
  generateOrderNumber,
  generateTicketNumber,
  generateTransactionRef,
  toMoney,
  toNumber,
} from '../security.ts';
import { getSettingNumber } from '../seed.ts';
import { getStripeIntegrationStatus } from '../stripeService.ts';

export const commerceRouter = Router();

// ==================================================
// CART & SAVED FOR LATER
// ==================================================

async function buildCartResponse(userId: number) {
  const rows = await db
    .select({
      cartItem: cartItems,
      product: products,
      sellerName: sellers.businessName,
      sellerCommissionRate: sellers.commissionRate,
      variant: productVariants,
    })
    .from(cartItems)
    .innerJoin(products, eq(cartItems.productId, products.id))
    .innerJoin(sellers, eq(products.sellerId, sellers.id))
    .leftJoin(productVariants, eq(cartItems.variantId, productVariants.id))
    .where(eq(cartItems.userId, userId))
    .orderBy(desc(cartItems.createdAt));

  const formatItem = (r: (typeof rows)[number]) => {
    const unitPrice = r.variant?.priceOverride
      ? toNumber(r.variant.priceOverride)
      : toNumber(r.product.discountedPrice);
    const originalPrice = toNumber(r.product.originalPrice);
    const availableStock = r.variant ? r.variant.stock : r.product.stock;
    const variantLabel = r.variant
      ? [r.variant.color, r.variant.size].filter(Boolean).join(' · ')
      : null;

    return {
      id: r.cartItem.id,
      productId: r.product.id,
      slug: r.product.slug,
      name: r.product.name,
      brand: r.product.brand,
      primaryImage: r.product.primaryImage,
      sellerId: r.product.sellerId,
      sellerName: r.sellerName,
      sellerCommissionRate: toNumber(r.sellerCommissionRate),
      variantId: r.cartItem.variantId,
      variantLabel,
      quantity: r.cartItem.quantity,
      savedForLater: r.cartItem.savedForLater,
      unitPrice,
      originalPrice,
      lineTotal: Math.round(unitPrice * r.cartItem.quantity * 100) / 100,
      availableStock,
      inStock: availableStock >= r.cartItem.quantity && r.product.isActive,
    };
  };

  const formatted = rows.map(formatItem);
  const activeItems = formatted.filter((i) => !i.savedForLater);
  const savedItems = formatted.filter((i) => i.savedForLater);

  const subtotal = activeItems.reduce((sum, i) => sum + i.lineTotal, 0);
  const mrpTotal = activeItems.reduce((sum, i) => sum + i.originalPrice * i.quantity, 0);
  const productSavings = Math.max(0, Math.round((mrpTotal - subtotal) * 100) / 100);

  const freeThreshold = await getSettingNumber('free_delivery_threshold', 499);
  const stdFee = await getSettingNumber('standard_delivery_fee', 49);
  const deliveryCharge = activeItems.length === 0 ? 0 : subtotal >= freeThreshold ? 0 : stdFee;

  return {
    items: activeItems,
    savedForLater: savedItems,
    summary: {
      itemCount: activeItems.reduce((sum, i) => sum + i.quantity, 0),
      subtotal: Math.round(subtotal * 100) / 100,
      mrpTotal: Math.round(mrpTotal * 100) / 100,
      productSavings,
      deliveryCharge,
      freeDeliveryThreshold: freeThreshold,
      estimatedTotal: Math.round((subtotal + deliveryCharge) * 100) / 100,
    },
  };
}

commerceRouter.get('/cart', requireAuth, async (req: AuthRequest, res) => {
  try {
    const cart = await buildCartResponse(req.authUser!.id);
    res.json(cart);
  } catch (err) {
    console.error('Get cart error:', err);
    res.status(500).json({ error: 'Failed to load shopping cart.' });
  }
});

commerceRouter.post('/cart', requireAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.body?.productId);
    const variantId = req.body?.variantId ? Number(req.body.variantId) : null;
    const quantity = Math.max(1, Math.min(20, Number(req.body?.quantity || 1)));

    const prodRows = await db
      .select()
      .from(products)
      .where(and(eq(products.id, productId), eq(products.isActive, true)))
      .limit(1);
    if (!prodRows[0]) {
      res.status(404).json({ error: 'Product is unavailable.' });
      return;
    }

    let availableStock = prodRows[0].stock;
    if (variantId) {
      const vRows = await db
        .select()
        .from(productVariants)
        .where(and(eq(productVariants.id, variantId), eq(productVariants.productId, productId)))
        .limit(1);
      if (!vRows[0]) {
        res.status(404).json({ error: 'Selected variant not found.' });
        return;
      }
      availableStock = vRows[0].stock;
    }

    if (availableStock < quantity) {
      res.status(400).json({ error: `Only ${availableStock} unit(s) currently in stock.` });
      return;
    }

    const existingRows = await db
      .select()
      .from(cartItems)
      .where(
        and(
          eq(cartItems.userId, req.authUser!.id),
          eq(cartItems.productId, productId),
          eq(cartItems.savedForLater, false)
        )
      );

    const match = existingRows.find((r) => (r.variantId ?? null) === (variantId ?? null));
    if (match) {
      const nextQty = match.quantity + quantity;
      if (nextQty > availableStock) {
        res.status(400).json({ error: `Cannot exceed available stock (${availableStock}).` });
        return;
      }
      await db
        .update(cartItems)
        .set({ quantity: nextQty, updatedAt: new Date() })
        .where(eq(cartItems.id, match.id));
    } else {
      await db.insert(cartItems).values({
        userId: req.authUser!.id,
        productId,
        variantId,
        quantity,
        savedForLater: false,
      });
    }

    const cart = await buildCartResponse(req.authUser!.id);
    res.status(201).json(cart);
  } catch (err) {
    console.error('Add cart error:', err);
    res.status(500).json({ error: 'Failed to add item to cart.' });
  }
});

commerceRouter.patch('/cart/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const itemId = Number(req.params.id);
    const existingRows = await db
      .select()
      .from(cartItems)
      .where(and(eq(cartItems.id, itemId), eq(cartItems.userId, req.authUser!.id)))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) {
      res.status(404).json({ error: 'Cart item not found.' });
      return;
    }

    const updates: Partial<typeof cartItems.$inferInsert> = { updatedAt: new Date() };
    if (typeof req.body?.savedForLater === 'boolean') {
      updates.savedForLater = req.body.savedForLater;
    }
    if (req.body?.quantity !== undefined) {
      const qty = Number(req.body.quantity);
      if (qty <= 0) {
        await db.delete(cartItems).where(eq(cartItems.id, itemId));
        res.json(await buildCartResponse(req.authUser!.id));
        return;
      }
      let maxStock = 0;
      if (existing.variantId) {
        const v = await db
          .select({ stock: productVariants.stock })
          .from(productVariants)
          .where(eq(productVariants.id, existing.variantId))
          .limit(1);
        maxStock = v[0]?.stock ?? 0;
      } else {
        const p = await db
          .select({ stock: products.stock })
          .from(products)
          .where(eq(products.id, existing.productId))
          .limit(1);
        maxStock = p[0]?.stock ?? 0;
      }
      if (qty > maxStock) {
        res.status(400).json({ error: `Only ${maxStock} unit(s) available in stock.` });
        return;
      }
      updates.quantity = qty;
    }

    await db.update(cartItems).set(updates).where(eq(cartItems.id, itemId));
    res.json(await buildCartResponse(req.authUser!.id));
  } catch (err) {
    console.error('Update cart error:', err);
    res.status(500).json({ error: 'Failed to update cart item.' });
  }
});

commerceRouter.delete('/cart/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const itemId = Number(req.params.id);
    await db
      .delete(cartItems)
      .where(and(eq(cartItems.id, itemId), eq(cartItems.userId, req.authUser!.id)));
    res.json(await buildCartResponse(req.authUser!.id));
  } catch (err) {
    console.error('Delete cart error:', err);
    res.status(500).json({ error: 'Failed to remove item from cart.' });
  }
});

// ==================================================
// WISHLIST
// ==================================================

commerceRouter.get('/wishlist', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        wishlistId: wishlists.id,
        product: products,
        sellerName: sellers.businessName,
      })
      .from(wishlists)
      .innerJoin(products, eq(wishlists.productId, products.id))
      .innerJoin(sellers, eq(products.sellerId, sellers.id))
      .where(eq(wishlists.userId, req.authUser!.id))
      .orderBy(desc(wishlists.createdAt));

    res.json({
      items: rows.map((r) => {
        const orig = toNumber(r.product.originalPrice);
        const disc = toNumber(r.product.discountedPrice);
        return {
          wishlistId: r.wishlistId,
          ...r.product,
          originalPrice: orig,
          discountedPrice: disc,
          ratingAvg: toNumber(r.product.ratingAvg),
          discountPercent: orig > 0 ? Math.round(((orig - disc) / orig) * 100) : 0,
          sellerName: r.sellerName,
        };
      }),
    });
  } catch (err) {
    console.error('Wishlist error:', err);
    res.status(500).json({ error: 'Failed to load wishlist.' });
  }
});

commerceRouter.post('/wishlist/toggle', requireAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.body?.productId);
    const existing = await db
      .select()
      .from(wishlists)
      .where(and(eq(wishlists.userId, req.authUser!.id), eq(wishlists.productId, productId)))
      .limit(1);

    if (existing[0]) {
      await db.delete(wishlists).where(eq(wishlists.id, existing[0].id));
      res.json({ wishlisted: false });
      return;
    }

    await db.insert(wishlists).values({ userId: req.authUser!.id, productId });
    res.status(201).json({ wishlisted: true });
  } catch (err) {
    console.error('Wishlist toggle error:', err);
    res.status(500).json({ error: 'Failed to update wishlist.' });
  }
});

commerceRouter.post('/wishlist/:productId/move-to-cart', requireAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.params.productId);
    const prodRows = await db
      .select()
      .from(products)
      .where(and(eq(products.id, productId), eq(products.isActive, true)))
      .limit(1);
    if (!prodRows[0] || prodRows[0].stock < 1) {
      res.status(400).json({ error: 'Product is currently out of stock.' });
      return;
    }

    await db.insert(cartItems).values({
      userId: req.authUser!.id,
      productId,
      quantity: 1,
      savedForLater: false,
    });
    await db
      .delete(wishlists)
      .where(and(eq(wishlists.userId, req.authUser!.id), eq(wishlists.productId, productId)));

    res.json({ message: 'Moved to cart.', cart: await buildCartResponse(req.authUser!.id) });
  } catch (err) {
    console.error('Move wishlist to cart error:', err);
    res.status(500).json({ error: 'Failed to move item to cart.' });
  }
});

// ==================================================
// ADDRESSES
// ==================================================

const addressSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(8).max(20),
  line1: z.string().trim().min(4).max(200),
  line2: z.string().trim().max(200).optional().nullable(),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  pincode: z.string().trim().regex(/^\d{6}$/, 'Indian PIN code must be 6 digits'),
  label: z.enum(['Home', 'Work', 'Other']).default('Home'),
  isDefault: z.boolean().optional(),
});

commerceRouter.get('/addresses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const list = await db
      .select()
      .from(addresses)
      .where(eq(addresses.userId, req.authUser!.id))
      .orderBy(desc(addresses.isDefault), desc(addresses.createdAt));
    res.json({ addresses: list });
  } catch (err) {
    console.error('Get addresses error:', err);
    res.status(500).json({ error: 'Failed to load addresses.' });
  }
});

commerceRouter.post('/addresses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = addressSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid address.' });
      return;
    }

    const existing = await db
      .select({ id: addresses.id })
      .from(addresses)
      .where(eq(addresses.userId, req.authUser!.id));

    const makeDefault = parsed.data.isDefault || existing.length === 0;
    if (makeDefault) {
      await db
        .update(addresses)
        .set({ isDefault: false })
        .where(eq(addresses.userId, req.authUser!.id));
    }

    const inserted = await db
      .insert(addresses)
      .values({
        userId: req.authUser!.id,
        fullName: parsed.data.fullName,
        phone: parsed.data.phone,
        line1: parsed.data.line1,
        line2: parsed.data.line2 || null,
        city: parsed.data.city,
        state: parsed.data.state,
        pincode: parsed.data.pincode,
        label: parsed.data.label,
        isDefault: makeDefault,
      })
      .returning();

    res.status(201).json({ address: inserted[0] });
  } catch (err) {
    console.error('Create address error:', err);
    res.status(500).json({ error: 'Failed to save address.' });
  }
});

commerceRouter.put('/addresses/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const parsed = addressSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid address.' });
      return;
    }
    if (parsed.data.isDefault) {
      await db
        .update(addresses)
        .set({ isDefault: false })
        .where(eq(addresses.userId, req.authUser!.id));
    }
    const updated = await db
      .update(addresses)
      .set({
        fullName: parsed.data.fullName,
        phone: parsed.data.phone,
        line1: parsed.data.line1,
        line2: parsed.data.line2 || null,
        city: parsed.data.city,
        state: parsed.data.state,
        pincode: parsed.data.pincode,
        label: parsed.data.label,
        ...(parsed.data.isDefault !== undefined ? { isDefault: parsed.data.isDefault } : {}),
      })
      .where(and(eq(addresses.id, id), eq(addresses.userId, req.authUser!.id)))
      .returning();

    if (!updated[0]) {
      res.status(404).json({ error: 'Address not found.' });
      return;
    }
    res.json({ address: updated[0] });
  } catch (err) {
    console.error('Update address error:', err);
    res.status(500).json({ error: 'Failed to update address.' });
  }
});

commerceRouter.post('/addresses/:id/default', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db
      .update(addresses)
      .set({ isDefault: false })
      .where(eq(addresses.userId, req.authUser!.id));
    await db
      .update(addresses)
      .set({ isDefault: true })
      .where(and(eq(addresses.id, id), eq(addresses.userId, req.authUser!.id)));
    res.json({ message: 'Default delivery address updated.' });
  } catch (err) {
    console.error('Default address error:', err);
    res.status(500).json({ error: 'Failed to set default address.' });
  }
});

commerceRouter.delete('/addresses/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db
      .delete(addresses)
      .where(and(eq(addresses.id, id), eq(addresses.userId, req.authUser!.id)));
    res.json({ message: 'Address deleted.' });
  } catch (err) {
    console.error('Delete address error:', err);
    res.status(500).json({ error: 'Failed to delete address.' });
  }
});

// ==================================================
// COUPONS & SERVER-SIDE CHECKOUT CALCULATION
// ==================================================

async function computeCouponDiscount(code: string | null | undefined, subtotal: number) {
  if (!code || !code.trim()) {
    return { coupon: null, discountAmount: 0, error: null };
  }
  const normalized = code.trim().toUpperCase();
  const rows = await db
    .select()
    .from(coupons)
    .where(and(eq(coupons.code, normalized), eq(coupons.isActive, true)))
    .limit(1);

  const coupon = rows[0];
  if (!coupon) {
    return { coupon: null, discountAmount: 0, error: 'Coupon code is invalid or inactive.' };
  }
  if (coupon.expiresAt && coupon.expiresAt.getTime() < Date.now()) {
    return { coupon: null, discountAmount: 0, error: 'This coupon has expired.' };
  }
  if (coupon.usedCount >= coupon.usageLimit) {
    return { coupon: null, discountAmount: 0, error: 'Coupon usage limit has been reached.' };
  }
  const minOrder = toNumber(coupon.minOrderAmount);
  if (subtotal < minOrder) {
    return {
      coupon: null,
      discountAmount: 0,
      error: `Minimum order of ₹${minOrder.toLocaleString('en-IN')} required for ${coupon.code}.`,
    };
  }

  let discount = 0;
  if (coupon.discountType === 'PERCENT') {
    discount = (subtotal * toNumber(coupon.discountValue)) / 100;
    const cap = coupon.maxDiscount ? toNumber(coupon.maxDiscount) : Infinity;
    discount = Math.min(discount, cap);
  } else {
    discount = toNumber(coupon.discountValue);
  }

  discount = Math.min(subtotal, Math.round(discount * 100) / 100);
  return { coupon, discountAmount: discount, error: null };
}

commerceRouter.get('/coupons/active', async (_req, res) => {
  try {
    const list = await db
      .select()
      .from(coupons)
      .where(eq(coupons.isActive, true))
      .orderBy(desc(coupons.createdAt));
    res.json({ coupons: list });
  } catch (err) {
    console.error('Active coupons error:', err);
    res.status(500).json({ error: 'Failed to load coupons.' });
  }
});

commerceRouter.post('/coupons/validate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const cart = await buildCartResponse(req.authUser!.id);
    const code = String(req.body?.code || '').trim();
    const result = await computeCouponDiscount(code, cart.summary.subtotal);
    if (result.error) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({
      valid: true,
      code: result.coupon?.code,
      title: result.coupon?.title,
      discountAmount: result.discountAmount,
    });
  } catch (err) {
    console.error('Validate coupon error:', err);
    res.status(500).json({ error: 'Failed to validate coupon.' });
  }
});

commerceRouter.post('/checkout/preview', requireAuth, async (req: AuthRequest, res) => {
  try {
    const cart = await buildCartResponse(req.authUser!.id);
    if (cart.items.length === 0) {
      res.status(400).json({ error: 'Your cart is empty.' });
      return;
    }

    const couponCode = req.body?.couponCode ? String(req.body.couponCode) : null;
    const couponRes = await computeCouponDiscount(couponCode, cart.summary.subtotal);
    const gstPercent = await getSettingNumber('gst_rate_percent', 18);

    const taxableBase = Math.max(0, cart.summary.subtotal - couponRes.discountAmount);
    // Prices in Indian retail are MRP/inclusive; expose GST component transparently
    const gstComponent =
      Math.round((taxableBase - taxableBase / (1 + gstPercent / 100)) * 100) / 100;
    const totalPayable =
      Math.round((taxableBase + cart.summary.deliveryCharge) * 100) / 100;

    // Group by seller for transparent multi-seller fulfillment preview
    const bySeller = new Map<
      number,
      { sellerId: number; sellerName: string; itemCount: number; subtotal: number }
    >();
    for (const item of cart.items) {
      const existing = bySeller.get(item.sellerId) || {
        sellerId: item.sellerId,
        sellerName: item.sellerName,
        itemCount: 0,
        subtotal: 0,
      };
      existing.itemCount += item.quantity;
      existing.subtotal = Math.round((existing.subtotal + item.lineTotal) * 100) / 100;
      bySeller.set(item.sellerId, existing);
    }

    res.json({
      items: cart.items,
      sellerPackages: Array.from(bySeller.values()),
      pricing: {
        subtotal: cart.summary.subtotal,
        mrpTotal: cart.summary.mrpTotal,
        productSavings: cart.summary.productSavings,
        couponCode: couponRes.coupon?.code ?? null,
        couponDiscount: couponRes.discountAmount,
        couponError: couponRes.error,
        deliveryCharge: cart.summary.deliveryCharge,
        gstIncluded: gstComponent,
        gstRatePercent: gstPercent,
        totalPayable,
      },
      stripeStatus: getStripeIntegrationStatus(),
    });
  } catch (err) {
    console.error('Checkout preview error:', err);
    res.status(500).json({ error: 'Failed to calculate checkout summary.' });
  }
});

// ==================================================
// ORDER CREATION & SIMULATED PAYMENT GATEWAY / COD
// ==================================================

const createOrderSchema = z.object({
  addressId: z.number().int().positive(),
  paymentMethod: z.enum(['SIMULATED_ONLINE', 'COD']),
  couponCode: z.string().trim().optional().nullable(),
  idempotencyKey: z.string().trim().min(8).max(120).optional(),
});

commerceRouter.post('/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid checkout input' });
      return;
    }

    const userId = req.authUser!.id;
    const idempotencyKey =
      parsed.data.idempotencyKey || `IDEMP-${userId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    // Prevent duplicate order/payment submission with the same idempotencyKey
    const existingPayment = await db
      .select()
      .from(payments)
      .where(eq(payments.idempotencyKey, idempotencyKey))
      .limit(1);

    if (existingPayment[0]) {
      const existingOrder = await db
        .select()
        .from(orders)
        .where(eq(orders.id, existingPayment[0].orderId))
        .limit(1);
      res.status(200).json({
        duplicatePrevented: true,
        order: existingOrder[0],
        payment: existingPayment[0],
      });
      return;
    }

    const addrRows = await db
      .select()
      .from(addresses)
      .where(and(eq(addresses.id, parsed.data.addressId), eq(addresses.userId, userId)))
      .limit(1);
    const addr = addrRows[0];
    if (!addr) {
      res.status(404).json({ error: 'Selected delivery address not found.' });
      return;
    }

    const cart = await buildCartResponse(userId);
    if (cart.items.length === 0) {
      res.status(400).json({ error: 'Your cart is empty.' });
      return;
    }

    // Re-validate stock for every line item on backend
    for (const item of cart.items) {
      if (!item.inStock || item.availableStock < item.quantity) {
        res.status(400).json({
          error: `"${item.name}" has only ${item.availableStock} unit(s) available.`,
        });
        return;
      }
    }

    const couponRes = await computeCouponDiscount(parsed.data.couponCode, cart.summary.subtotal);
    if (parsed.data.couponCode && couponRes.error) {
      res.status(400).json({ error: couponRes.error });
      return;
    }

    const gstPercent = await getSettingNumber('gst_rate_percent', 18);
    const taxableBase = Math.max(0, cart.summary.subtotal - couponRes.discountAmount);
    const gstComponent =
      Math.round((taxableBase - taxableBase / (1 + gstPercent / 100)) * 100) / 100;
    const totalAmount =
      Math.round((taxableBase + cart.summary.deliveryCharge) * 100) / 100;

    const isCod = parsed.data.paymentMethod === 'COD';
    const orderNumber = generateOrderNumber();
    const txRef = generateTransactionRef(isCod ? 'COD' : 'SIM');

    // Transactional order creation, multi-seller splitting, inventory deduction, and payment log
    const created = await db.transaction(async (tx) => {
      const [order] = await tx
        .insert(orders)
        .values({
          orderNumber,
          userId,
          addressSnapshot: {
            fullName: addr.fullName,
            phone: addr.phone,
            line1: addr.line1,
            line2: addr.line2,
            city: addr.city,
            state: addr.state,
            pincode: addr.pincode,
            label: addr.label,
          },
          subtotal: toMoney(cart.summary.subtotal),
          discountAmount: toMoney(couponRes.discountAmount),
          couponCode: couponRes.coupon?.code ?? null,
          deliveryCharge: toMoney(cart.summary.deliveryCharge),
          taxAmount: toMoney(gstComponent),
          totalAmount: toMoney(totalAmount),
          paymentMethod: parsed.data.paymentMethod,
          paymentStatus: isCod ? 'COD_PENDING' : 'PENDING',
          status: isCod ? 'Order Confirmed' : 'Order Placed',
        })
        .returning();

      // Group cart items by seller to create seller-specific fulfillment sub-orders
      const grouped = new Map<number, typeof cart.items>();
      for (const item of cart.items) {
        const arr = grouped.get(item.sellerId) || [];
        arr.push(item);
        grouped.set(item.sellerId, arr);
      }

      const createdSellerOrders: Array<{
        sellerOrder: typeof sellerOrders.$inferSelect;
        sellerId: number;
      }> = [];

      let subIdx = 1;
      for (const [sellerId, sellerItems] of grouped.entries()) {
        const subSubtotal = sellerItems.reduce((s, i) => s + i.lineTotal, 0);
        const commRate = sellerItems[0].sellerCommissionRate;
        const commAmt = Math.round(((subSubtotal * commRate) / 100) * 100) / 100;
        const netAmt = Math.round((subSubtotal - commAmt) * 100) / 100;

        const [so] = await tx
          .insert(sellerOrders)
          .values({
            orderId: order.id,
            sellerId,
            subOrderNumber: `${orderNumber}-S${subIdx++}`,
            subtotal: toMoney(subSubtotal),
            commissionRate: toMoney(commRate),
            commissionAmount: toMoney(commAmt),
            netSellerAmount: toMoney(netAmt),
            status: isCod ? 'Order Confirmed' : 'Order Placed',
          })
          .returning();

        createdSellerOrders.push({ sellerOrder: so, sellerId });

        for (const item of sellerItems) {
          await tx.insert(orderItems).values({
            orderId: order.id,
            sellerOrderId: so.id,
            productId: item.productId,
            sellerId,
            productName: item.name,
            productImage: item.primaryImage,
            variantLabel: item.variantLabel,
            unitPrice: toMoney(item.unitPrice),
            originalPrice: toMoney(item.originalPrice),
            quantity: item.quantity,
            lineTotal: toMoney(item.lineTotal),
          });

          // Atomic stock decrement
          await tx
            .update(products)
            .set({
              stock: sql`GREATEST(0, ${products.stock} - ${item.quantity})`,
              updatedAt: new Date(),
            })
            .where(eq(products.id, item.productId));

          if (item.variantId) {
            await tx
              .update(productVariants)
              .set({
                stock: sql`GREATEST(0, ${productVariants.stock} - ${item.quantity})`,
              })
              .where(eq(productVariants.id, item.variantId));
          }
        }
      }

      await tx.insert(orderStatusHistory).values({
        orderId: order.id,
        status: isCod ? 'Order Confirmed' : 'Order Placed',
        note: isCod
          ? 'Cash on Delivery order confirmed. Payment pending collection upon delivery.'
          : 'Order created. Awaiting JAIORA Simulated Online Payment confirmation.',
        actorId: userId,
      });

      const [payment] = await tx
        .insert(payments)
        .values({
          orderId: order.id,
          userId,
          method: parsed.data.paymentMethod,
          status: isCod ? 'COD_PENDING' : 'PENDING',
          amount: toMoney(totalAmount),
          transactionRef: txRef,
          idempotencyKey,
          gatewayMode: isCod ? 'COD' : 'SIMULATED',
          metadata: {
            note: isCod
              ? 'Cash on Delivery — pending collection'
              : 'Phase 1 Simulated Online Payment Gateway (not real card billing)',
          },
        })
        .returning();

      if (couponRes.coupon) {
        await tx
          .update(coupons)
          .set({ usedCount: sql`${coupons.usedCount} + 1` })
          .where(eq(coupons.id, couponRes.coupon.id));
      }

      if (isCod) {
        await tx
          .delete(cartItems)
          .where(and(eq(cartItems.userId, userId), eq(cartItems.savedForLater, false)));
      }

      return { order, payment, createdSellerOrders };
    });

    // Post-transaction notifications & low stock alerts
    if (isCod) {
      await createNotification({
        userId,
        title: `Order Confirmed — ${created.order.orderNumber}`,
        message: `Your Cash on Delivery order of ₹${totalAmount.toLocaleString('en-IN')} is confirmed. Pay ₹${totalAmount.toLocaleString('en-IN')} upon delivery.`,
        type: 'ORDER_CONFIRMED',
        link: `/orders/${created.order.id}`,
        emailTo: req.authUser!.email,
      });

      for (const { sellerOrder, sellerId } of created.createdSellerOrders) {
        const sRow = await db.select().from(sellers).where(eq(sellers.id, sellerId)).limit(1);
        if (sRow[0]) {
          await createNotification({
            userId: sRow[0].userId,
            title: `New Seller Order — ${sellerOrder.subOrderNumber}`,
            message: `You received a new COD sub-order worth ₹${toNumber(sellerOrder.subtotal).toLocaleString('en-IN')}. Please pack and dispatch promptly.`,
            type: 'SELLER_NEW_ORDER',
            link: '/seller',
            emailTo: sRow[0].email,
          });
        }
      }

      await notifyAdmins({
        title: `New Order Placed — ${created.order.orderNumber}`,
        message: `${req.authUser!.fullName} placed a COD order worth ₹${totalAmount.toLocaleString('en-IN')}.`,
        type: 'ADMIN_NEW_ORDER',
        link: '/admin',
      });
    }

    // Check low-stock alerts on ordered products
    for (const item of cart.items) {
      const pRow = await db
        .select({
          id: products.id,
          name: products.name,
          stock: products.stock,
          lowStockThreshold: products.lowStockThreshold,
          sellerUserId: sellers.userId,
          sellerEmail: sellers.email,
        })
        .from(products)
        .innerJoin(sellers, eq(products.sellerId, sellers.id))
        .where(eq(products.id, item.productId))
        .limit(1);

      if (pRow[0] && pRow[0].stock <= pRow[0].lowStockThreshold) {
        await createNotification({
          userId: pRow[0].sellerUserId,
          title: 'Low Stock Alert',
          message: `"${pRow[0].name}" has dropped to ${pRow[0].stock} unit(s) remaining.`,
          type: 'LOW_STOCK',
          link: '/seller',
          emailTo: pRow[0].sellerEmail,
        });
      }
    }

    res.status(201).json({
      order: created.order,
      payment: created.payment,
    });
  } catch (err) {
    console.error('Create order error:', err);
    res.status(500).json({ error: 'Failed to place order.' });
  }
});

const simulatePaymentSchema = z.object({
  orderId: z.number().int().positive(),
  outcome: z.enum(['SUCCESS', 'FAILED', 'CANCELLED']),
  simulatedChannel: z.enum(['UPI_SIM', 'CARD_SIM', 'NETBANKING_SIM']).default('UPI_SIM'),
});

commerceRouter.post('/payments/simulate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = simulatePaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid payment simulation parameters.' });
      return;
    }

    const orderRows = await db
      .select()
      .from(orders)
      .where(and(eq(orders.id, parsed.data.orderId), eq(orders.userId, req.authUser!.id)))
      .limit(1);
    const order = orderRows[0];
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const paymentRows = await db
      .select()
      .from(payments)
      .where(eq(payments.orderId, order.id))
      .orderBy(desc(payments.createdAt))
      .limit(1);
    const payment = paymentRows[0];
    if (!payment) {
      res.status(404).json({ error: 'Payment record not found.' });
      return;
    }

    // Strictly prevent duplicate payment processing
    if (payment.status === 'SUCCESS') {
      res.status(409).json({
        error: 'Payment has already been completed for this order. Duplicate charge prevented.',
        order,
        payment,
      });
      return;
    }

    const subOrders = await db
      .select()
      .from(sellerOrders)
      .where(eq(sellerOrders.orderId, order.id));

    if (parsed.data.outcome === 'SUCCESS') {
      await db.transaction(async (tx) => {
        await tx
          .update(payments)
          .set({
            status: 'SUCCESS',
            metadata: {
              simulatedChannel: parsed.data.simulatedChannel,
              disclaimer: 'JAIORA Phase 1 Simulated Online Payment — not a real charge',
              completedAt: new Date().toISOString(),
            },
            updatedAt: new Date(),
          })
          .where(eq(payments.id, payment.id));

        await tx
          .update(orders)
          .set({
            paymentStatus: 'PAID',
            status: 'Order Confirmed',
            updatedAt: new Date(),
          })
          .where(eq(orders.id, order.id));

        await tx
          .update(sellerOrders)
          .set({ status: 'Order Confirmed', updatedAt: new Date() })
          .where(eq(sellerOrders.orderId, order.id));

        await tx.insert(orderStatusHistory).values({
          orderId: order.id,
          status: 'Order Confirmed',
          note: `Simulated Online Payment succeeded (${parsed.data.simulatedChannel}, Ref: ${payment.transactionRef}).`,
          actorId: req.authUser!.id,
        });

        // Write immutable ledger entries (GROSS_SALE + COMMISSION_FEE) per seller sub-order
        for (const so of subOrders) {
          await tx.insert(sellerLedgerEntries).values([
            {
              sellerId: so.sellerId,
              sellerOrderId: so.id,
              entryType: 'GROSS_SALE',
              amount: so.subtotal,
              description: `Gross sale for sub-order ${so.subOrderNumber}`,
              referenceId: payment.transactionRef,
              createdBy: req.authUser!.id,
            },
            {
              sellerId: so.sellerId,
              sellerOrderId: so.id,
              entryType: 'COMMISSION_FEE',
              amount: toMoney(-toNumber(so.commissionAmount)),
              description: `JAIORA platform commission (${so.commissionRate}%) for ${so.subOrderNumber}`,
              referenceId: payment.transactionRef,
              createdBy: req.authUser!.id,
            },
          ]);
        }

        await tx
          .delete(cartItems)
          .where(and(eq(cartItems.userId, req.authUser!.id), eq(cartItems.savedForLater, false)));
      });

      await createNotification({
        userId: req.authUser!.id,
        title: `Payment Successful — ${order.orderNumber}`,
        message: `Your simulated payment of ₹${toNumber(order.totalAmount).toLocaleString('en-IN')} (Ref: ${payment.transactionRef}) succeeded and your order is confirmed.`,
        type: 'PAYMENT_SUCCESS',
        link: `/orders/${order.id}`,
        emailTo: req.authUser!.email,
      });

      for (const so of subOrders) {
        const sRow = await db.select().from(sellers).where(eq(sellers.id, so.sellerId)).limit(1);
        if (sRow[0]) {
          await createNotification({
            userId: sRow[0].userId,
            title: `New Paid Seller Order — ${so.subOrderNumber}`,
            message: `New prepaid order worth ₹${toNumber(so.subtotal).toLocaleString('en-IN')} ready for processing.`,
            type: 'SELLER_NEW_ORDER',
            link: '/seller',
            emailTo: sRow[0].email,
          });
        }
      }

      await notifyAdmins({
        title: `New Prepaid Order — ${order.orderNumber}`,
        message: `${req.authUser!.fullName} completed simulated online payment of ₹${toNumber(order.totalAmount).toLocaleString('en-IN')}.`,
        type: 'ADMIN_NEW_ORDER',
        link: '/admin',
      });
    } else {
      const nextStatus = parsed.data.outcome === 'FAILED' ? 'FAILED' : 'CANCELLED';
      await db.transaction(async (tx) => {
        await tx
          .update(payments)
          .set({
            status: nextStatus,
            metadata: {
              simulatedChannel: parsed.data.simulatedChannel,
              reason:
                nextStatus === 'FAILED'
                  ? 'Simulated bank decline (Phase 1 test scenario)'
                  : 'Payment cancelled by customer',
            },
            updatedAt: new Date(),
          })
          .where(eq(payments.id, payment.id));

        await tx
          .update(orders)
          .set({
            paymentStatus: nextStatus,
            status: 'Cancelled',
            updatedAt: new Date(),
          })
          .where(eq(orders.id, order.id));

        await tx
          .update(sellerOrders)
          .set({ status: 'Cancelled', updatedAt: new Date() })
          .where(eq(sellerOrders.orderId, order.id));

        await tx.insert(orderStatusHistory).values({
          orderId: order.id,
          status: 'Cancelled',
          note:
            nextStatus === 'FAILED'
              ? `Simulated payment failed (Ref: ${payment.transactionRef}). Inventory restored.`
              : `Simulated payment cancelled by customer. Inventory restored.`,
          actorId: req.authUser!.id,
        });

        // Restore reserved stock
        const items = await tx
          .select()
          .from(orderItems)
          .where(eq(orderItems.orderId, order.id));
        for (const item of items) {
          await tx
            .update(products)
            .set({ stock: sql`${products.stock} + ${item.quantity}` })
            .where(eq(products.id, item.productId));
        }
      });

      await createNotification({
        userId: req.authUser!.id,
        title:
          nextStatus === 'FAILED'
            ? `Payment Failed — ${order.orderNumber}`
            : `Payment Cancelled — ${order.orderNumber}`,
        message: `Simulated payment for order ${order.orderNumber} ended with status ${nextStatus}. Your cart items remain available to retry.`,
        type: 'PAYMENT_FAILED',
        link: `/orders/${order.id}`,
        emailTo: req.authUser!.email,
      });
    }

    const [updatedOrder] = await db.select().from(orders).where(eq(orders.id, order.id));
    const [updatedPayment] = await db.select().from(payments).where(eq(payments.id, payment.id));

    res.json({ order: updatedOrder, payment: updatedPayment });
  } catch (err) {
    console.error('Simulate payment error:', err);
    res.status(500).json({ error: 'Payment simulation failed.' });
  }
});

commerceRouter.get('/payments/stripe-status', (_req, res) => {
  res.json(getStripeIntegrationStatus());
});

// ==================================================
// CUSTOMER ORDERS, TRACKING, CANCELLATION & RETURNS
// ==================================================

commerceRouter.get('/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userOrders = await db
      .select()
      .from(orders)
      .where(eq(orders.userId, req.authUser!.id))
      .orderBy(desc(orders.createdAt));

    const orderIds = userOrders.map((o) => o.id);
    const items = orderIds.length
      ? await db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds))
      : [];

    res.json({
      orders: userOrders.map((o) => ({
        ...o,
        subtotal: toNumber(o.subtotal),
        discountAmount: toNumber(o.discountAmount),
        deliveryCharge: toNumber(o.deliveryCharge),
        taxAmount: toNumber(o.taxAmount),
        totalAmount: toNumber(o.totalAmount),
        items: items
          .filter((i) => i.orderId === o.id)
          .map((i) => ({
            ...i,
            unitPrice: toNumber(i.unitPrice),
            lineTotal: toNumber(i.lineTotal),
          })),
      })),
    });
  } catch (err) {
    console.error('List orders error:', err);
    res.status(500).json({ error: 'Failed to load orders.' });
  }
});

commerceRouter.get('/orders/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orderId = Number(req.params.id);
    const orderRows = await db
      .select()
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);
    const order = orderRows[0];
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    // Strict ownership check (only order owner, Admin, or Support Agent)
    if (
      order.userId !== req.authUser!.id &&
      req.authUser!.role !== 'ADMIN' &&
      req.authUser!.role !== 'SUPPORT_AGENT'
    ) {
      res.status(403).json({ error: 'Access denied to this order.' });
      return;
    }

    const [subOrders, items, history, orderPayments, returns] = await Promise.all([
      db
        .select({
          sellerOrder: sellerOrders,
          sellerName: sellers.businessName,
        })
        .from(sellerOrders)
        .innerJoin(sellers, eq(sellerOrders.sellerId, sellers.id))
        .where(eq(sellerOrders.orderId, order.id)),
      db.select().from(orderItems).where(eq(orderItems.orderId, order.id)),
      db
        .select()
        .from(orderStatusHistory)
        .where(eq(orderStatusHistory.orderId, order.id))
        .orderBy(desc(orderStatusHistory.createdAt)),
      db
        .select()
        .from(payments)
        .where(eq(payments.orderId, order.id))
        .orderBy(desc(payments.createdAt)),
      db
        .select()
        .from(returnRequests)
        .where(eq(returnRequests.orderId, order.id))
        .orderBy(desc(returnRequests.createdAt)),
    ]);

    res.json({
      order: {
        ...order,
        subtotal: toNumber(order.subtotal),
        discountAmount: toNumber(order.discountAmount),
        deliveryCharge: toNumber(order.deliveryCharge),
        taxAmount: toNumber(order.taxAmount),
        totalAmount: toNumber(order.totalAmount),
      },
      sellerOrders: subOrders.map((s) => ({
        ...s.sellerOrder,
        subtotal: toNumber(s.sellerOrder.subtotal),
        commissionAmount: toNumber(s.sellerOrder.commissionAmount),
        netSellerAmount: toNumber(s.sellerOrder.netSellerAmount),
        sellerName: s.sellerName,
      })),
      items: items.map((i) => ({
        ...i,
        unitPrice: toNumber(i.unitPrice),
        originalPrice: toNumber(i.originalPrice),
        lineTotal: toNumber(i.lineTotal),
      })),
      timeline: history,
      payments: orderPayments.map((p) => ({ ...p, amount: toNumber(p.amount) })),
      returns: returns.map((r) => ({ ...r, refundAmount: toNumber(r.refundAmount) })),
    });
  } catch (err) {
    console.error('Order details error:', err);
    res.status(500).json({ error: 'Failed to load order details.' });
  }
});

commerceRouter.post('/orders/:id/cancel', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orderId = Number(req.params.id);
    const reason = String(req.body?.reason || 'Cancelled by customer').trim();

    const orderRows = await db
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.userId, req.authUser!.id)))
      .limit(1);
    const order = orderRows[0];
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const cancellable = ['Order Placed', 'Order Confirmed', 'Processing', 'Packed'];
    if (!cancellable.includes(order.status)) {
      res.status(400).json({
        error: `Orders in "${order.status}" status cannot be cancelled directly. Please submit a return request after delivery.`,
      });
      return;
    }

    const wasPaid = order.paymentStatus === 'PAID';

    await db.transaction(async (tx) => {
      await tx
        .update(orders)
        .set({
          status: wasPaid ? 'Refund Initiated' : 'Cancelled',
          paymentStatus: wasPaid ? 'REFUNDED' : 'CANCELLED',
          updatedAt: new Date(),
        })
        .where(eq(orders.id, order.id));

      const subs = await tx
        .select()
        .from(sellerOrders)
        .where(eq(sellerOrders.orderId, order.id));

      await tx
        .update(sellerOrders)
        .set({ status: 'Cancelled', updatedAt: new Date() })
        .where(eq(sellerOrders.orderId, order.id));

      await tx.insert(orderStatusHistory).values({
        orderId: order.id,
        status: 'Cancelled',
        note: `Customer cancelled order: ${reason}`,
        actorId: req.authUser!.id,
      });

      const items = await tx
        .select()
        .from(orderItems)
        .where(eq(orderItems.orderId, order.id));
      for (const item of items) {
        await tx
          .update(products)
          .set({ stock: sql`${products.stock} + ${item.quantity}` })
          .where(eq(products.id, item.productId));
      }

      if (wasPaid) {
        await tx.insert(returnRequests).values({
          orderId: order.id,
          userId: req.authUser!.id,
          type: 'CANCELLATION',
          reason,
          status: 'APPROVED',
          refundAmount: order.totalAmount,
          refundStatus: 'INITIATED',
          adminNotes: 'Auto-approved pre-shipment cancellation refund.',
        });

        // Compensating immutable ledger adjustment
        for (const so of subs) {
          await tx.insert(sellerLedgerEntries).values({
            sellerId: so.sellerId,
            sellerOrderId: so.id,
            entryType: 'REFUND_ADJUSTMENT',
            amount: toMoney(-toNumber(so.netSellerAmount)),
            description: `Pre-shipment cancellation adjustment for ${so.subOrderNumber}`,
            referenceId: order.orderNumber,
            createdBy: req.authUser!.id,
          });
        }
      }
    });

    await createNotification({
      userId: req.authUser!.id,
      title: `Order Cancelled — ${order.orderNumber}`,
      message: wasPaid
        ? `Order ${order.orderNumber} was cancelled and a refund of ₹${toNumber(order.totalAmount).toLocaleString('en-IN')} has been initiated.`
        : `Order ${order.orderNumber} was cancelled successfully.`,
      type: 'ORDER_CANCELLED',
      link: `/orders/${order.id}`,
      emailTo: req.authUser!.email,
    });

    res.json({ message: 'Order cancelled successfully.' });
  } catch (err) {
    console.error('Cancel order error:', err);
    res.status(500).json({ error: 'Failed to cancel order.' });
  }
});

commerceRouter.post('/orders/:id/return', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orderId = Number(req.params.id);
    const type = req.body?.type === 'REPLACEMENT' ? 'REPLACEMENT' : 'RETURN';
    const reason = String(req.body?.reason || '').trim();
    if (reason.length < 5) {
      res.status(400).json({ error: 'Please provide a brief reason for your request.' });
      return;
    }

    const orderRows = await db
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.userId, req.authUser!.id)))
      .limit(1);
    const order = orderRows[0];
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.status !== 'Delivered') {
      res.status(400).json({ error: 'Returns and replacements can be requested once an order is Delivered.' });
      return;
    }

    const [ret] = await db
      .insert(returnRequests)
      .values({
        orderId: order.id,
        userId: req.authUser!.id,
        type,
        reason,
        status: 'REQUESTED',
        refundAmount: type === 'RETURN' ? order.totalAmount : '0.00',
        refundStatus: 'NONE',
      })
      .returning();

    await db
      .update(orders)
      .set({ status: 'Return Requested', updatedAt: new Date() })
      .where(eq(orders.id, order.id));

    await db.insert(orderStatusHistory).values({
      orderId: order.id,
      status: 'Return Requested',
      note: `Customer submitted ${type.toLowerCase()} request: ${reason}`,
      actorId: req.authUser!.id,
    });

    await notifyAdmins({
      title: `New ${type} Request — ${order.orderNumber}`,
      message: `${req.authUser!.fullName} requested a ${type.toLowerCase()} for order ${order.orderNumber}.`,
      type: 'ADMIN_RETURN_REQUEST',
      link: '/admin',
    });

    res.status(201).json({ returnRequest: ret });
  } catch (err) {
    console.error('Return request error:', err);
    res.status(500).json({ error: 'Failed to submit return request.' });
  }
});

commerceRouter.get('/my-reviews', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        review: productReviews,
        productName: products.name,
        productSlug: products.slug,
        productImage: products.primaryImage,
      })
      .from(productReviews)
      .innerJoin(products, eq(productReviews.productId, products.id))
      .where(eq(productReviews.userId, req.authUser!.id))
      .orderBy(desc(productReviews.createdAt));

    res.json({
      reviews: rows.map((r) => ({
        ...r.review,
        productName: r.productName,
        productSlug: r.productSlug,
        productImage: r.productImage,
      })),
    });
  } catch (err) {
    console.error('My reviews error:', err);
    res.status(500).json({ error: 'Failed to load reviews.' });
  }
});

// ==================================================
// NOTIFICATIONS
// ==================================================

commerceRouter.get('/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const list = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, req.authUser!.id))
      .orderBy(desc(notifications.createdAt))
      .limit(50);

    const unreadCount = list.filter((n) => !n.isRead).length;
    res.json({ notifications: list, unreadCount });
  } catch (err) {
    console.error('Notifications error:', err);
    res.status(500).json({ error: 'Failed to load notifications.' });
  }
});

commerceRouter.post('/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, id), eq(notifications.userId, req.authUser!.id)));
    res.json({ message: 'Notification marked as read.' });
  } catch (err) {
    console.error('Read notification error:', err);
    res.status(500).json({ error: 'Failed to mark notification as read.' });
  }
});

commerceRouter.post('/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, req.authUser!.id));
    res.json({ message: 'All notifications marked as read.' });
  } catch (err) {
    console.error('Read all notifications error:', err);
    res.status(500).json({ error: 'Failed to mark notifications as read.' });
  }
});

// ==================================================
// CUSTOMER SUPPORT TICKETS
// ==================================================

const createTicketSchema = z.object({
  subject: z.string().trim().min(4).max(160),
  category: z.enum([
    'Order Issues',
    'Payment Issues',
    'Delivery Issues',
    'Return and Replacement',
    'Refund Issues',
    'Account Issues',
    'Product Issues',
    'Other Issues',
  ]),
  priority: z.enum(['Low', 'Medium', 'High']).default('Medium'),
  description: z.string().trim().min(10).max(2000),
  orderId: z.number().int().positive().optional().nullable(),
  attachmentName: z.string().trim().max(160).optional().nullable(),
});

commerceRouter.get('/support/tickets', requireAuth, async (req: AuthRequest, res) => {
  try {
    const isStaff =
      req.authUser!.role === 'ADMIN' || req.authUser!.role === 'SUPPORT_AGENT';

    const rows = isStaff
      ? await db
          .select({
            ticket: supportTickets,
            customerName: users.fullName,
            customerEmail: users.email,
          })
          .from(supportTickets)
          .innerJoin(users, eq(supportTickets.userId, users.id))
          .orderBy(desc(supportTickets.updatedAt))
      : await db
          .select({
            ticket: supportTickets,
            customerName: users.fullName,
            customerEmail: users.email,
          })
          .from(supportTickets)
          .innerJoin(users, eq(supportTickets.userId, users.id))
          .where(eq(supportTickets.userId, req.authUser!.id))
          .orderBy(desc(supportTickets.updatedAt));

    res.json({
      tickets: rows.map((r) => ({
        ...r.ticket,
        customerName: r.customerName,
        customerEmail: r.customerEmail,
      })),
    });
  } catch (err) {
    console.error('List tickets error:', err);
    res.status(500).json({ error: 'Failed to load support tickets.' });
  }
});

commerceRouter.post('/support/tickets', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = createTicketSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid ticket details' });
      return;
    }

    const ticketNumber = generateTicketNumber();
    const [ticket] = await db
      .insert(supportTickets)
      .values({
        ticketNumber,
        userId: req.authUser!.id,
        orderId: parsed.data.orderId ?? null,
        subject: parsed.data.subject,
        category: parsed.data.category,
        priority: parsed.data.priority,
        status: 'Open',
      })
      .returning();

    await db.insert(ticketMessages).values({
      ticketId: ticket.id,
      senderId: req.authUser!.id,
      senderRole: req.authUser!.role,
      message: parsed.data.description,
      attachmentName: parsed.data.attachmentName ?? null,
    });

    await createNotification({
      userId: req.authUser!.id,
      title: `Support Ticket Created — ${ticketNumber}`,
      message: `We received your ticket "${ticket.subject}". Our JAIORA support team will respond shortly.`,
      type: 'SUPPORT_CREATED',
      link: '/support',
      emailTo: req.authUser!.email,
    });

    await notifyAdmins({
      title: `New Support Ticket — ${ticketNumber}`,
      message: `${req.authUser!.fullName} opened a ${ticket.priority} priority ticket (${ticket.category}): ${ticket.subject}`,
      type: 'ADMIN_SUPPORT_TICKET',
      link: '/support',
    });

    res.status(201).json({ ticket });
  } catch (err) {
    console.error('Create ticket error:', err);
    res.status(500).json({ error: 'Failed to create support ticket.' });
  }
});

commerceRouter.get('/support/tickets/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const rows = await db
      .select({
        ticket: supportTickets,
        customerName: users.fullName,
        customerEmail: users.email,
      })
      .from(supportTickets)
      .innerJoin(users, eq(supportTickets.userId, users.id))
      .where(eq(supportTickets.id, id))
      .limit(1);

    const row = rows[0];
    if (!row) {
      res.status(404).json({ error: 'Support ticket not found.' });
      return;
    }

    const isStaff =
      req.authUser!.role === 'ADMIN' || req.authUser!.role === 'SUPPORT_AGENT';
    if (!isStaff && row.ticket.userId !== req.authUser!.id) {
      res.status(403).json({ error: 'Access denied to this support ticket.' });
      return;
    }

    const messages = await db
      .select({
        id: ticketMessages.id,
        senderId: ticketMessages.senderId,
        senderRole: ticketMessages.senderRole,
        senderName: users.fullName,
        message: ticketMessages.message,
        attachmentName: ticketMessages.attachmentName,
        createdAt: ticketMessages.createdAt,
      })
      .from(ticketMessages)
      .innerJoin(users, eq(ticketMessages.senderId, users.id))
      .where(eq(ticketMessages.ticketId, id))
      .orderBy(ticketMessages.createdAt);

    res.json({
      ticket: {
        ...row.ticket,
        customerName: row.customerName,
        customerEmail: row.customerEmail,
      },
      messages,
    });
  } catch (err) {
    console.error('Ticket detail error:', err);
    res.status(500).json({ error: 'Failed to load ticket conversation.' });
  }
});

commerceRouter.post('/support/tickets/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const message = String(req.body?.message || '').trim();
    const attachmentName = req.body?.attachmentName
      ? String(req.body.attachmentName).trim().slice(0, 160)
      : null;

    if (message.length < 2) {
      res.status(400).json({ error: 'Reply message cannot be empty.' });
      return;
    }

    const rows = await db
      .select()
      .from(supportTickets)
      .where(eq(supportTickets.id, id))
      .limit(1);
    const ticket = rows[0];
    if (!ticket) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }

    const isStaff =
      req.authUser!.role === 'ADMIN' || req.authUser!.role === 'SUPPORT_AGENT';
    if (!isStaff && ticket.userId !== req.authUser!.id) {
      res.status(403).json({ error: 'Access denied to this ticket.' });
      return;
    }

    const [inserted] = await db
      .insert(ticketMessages)
      .values({
        ticketId: id,
        senderId: req.authUser!.id,
        senderRole: req.authUser!.role,
        message,
        attachmentName,
      })
      .returning();

    const nextStatus = isStaff ? 'Waiting for Customer' : 'In Progress';
    await db
      .update(supportTickets)
      .set({
        status: ticket.status === 'Closed' ? 'Open' : nextStatus,
        updatedAt: new Date(),
      })
      .where(eq(supportTickets.id, id));

    if (isStaff) {
      const cust = await db
        .select({ email: users.email })
        .from(users)
        .where(eq(users.id, ticket.userId))
        .limit(1);
      await createNotification({
        userId: ticket.userId,
        title: `Support Ticket Reply — ${ticket.ticketNumber}`,
        message: `JAIORA Support replied to your ticket "${ticket.subject}".`,
        type: 'SUPPORT_REPLY',
        link: '/support',
        emailTo: cust[0]?.email,
      });
    }

    res.status(201).json({ message: inserted });
  } catch (err) {
    console.error('Reply ticket error:', err);
    res.status(500).json({ error: 'Failed to send reply.' });
  }
});

commerceRouter.patch(
  '/support/tickets/:id',
  requireAuth,
  requireRole('ADMIN', 'SUPPORT_AGENT'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const validStatuses = [
        'Open',
        'In Progress',
        'Waiting for Customer',
        'Resolved',
        'Closed',
      ];
      const updates: Partial<typeof supportTickets.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (req.body?.status && validStatuses.includes(req.body.status)) {
        updates.status = req.body.status;
      }
      if (req.body?.priority && ['Low', 'Medium', 'High'].includes(req.body.priority)) {
        updates.priority = req.body.priority;
      }
      if (req.body?.assignSelf) {
        updates.assignedTo = req.authUser!.id;
      }

      const [updated] = await db
        .update(supportTickets)
        .set(updates)
        .where(eq(supportTickets.id, id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
      }

      await createNotification({
        userId: updated.userId,
        title: `Support Ticket Updated — ${updated.ticketNumber}`,
        message: `Your support ticket "${updated.subject}" status is now ${updated.status}.`,
        type: 'SUPPORT_UPDATE',
        link: '/support',
      });

      res.json({ ticket: updated });
    } catch (err) {
      console.error('Update ticket error:', err);
      res.status(500).json({ error: 'Failed to update ticket.' });
    }
  }
);
