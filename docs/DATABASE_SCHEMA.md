# JAIORA PostgreSQL Database Schema

All 28 relational tables are defined in `src/db/schema.ts` using Drizzle ORM (`drizzle-orm/pg-core`) and deployed to PostgreSQL (Cloud SQL). Monetary fields use `numeric(12, 2)` for exact INR ₹ precision.

## Tables Overview

### Identity & Security
1. **`users`** — Core accounts (`id`, `uid`, `full_name`, `email`, `phone`, `password_hash`, `role`, `auth_provider`, `is_email_verified`, `is_active`, timestamps).
2. **`otp_verifications`** — 6-digit email OTPs (`code_hash`, `purpose`, `expires_at`, `attempts`, `consumed_at`, optional `dev_preview_code` when SMTP is unconfigured).
3. **`refresh_tokens`** — Rotating SHA-256 hashed refresh tokens with `expires_at` and `revoked_at`.
4. **`addresses`** — Customer Indian delivery addresses with 6-digit `pincode`, `label`, and `is_default`.
5. **`audit_logs`** — Administrative and security action log (`actor_id`, `action`, `entity_type`, `entity_id`, `details`).

### Multi-Vendor Sellers & Catalog
6. **`sellers`** — Vendor profiles (`user_id`, `business_name`, `gstin`, `pan_number`, `bank_account_mask`, `commission_rate`, `approval_status`).
7. **`categories`** — Initial 16 JAIORA categories plus admin-managed additions (`slug`, `name`, `icon`, `display_order`, `is_active`).
8. **`products`** — Multi-vendor catalog (`seller_id`, `category_id`, `slug`, `brand`, `original_price`, `discounted_price`, `stock`, `low_stock_threshold`, `specs`, `rating_avg`, `rating_count`, merchandising flags).
9. **`product_images`** — Gallery images ordered by `sort_order`.
10. **`product_variants`** — Size, color, SKU, `price_override`, and variant-level `stock`.
11. **`product_reviews`** — Verified customer ratings (1–5) and written reviews.
12. **`product_questions`** — Customer questions and seller/admin answers.
13. **`recently_viewed`** — Customer browsing history for the Recently Viewed shelf.

### Shopping, Checkout, Orders & Payments
14. **`cart_items`** — Persisted shopping bag & `saved_for_later` items.
15. **`wishlists`** — Persisted customer wishlist items.
16. **`coupons`** — Promotional codes (`PERCENT` or `FLAT`, `min_order_amount`, `max_discount`, `usage_limit`, `used_count`, `expires_at`).
17. **`orders`** — Master customer orders with immutable `address_snapshot`, server-recalculated totals, GST component, `payment_method`, `payment_status`, and `status`.
18. **`seller_orders`** — Per-seller fulfillment sub-orders (`sub_order_number`, `subtotal`, `commission_rate`, `commission_amount`, `net_seller_amount`, `tracking_number`, `courier_name`, `status`).
19. **`order_items`** — Frozen line-item snapshots (`product_name`, `variant_label`, `unit_price`, `quantity`, `line_total`).
20. **`order_status_history`** — Chronological order & sub-order status audit trail.
21. **`payments`** — Payment transactions with unique `transaction_ref`, unique `idempotency_key` (prevents duplicate charges), `gateway_mode` (`SIMULATED` | `COD`), `status`, and JSON `metadata`.
22. **`return_requests`** — Post-delivery return/replacement workflows with admin notes and `refund_amount`.

### Immutable Seller Ledger & Manual Payouts
23. **`seller_ledger_entries`** — Append-only accounting ledger (`GROSS_SALE`, `COMMISSION_FEE`, `REFUND_REVERSAL`, `COMMISSION_REVERSAL`, `PAYOUT_DEBIT`, `ADJUSTMENT`). Balances are always computed directly from this ledger.
24. **`payout_requests`** — Seller payout requests (`amount`, `status`, `reference_note`, `admin_note`, `processed_at`). Records manual settlements clearly distinguished from live bank transfers.

### Communications, Support & CMS
25. **`notifications`** — User notifications across orders, payments, seller approvals, low stock, returns, and support.
26. **`support_tickets`** — Customer/seller help desk tickets (`ticket_number`, `subject`, `category`, `priority`, `status`, `assigned_to`).
27. **`ticket_messages`** — Threaded replies linked to `support_tickets`.
28. **`banners`**, **`platform_settings`**, **`content_pages`** *(schema tables for CMS banners, key-value configuration, and 9 editable legal/business pages)*.

*(Total tables provisioned in Cloud SQL: 28 relational tables.)*
