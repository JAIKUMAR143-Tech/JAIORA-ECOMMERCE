# JAIORA REST API Documentation

Base URL: `/api`
Live OpenAPI JSON: `GET /api/docs/openapi.json`
Health Check: `GET /api/health`

All authenticated endpoints require `Authorization: Bearer <accessToken | firebaseIdToken>`.

---

## 1. Authentication & Account (`/api/auth`)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/auth/register` | Public | Register customer account (salted scrypt hash) and issue 6-digit email OTP |
| `POST` | `/auth/verify-otp` | Public | Verify 6-digit OTP, activate account, return JWT access & refresh tokens |
| `POST` | `/auth/resend-otp` | Public | Rate-limited OTP resend (`REGISTER` or `RESET_PASSWORD`) |
| `POST` | `/auth/login` | Public | Authenticate email/password and issue access & refresh tokens |
| `POST` | `/auth/refresh` | Public | Rotate refresh token and issue new access token |
| `POST` | `/auth/logout` | Public | Revoke refresh token in database |
| `POST` | `/auth/forgot-password` | Public | Send 6-digit password reset OTP |
| `POST` | `/auth/reset-password` | Public | Verify reset OTP, update password hash, revoke existing sessions |
| `POST` | `/auth/change-password` | Auth | Change password for signed-in user |
| `GET` | `/auth/me` | Auth | Current user profile, linked seller profile, unread notification count |
| `PUT` | `/auth/profile` | Auth | Update full name and phone number |
| `GET` | `/auth/bootstrap-status` | Public | Check whether an Admin exists and passcode is configured |
| `POST` | `/auth/claim-admin` | Auth | First-run Admin claim or passcode-verified Admin activation |
| `POST` | `/auth/seller-register` | Auth | Submit multi-vendor seller onboarding application (`PENDING` approval) |

---

## 2. Catalog & Discovery (`/api/catalog`)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/catalog/home` | Public | Curated shelves (hero banners, 16 categories, featured, flash deals, trending, best sellers, new arrivals, popular brands) |
| `GET` | `/catalog/categories` | Public | Active product categories with display order |
| `GET` | `/catalog/search-suggestions?q=` | Public | Autocomplete suggestions for products and brands |
| `GET` | `/catalog/products` | Public | Filtered, sorted, paginated product listing (`q`, `category`, `brand`, `minPrice`, `maxPrice`, `minRating`, `minDiscount`, `inStock`, `sellerId`, `sort`, `page`, `limit`) |
| `GET` | `/catalog/products/:slug` | Public | Full product detail: gallery images, variants, specs, seller info, reviews, Q&A, related products |
| `POST` | `/catalog/products/:id/reviews` | Auth | Submit rating & review and recalculate product aggregate rating |
| `POST` | `/catalog/products/:id/questions` | Auth | Ask a product question |
| `POST` | `/catalog/questions/:id/answer` | Seller/Admin | Post official seller or admin answer to a question |
| `GET` | `/catalog/recently-viewed` | Auth | Customer's recently viewed products |
| `GET` | `/catalog/pages/:slug` | Public | Editable business/legal pages (`about`, `privacy-policy`, `terms`, `refund-policy`, `shipping-policy`, `seller-policy`, `help-center`, `contact`, `faq`) |

---

## 3. Cart, Wishlist, Checkout, Orders & Support (`/api`)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/cart` | Auth | Active cart items, saved-for-later items, server-calculated summary |
| `POST` | `/cart` | Auth | Add product/variant with live stock validation |
| `PATCH` | `/cart/:id` | Auth | Update quantity or toggle `savedForLater` |
| `DELETE` | `/cart/:id` | Auth | Remove item from cart |
| `GET` | `/wishlist` | Auth | Persisted wishlist with live stock and discount info |
| `POST` | `/wishlist/toggle` | Auth | Add or remove product in wishlist |
| `POST` | `/wishlist/:productId/move-to-cart` | Auth | Move wishlist item directly to cart |
| `GET/POST/PUT/DELETE` | `/addresses`, `/addresses/:id` | Auth | Indian delivery address book (6-digit PIN validation) |
| `POST` | `/addresses/:id/default` | Auth | Mark an address as default |
| `GET` | `/coupons/active` | Public | List active promotional coupons |
| `POST` | `/coupons/validate` | Auth | Validate coupon against current cart subtotal |
| `POST` | `/checkout/preview` | Auth | Server-side subtotal, coupon discount, GST breakdown, delivery charge, and multi-seller package split |
| `POST` | `/orders` | Auth | Transactional order placement (`SIMULATED_ONLINE` or `COD`), multi-seller sub-order creation, atomic stock deduction, idempotency protection |
| `POST` | `/payments/simulate` | Auth | Process Phase 1 Simulated Online Payment (`SUCCESS` / `FAILED` / `CANCELLED`), duplicate-charge prevention (`409`), ledger entries on success, stock restoration on fail/cancel |
| `GET` | `/payments/stripe-status` | Public | Phase 2 Stripe Test Mode readiness status |
| `GET` | `/orders` | Auth | Customer order history |
| `GET` | `/orders/:id` | Owner/Admin/Support | Full order detail, seller sub-orders, timeline, payment log, GST invoice data, return requests |
| `POST` | `/orders/:id/cancel` | Owner | Cancel pre-shipment order, restore stock, record refund/reversal ledger entry |
| `POST` | `/orders/:id/returns` | Owner | Request post-delivery return or replacement |
| `GET` | `/notifications` | Auth | User notifications feed |
| `POST` | `/notifications/mark-read` | Auth | Mark one or all notifications read |
| `GET/POST` | `/support/tickets` | Auth | List user tickets (or all for Support/Admin) and create new support ticket |
| `GET` | `/support/tickets/:id` | Owner/Support/Admin | Ticket detail and conversation thread |
| `POST` | `/support/tickets/:id/messages` | Owner/Support/Admin | Reply to support ticket |
| `PATCH` | `/support/tickets/:id` | Support/Admin | Update ticket status (`Open`, `In Progress`, `Waiting for Customer`, `Resolved`, `Closed`) |

---

## 4. Seller Hub (`/api/seller` — requires `SELLER` or `ADMIN` with Seller profile)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/seller/dashboard` | Seller KPIs, 14-day sales chart, low-stock alerts, immutable ledger balance summary |
| `GET/POST/PUT/DELETE` | `/seller/products`, `/seller/products/:id` | Manage seller's own products, pricing, variants, images, and inventory |
| `GET` | `/seller/orders` | Seller's fulfillment sub-orders only |
| `PATCH` | `/seller/orders/:subOrderId/status` | Update fulfillment status (`Order Confirmed` -> `Packed` -> `Shipped` -> `Out for Delivery` -> `Delivered`), tracking number & courier; settles COD ledger upon delivery |
| `GET` | `/seller/finance` | Immutable ledger entries, gross sales, commissions, adjustments, available payout balance, and payout history |
| `POST` | `/seller/payouts/request` | Request manual payout up to available ledger balance |

---

## 5. Admin Dashboard (`/api/admin` — requires `ADMIN`)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/admin/overview` | Platform GMV, commissions, order status breakdown, pending approvals/returns/tickets, dev email log |
| `GET/PATCH` | `/admin/sellers`, `/admin/sellers/:id` | Approve/reject/suspend sellers and customize seller commission rates |
| `GET/PATCH` | `/admin/users`, `/admin/users/:id` | Manage users, roles (`CUSTOMER`, `SELLER`, `ADMIN`, `SUPPORT_AGENT`), and active status |
| `GET/POST/PUT/DELETE` | `/admin/categories`, `/admin/categories/:id` | Full category CRUD (initial 16 categories + custom additions) |
| `GET/PATCH` | `/admin/products`, `/admin/products/:id` | Moderate product visibility, featured/flash/trending flags |
| `GET` | `/admin/orders` | Marketplace-wide orders and payments log |
| `GET/PATCH` | `/admin/returns`, `/admin/returns/:id` | Approve/reject returns, issue simulated/recorded refunds with compensating seller ledger entries |
| `GET/PATCH` | `/admin/payouts`, `/admin/payouts/:id` | Approve/mark-paid/reject seller payout requests (clearly recorded as manual payouts with UTR reference) |
| `GET/POST/PATCH/DELETE` | `/admin/coupons`, `/admin/coupons/:id` | Create and toggle promotional coupons |
| `GET/POST/PATCH/DELETE` | `/admin/banners`, `/admin/banners/:id` | Manage homepage promotional banners |
| `GET` | `/admin/audit-logs` | Immutable administrative and security audit trail |
| `GET/PUT` | `/admin/settings` | Configure delivery fees, GST %, default commission, and storefront branding |
| `GET/PUT` | `/admin/pages/:slug` | Edit all 9 business & legal policy pages |
