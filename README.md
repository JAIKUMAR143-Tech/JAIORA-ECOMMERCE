# JAIORA — Multi-Vendor E-Commerce Marketplace

**Discover More. Shop Better.**

JAIORA is a full-stack multi-vendor e-commerce marketplace engineered for India (`INR ₹`), supporting four distinct user roles (**Customer**, **Seller**, **Admin**, and **Support Agent**) backed by **PostgreSQL (Cloud SQL)**, **Drizzle ORM**, **Express + TypeScript**, **React 19**, **Tailwind CSS v4**, and dual **Email/Password + 6-Digit OTP + JWT** and **Google Sign-In (Firebase Auth)** authentication.

---

## Core Architecture

- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS v4, Lucide Icons, Recharts (Seller & Admin analytics).
- **Backend**: Node.js + Express (`server.ts`) serving both REST APIs (`/api/*`) and the built/Vite React SPA on port `3000`.
- **Database**: PostgreSQL with 28 normalized relational tables defined in `src/db/schema.ts` and managed via Drizzle ORM (`src/db/index.ts`, `src/db/drizzle.config.ts`).
- **Authentication & RBAC**:
  - Email/Password registration with salted `scrypt` hashing (`src/server/security.ts`) and 6-digit SHA-256 hashed OTP verification (10-minute expiry, 5-attempt cap, rate-limited resend).
  - JWT Access Tokens (2-hour expiry) + rotating database-backed Refresh Tokens (stored strictly in client memory, never in `localStorage`/`sessionStorage`).
  - Google Sign-In via Firebase Authentication with server-side ID token verification (`firebase-admin`).
  - Four server-enforced roles: `CUSTOMER`, `SELLER`, `ADMIN`, `SUPPORT_AGENT`.
- **OpenAPI Spec**: Live JSON specification available at `GET /api/docs/openapi.json`.

---

## Important Phase 1 Disclosures

1. **Simulated Online Payment Gateway (Phase 1)**:
   - Checkout supports **JAIORA Simulated Online Payment** (UPI / Card / NetBanking simulation with Success, Failure, and Cancel test scenarios plus idempotency duplicate-charge prevention) and **Cash on Delivery (COD)**.
   - Simulated online payments are clearly labeled as Phase 1 simulated transactions and do **not** process real bank cards or real funds.
   - A modular **Phase 2 Stripe Test Mode** adapter (`src/server/stripeService.ts`) is included and inactive by default until `STRIPE_SECRET_KEY` and `STRIPE_PUBLISHABLE_KEY` are configured.
2. **Recorded Manual Seller Payouts**:
   - Seller earnings are tracked in an immutable financial ledger (`seller_ledger_entries`) recording gross sales, platform commissions, refunds, adjustments, and payout debits.
   - Payout approvals in the Admin Dashboard record manual settlement entries (UTR/reference notes) and do **not** execute automated live bank transfers.
3. **Email & OTP Delivery**:
   - When `SMTP_HOST`, `SMTP_USER`, and `SMTP_PASS` are configured in environment secrets, transactional emails and OTPs are dispatched via SMTP.
   - When SMTP is unconfigured in local/staging development, JAIORA logs every email in the in-memory Dev Email Log (visible in Admin Dashboard -> Overview) and returns a clearly marked development OTP preview so verification flows remain testable end-to-end.

---

## Environment Configuration

Copy `.env.example` and configure optional integrations as environment secrets (Cloud SQL variables `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` are automatically provisioned by AI Studio):

- `JWT_SECRET` — High-entropy secret (16+ chars) for signing JAIORA JWT access tokens.
- `ADMIN_BOOTSTRAP_PASSCODE` — Optional passcode to claim Admin role via Profile -> Administrator Setup. If unset, the first user to claim Admin sets the initial passcode hash in `platform_settings` (the primary workspace owner email is also recognized automatically).
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` — Optional SMTP credentials for real OTP and order notification emails.
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` — Optional Cloudinary credentials for product image hosting.
- `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET` — Optional Phase 2 Stripe Test Mode keys.

---

## Local Development & Testing

```bash
# Install dependencies
npm install

# Run full-stack development server (Express + Vite on port 3000)
npm run dev

# Type-check & production build
npm run lint
npm run build

# Run production server
npm start

# Run automated security, pricing, and live API integration tests
npx tsx tests/jaiora.test.ts
```

---

## PostgreSQL Backup & Recovery Guide

Because JAIORA stores all marketplace catalog, orders, immutable financial ledger entries, and user records in PostgreSQL:

### Logical Backup (`pg_dump`)
```bash
PGPASSWORD="$SQL_ADMIN_PASSWORD" pg_dump \
  -h "$SQL_HOST" \
  -U "$SQL_ADMIN_USER" \
  -d "$SQL_DB_NAME" \
  --format=custom \
  --no-owner \
  --file="jaiora_backup_$(date +%Y%m%d_%H%M%S).dump"
```

### Restore (`pg_restore`)
```bash
PGPASSWORD="$SQL_ADMIN_PASSWORD" pg_restore \
  -h "$SQL_HOST" \
  -U "$SQL_ADMIN_USER" \
  -d "$SQL_DB_NAME" \
  --clean --if-exists --no-owner \
  jaiora_backup_YYYYMMDD_HHMMSS.dump
```

### Cloud SQL Automated Backups
- Enable automated daily backups and Point-in-Time Recovery (PITR) on the Cloud SQL PostgreSQL instance.
- Verify schema synchronization before deployments via Drizzle Kit (`src/db/drizzle.config.ts`).

---

## Additional Documentation

- [REST API Documentation](./docs/API_DOCUMENTATION.md)
- [Database Schema Reference](./docs/DATABASE_SCHEMA.md)
