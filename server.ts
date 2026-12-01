import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { adminRouter } from './src/server/routes/adminRoutes.ts';
import { authRouter } from './src/server/routes/authRoutes.ts';
import { catalogRouter } from './src/server/routes/catalogRoutes.ts';
import { commerceRouter } from './src/server/routes/commerceRoutes.ts';
import { sellerRouter } from './src/server/routes/sellerRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Security response headers (iframe-compatible) & scoped CORS policy
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    const origin = req.headers.origin;
    const allowedOrigins = new Set<string>([
      'http://localhost:3000',
      'http://127.0.0.1:3000',
    ]);
    if (process.env.APP_URL) {
      allowedOrigins.add(process.env.APP_URL.replace(/\/$/, ''));
    }
    const isAiStudioPreview =
      Boolean(origin) &&
      origin!.startsWith('https://ais-') &&
      origin!.endsWith('.run.app');
    if (origin && (allowedOrigins.has(origin) || isAiStudioPreview)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'JAIORA Marketplace API',
      timestamp: new Date().toISOString(),
    });
  });

  // OpenAPI 3.0 specification summary
  app.get('/api/docs/openapi.json', (_req, res) => {
    res.json({
      openapi: '3.0.3',
      info: {
        title: 'JAIORA Multi-Vendor Marketplace REST API',
        version: '1.0.0',
        description:
          'Production REST API for JAIORA (Customer Storefront, Seller Hub, Support Desk, and Admin Governance).',
      },
      paths: {
        '/api/health': { get: { summary: 'Health check' } },
        '/api/auth/register': { post: { summary: 'Register customer and issue 6-digit email OTP' } },
        '/api/auth/verify-otp': { post: { summary: 'Verify 6-digit OTP and activate account' } },
        '/api/auth/login': { post: { summary: 'Authenticate with email & password (JWT)' } },
        '/api/auth/me': { get: { summary: 'Current user profile (JWT or Firebase Google OAuth)' } },
        '/api/auth/seller-register': { post: { summary: 'Submit seller onboarding application' } },
        '/api/catalog/home': { get: { summary: 'Storefront curated sections & 16 categories' } },
        '/api/catalog/products': { get: { summary: 'Filtered, sorted, paginated product catalog' } },
        '/api/catalog/products/{slug}': { get: { summary: 'Product details, variants, reviews & Q&A' } },
        '/api/cart': { get: { summary: 'Get persisted shopping cart' }, post: { summary: 'Add item to cart' } },
        '/api/wishlist': { get: { summary: 'Get persisted wishlist' } },
        '/api/addresses': { get: { summary: 'Manage delivery addresses' } },
        '/api/checkout/preview': { post: { summary: 'Server-side pricing, coupon & GST preview' } },
        '/api/orders': { get: { summary: 'Customer orders' }, post: { summary: 'Place multi-seller order' } },
        '/api/payments/simulate': { post: { summary: 'Phase 1 Simulated Online Payment completion' } },
        '/api/support/tickets': { get: { summary: 'Support tickets' }, post: { summary: 'Open support ticket' } },
        '/api/seller/dashboard': { get: { summary: 'Seller KPIs, low stock & ledger summary' } },
        '/api/seller/products': { get: { summary: 'Seller products' }, post: { summary: 'Create product' } },
        '/api/seller/orders': { get: { summary: 'Seller fulfillment sub-orders' } },
        '/api/seller/earnings': { get: { summary: 'Immutable seller financial ledger & payouts' } },
        '/api/admin/overview': { get: { summary: 'Platform KPIs & analytics' } },
        '/api/admin/sellers': { get: { summary: 'Seller governance & approvals' } },
        '/api/admin/payouts': { get: { summary: 'Recorded manual payout management' } },
        '/api/admin/audit-logs': { get: { summary: 'Financial and administrative audit log' } },
      },
    });
  });

  // Mount API routes
  app.use('/api/auth', authRouter);
  app.use('/api/catalog', catalogRouter);
  app.use('/api', commerceRouter);
  app.use('/api/seller', sellerRouter);
  app.use('/api/admin', adminRouter);

  // API 404 fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Frontend Vite middleware in development or static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`JAIORA full-stack marketplace running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start JAIORA server:', err);
  process.exit(1);
});
