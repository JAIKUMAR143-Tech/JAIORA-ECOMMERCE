import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// ==================================================
// 1. AUTHENTICATION & USERS
// ==================================================

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    fullName: text('full_name').notNull(),
    email: text('email').notNull().unique(),
    phone: text('phone'),
    passwordHash: text('password_hash'),
    role: text('role').notNull().default('CUSTOMER'), // CUSTOMER | SELLER | ADMIN | SUPPORT_AGENT
    authProvider: text('auth_provider').notNull().default('email'), // email | google
    isEmailVerified: boolean('is_email_verified').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    avatarUrl: text('avatar_url'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('users_role_idx').on(table.role)]
);

export const otpVerifications = pgTable(
  'otp_verifications',
  {
    id: serial('id').primaryKey(),
    email: text('email').notNull(),
    purpose: text('purpose').notNull(), // REGISTER | RESET_PASSWORD
    codeHash: text('code_hash').notNull(),
    devPreviewCode: text('dev_preview_code'),
    attempts: integer('attempts').notNull().default(0),
    expiresAt: timestamp('expires_at').notNull(),
    consumedAt: timestamp('consumed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('otp_email_purpose_idx').on(table.email, table.purpose)]
);

export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at').notNull(),
    revokedAt: timestamp('revoked_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('refresh_tokens_user_idx').on(table.userId)]
);

// ==================================================
// 2. CUSTOMER ADDRESSES, CART, WISHLIST, RECENTLY VIEWED
// ==================================================

export const addresses = pgTable(
  'addresses',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    fullName: text('full_name').notNull(),
    phone: text('phone').notNull(),
    line1: text('line1').notNull(),
    line2: text('line2'),
    city: text('city').notNull(),
    state: text('state').notNull(),
    pincode: text('pincode').notNull(),
    label: text('label').notNull().default('Home'),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('addresses_user_idx').on(table.userId)]
);

// ==================================================
// 3. SELLERS & ONBOARDING
// ==================================================

export const sellers = pgTable(
  'sellers',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    businessName: text('business_name').notNull(),
    contactName: text('contact_name').notNull(),
    email: text('email').notNull(),
    phone: text('phone').notNull(),
    businessAddress: text('business_address').notNull(),
    gstin: text('gstin'),
    panNumber: text('pan_number'),
    bankAccountMask: text('bank_account_mask'),
    commissionRate: numeric('commission_rate', { precision: 5, scale: 2 })
      .notNull()
      .default('10.00'),
    approvalStatus: text('approval_status').notNull().default('PENDING'), // PENDING | APPROVED | REJECTED | SUSPENDED
    rejectionReason: text('rejection_reason'),
    approvedBy: integer('approved_by').references(() => users.id),
    approvedAt: timestamp('approved_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('sellers_status_idx').on(table.approvalStatus)]
);

// ==================================================
// 4. CATEGORIES & PRODUCTS
// ==================================================

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(),
  parentId: integer('parent_id'),
  description: text('description'),
  iconName: text('icon_name').notNull().default('Package'),
  displayOrder: integer('display_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    sellerId: integer('seller_id')
      .references(() => sellers.id, { onDelete: 'cascade' })
      .notNull(),
    categoryId: integer('category_id')
      .references(() => categories.id)
      .notNull(),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    brand: text('brand').notNull(),
    description: text('description').notNull(),
    specifications: jsonb('specifications').$type<Record<string, string>>().default({}),
    originalPrice: numeric('original_price', { precision: 12, scale: 2 }).notNull(),
    discountedPrice: numeric('discounted_price', { precision: 12, scale: 2 }).notNull(),
    stock: integer('stock').notNull().default(0),
    lowStockThreshold: integer('low_stock_threshold').notNull().default(5),
    sku: text('sku').notNull().unique(),
    primaryImage: text('primary_image').notNull(),
    images: jsonb('images').$type<string[]>().default([]),
    isFeatured: boolean('is_featured').notNull().default(false),
    isFlashDeal: boolean('is_flash_deal').notNull().default(false),
    isTrending: boolean('is_trending').notNull().default(false),
    isBestSeller: boolean('is_best_seller').notNull().default(false),
    isNewArrival: boolean('is_new_arrival').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    moderationStatus: text('moderation_status').notNull().default('APPROVED'), // APPROVED | PENDING | REJECTED
    ratingAvg: numeric('rating_avg', { precision: 3, scale: 2 }).notNull().default('0.00'),
    ratingCount: integer('rating_count').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('products_category_idx').on(table.categoryId),
    index('products_seller_idx').on(table.sellerId),
    index('products_brand_idx').on(table.brand),
  ]
);

export const productVariants = pgTable(
  'product_variants',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    color: text('color'),
    size: text('size'),
    sku: text('sku').notNull(),
    priceOverride: numeric('price_override', { precision: 12, scale: 2 }),
    stock: integer('stock').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('variants_product_idx').on(table.productId)]
);

export const productReviews = pgTable(
  'product_reviews',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    rating: integer('rating').notNull(),
    title: text('title').notNull(),
    comment: text('comment').notNull(),
    isVerifiedPurchase: boolean('is_verified_purchase').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('reviews_product_idx').on(table.productId)]
);

export const productQuestions = pgTable(
  'product_questions',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    question: text('question').notNull(),
    answer: text('answer'),
    answeredBy: integer('answered_by').references(() => users.id),
    answeredAt: timestamp('answered_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('questions_product_idx').on(table.productId)]
);

export const cartItems = pgTable(
  'cart_items',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    variantId: integer('variant_id').references(() => productVariants.id, {
      onDelete: 'set null',
    }),
    quantity: integer('quantity').notNull().default(1),
    savedForLater: boolean('saved_for_later').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('cart_user_idx').on(table.userId)]
);

export const wishlists = pgTable(
  'wishlists',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('wishlists_user_product_uidx').on(table.userId, table.productId)]
);

export const recentlyViewed = pgTable(
  'recently_viewed',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    viewedAt: timestamp('viewed_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('recently_viewed_user_product_uidx').on(table.userId, table.productId)]
);

// ==================================================
// 5. ORDERS, MULTI-SELLER SUB-ORDERS & PAYMENTS
// ==================================================

export const orders = pgTable(
  'orders',
  {
    id: serial('id').primaryKey(),
    orderNumber: text('order_number').notNull().unique(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    addressSnapshot: jsonb('address_snapshot')
      .$type<{
        fullName: string;
        phone: string;
        line1: string;
        line2?: string | null;
        city: string;
        state: string;
        pincode: string;
        label?: string;
      }>()
      .notNull(),
    subtotal: numeric('subtotal', { precision: 12, scale: 2 }).notNull(),
    discountAmount: numeric('discount_amount', { precision: 12, scale: 2 })
      .notNull()
      .default('0.00'),
    couponCode: text('coupon_code'),
    deliveryCharge: numeric('delivery_charge', { precision: 12, scale: 2 })
      .notNull()
      .default('0.00'),
    taxAmount: numeric('tax_amount', { precision: 12, scale: 2 })
      .notNull()
      .default('0.00'),
    totalAmount: numeric('total_amount', { precision: 12, scale: 2 }).notNull(),
    paymentMethod: text('payment_method').notNull(), // SIMULATED_ONLINE | COD
    paymentStatus: text('payment_status').notNull().default('PENDING'), // PENDING | PAID | FAILED | CANCELLED | COD_PENDING | COD_COLLECTED | REFUNDED
    status: text('status').notNull().default('Order Placed'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('orders_user_idx').on(table.userId)]
);

export const sellerOrders = pgTable(
  'seller_orders',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    sellerId: integer('seller_id')
      .references(() => sellers.id)
      .notNull(),
    subOrderNumber: text('sub_order_number').notNull().unique(),
    subtotal: numeric('subtotal', { precision: 12, scale: 2 }).notNull(),
    commissionRate: numeric('commission_rate', { precision: 5, scale: 2 }).notNull(),
    commissionAmount: numeric('commission_amount', { precision: 12, scale: 2 }).notNull(),
    netSellerAmount: numeric('net_seller_amount', { precision: 12, scale: 2 }).notNull(),
    status: text('status').notNull().default('Order Placed'),
    trackingNumber: text('tracking_number'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('seller_orders_order_idx').on(table.orderId),
    index('seller_orders_seller_idx').on(table.sellerId),
  ]
);

export const orderItems = pgTable(
  'order_items',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    sellerOrderId: integer('seller_order_id')
      .references(() => sellerOrders.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id)
      .notNull(),
    sellerId: integer('seller_id')
      .references(() => sellers.id)
      .notNull(),
    productName: text('product_name').notNull(),
    productImage: text('product_image').notNull(),
    variantLabel: text('variant_label'),
    unitPrice: numeric('unit_price', { precision: 12, scale: 2 }).notNull(),
    originalPrice: numeric('original_price', { precision: 12, scale: 2 }).notNull(),
    quantity: integer('quantity').notNull(),
    lineTotal: numeric('line_total', { precision: 12, scale: 2 }).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('order_items_order_idx').on(table.orderId)]
);

export const orderStatusHistory = pgTable(
  'order_status_history',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    sellerOrderId: integer('seller_order_id').references(() => sellerOrders.id, {
      onDelete: 'cascade',
    }),
    status: text('status').notNull(),
    note: text('note'),
    actorId: integer('actor_id').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('order_history_order_idx').on(table.orderId)]
);

export const payments = pgTable(
  'payments',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    method: text('method').notNull(), // SIMULATED_ONLINE | COD | STRIPE_TEST
    status: text('status').notNull(), // PENDING | SUCCESS | FAILED | CANCELLED | COD_PENDING | COD_COLLECTED
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    transactionRef: text('transaction_ref').notNull().unique(),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    gatewayMode: text('gateway_mode').notNull().default('SIMULATED'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('payments_order_idx').on(table.orderId)]
);

// ==================================================
// 6. PROMOTIONS, RETURNS, REFUNDS
// ==================================================

export const coupons = pgTable('coupons', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  title: text('title').notNull(),
  discountType: text('discount_type').notNull(), // PERCENT | FLAT
  discountValue: numeric('discount_value', { precision: 12, scale: 2 }).notNull(),
  minOrderAmount: numeric('min_order_amount', { precision: 12, scale: 2 })
    .notNull()
    .default('0.00'),
  maxDiscount: numeric('max_discount', { precision: 12, scale: 2 }),
  usageLimit: integer('usage_limit').notNull().default(500),
  usedCount: integer('used_count').notNull().default(0),
  expiresAt: timestamp('expires_at'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const banners = pgTable('banners', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  subtitle: text('subtitle').notNull(),
  ctaLabel: text('cta_label').notNull(),
  ctaLink: text('cta_link').notNull(),
  imageUrl: text('image_url').notNull(),
  placement: text('placement').notNull().default('HERO'),
  isActive: boolean('is_active').notNull().default(true),
  displayOrder: integer('display_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const returnRequests = pgTable(
  'return_requests',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    sellerOrderId: integer('seller_order_id').references(() => sellerOrders.id),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    type: text('type').notNull(), // RETURN | REPLACEMENT | CANCELLATION
    reason: text('reason').notNull(),
    status: text('status').notNull().default('REQUESTED'), // REQUESTED | APPROVED | REJECTED | COMPLETED
    refundAmount: numeric('refund_amount', { precision: 12, scale: 2 })
      .notNull()
      .default('0.00'),
    refundStatus: text('refund_status').notNull().default('NONE'), // NONE | INITIATED | COMPLETED
    adminNotes: text('admin_notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('returns_order_idx').on(table.orderId)]
);

// ==================================================
// 7. IMMUTABLE FINANCIAL LEDGER & RECORDED PAYOUTS
// ==================================================

export const sellerLedgerEntries = pgTable(
  'seller_ledger_entries',
  {
    id: serial('id').primaryKey(),
    sellerId: integer('seller_id')
      .references(() => sellers.id, { onDelete: 'cascade' })
      .notNull(),
    sellerOrderId: integer('seller_order_id').references(() => sellerOrders.id),
    entryType: text('entry_type').notNull(), // GROSS_SALE | COMMISSION_FEE | REFUND_ADJUSTMENT | OTHER_ADJUSTMENT | PAYOUT_RECORDED
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    description: text('description').notNull(),
    referenceId: text('reference_id'),
    createdBy: integer('created_by').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('ledger_seller_idx').on(table.sellerId)]
);

export const payoutRequests = pgTable(
  'payout_requests',
  {
    id: serial('id').primaryKey(),
    sellerId: integer('seller_id')
      .references(() => sellers.id, { onDelete: 'cascade' })
      .notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    status: text('status').notNull().default('Payout Requested'), // Payout Requested | Payout Approved | Payout Recorded | Payout Rejected
    payoutReference: text('payout_reference'),
    payoutDate: text('payout_date'),
    rejectionReason: text('rejection_reason'),
    adminNotes: text('admin_notes'),
    processedBy: integer('processed_by').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('payouts_seller_idx').on(table.sellerId)]
);

// ==================================================
// 8. SUPPORT TICKETS, NOTIFICATIONS, AUDIT LOGS & SETTINGS
// ==================================================

export const supportTickets = pgTable(
  'support_tickets',
  {
    id: serial('id').primaryKey(),
    ticketNumber: text('ticket_number').notNull().unique(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    orderId: integer('order_id').references(() => orders.id),
    subject: text('subject').notNull(),
    category: text('category').notNull(),
    priority: text('priority').notNull().default('Medium'), // Low | Medium | High
    status: text('status').notNull().default('Open'), // Open | In Progress | Waiting for Customer | Resolved | Closed
    assignedTo: integer('assigned_to').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('tickets_user_idx').on(table.userId)]
);

export const ticketMessages = pgTable(
  'ticket_messages',
  {
    id: serial('id').primaryKey(),
    ticketId: integer('ticket_id')
      .references(() => supportTickets.id, { onDelete: 'cascade' })
      .notNull(),
    senderId: integer('sender_id')
      .references(() => users.id)
      .notNull(),
    senderRole: text('sender_role').notNull(),
    message: text('message').notNull(),
    attachmentName: text('attachment_name'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('ticket_messages_ticket_idx').on(table.ticketId)]
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    type: text('type').notNull().default('SYSTEM'),
    link: text('link'),
    isRead: boolean('is_read').notNull().default(false),
    emailDispatched: boolean('email_dispatched').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('notifications_user_idx').on(table.userId)]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorId: integer('actor_id').references(() => users.id),
    actorEmail: text('actor_email').notNull(),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    details: jsonb('details').$type<Record<string, unknown>>().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('audit_logs_entity_idx').on(table.entityType)]
);

export const platformSettings = pgTable('platform_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: text('value').notNull(),
  updatedBy: integer('updated_by').references(() => users.id),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ==================================================
// RELATIONS
// ==================================================

export const usersRelations = relations(users, ({ one, many }) => ({
  sellerProfile: one(sellers, {
    fields: [users.id],
    references: [sellers.userId],
  }),
  addresses: many(addresses),
  orders: many(orders),
  tickets: many(supportTickets),
  notifications: many(notifications),
}));

export const sellersRelations = relations(sellers, ({ one, many }) => ({
  user: one(users, {
    fields: [sellers.userId],
    references: [users.id],
  }),
  products: many(products),
  sellerOrders: many(sellerOrders),
  ledgerEntries: many(sellerLedgerEntries),
  payoutRequests: many(payoutRequests),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  seller: one(sellers, {
    fields: [products.sellerId],
    references: [sellers.id],
  }),
  category: one(categories, {
    fields: [products.categoryId],
    references: [categories.id],
  }),
  variants: many(productVariants),
  reviews: many(productReviews),
  questions: many(productQuestions),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  customer: one(users, {
    fields: [orders.userId],
    references: [users.id],
  }),
  sellerOrders: many(sellerOrders),
  items: many(orderItems),
  payments: many(payments),
  statusHistory: many(orderStatusHistory),
}));
