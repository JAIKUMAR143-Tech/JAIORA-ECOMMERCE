/**
 * JAIORA Automated Test Suite
 * Runs deterministic unit tests (security, OTP, JWT, rate-limit, URL sanitizer, Stripe Phase 2 guard)
 * and live end-to-end HTTP API + PostgreSQL + RBAC + Simulated Payment tests when server is listening on port 3000.
 *
 * Run with: npx tsx tests/jaiora.test.ts
 */

import assert from 'node:assert/strict';
import { eq } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import {
  addresses,
  cartItems,
  notifications,
  orderItems,
  orderStatusHistory,
  orders,
  otpVerifications,
  payments,
  refreshTokens,
  sellerLedgerEntries,
  sellerOrders,
  supportTickets,
  ticketMessages,
  users,
} from '../src/db/schema.ts';
import {
  checkRateLimit,
  generateOtpCode,
  hashPassword,
  hashToken,
  sanitizeUrl,
  signAccessToken,
  toMoney,
  verifyAccessToken,
  verifyPassword,
} from '../src/server/security.ts';
import { getStripeIntegrationStatus } from '../src/server/stripeService.ts';

let passed = 0;
let failed = 0;

async function runTest(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed += 1;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  [FAIL] ${name}`);
    console.error('        ', err instanceof Error ? err.message : err);
  }
}

async function runUnitTests() {
  console.log('\n1. Security, Crypto, Pricing & Phase 2 Guard Unit Tests');

  await runTest('Salted scrypt password hashing verifies valid password and rejects wrong password', () => {
    const hash1 = hashPassword('Jaiora#Strong99');
    const hash2 = hashPassword('Jaiora#Strong99');
    assert.notEqual(hash1, hash2, 'Salted hashes must be unique');
    assert.equal(verifyPassword('Jaiora#Strong99', hash1), true);
    assert.equal(verifyPassword('WrongPassword1', hash1), false);
    assert.equal(verifyPassword('Jaiora#Strong99', 'malformed-hash'), false);
  });

  await runTest('6-digit OTP generator & SHA-256 token hashing behave deterministically', () => {
    const otp = generateOtpCode();
    assert.match(otp, /^\d{6}$/);
    assert.equal(hashToken(otp), hashToken(otp));
    assert.notEqual(hashToken(otp), hashToken('000000'));
  });

  await runTest('JWT access token signs, verifies, and rejects tampered tokens', () => {
    const token = signAccessToken({
      userId: 42,
      uid: 'local_test',
      email: 'shopper@jaiora.in',
      role: 'CUSTOMER',
    });
    const decoded = verifyAccessToken(token);
    assert.ok(decoded);
    assert.equal(decoded.userId, 42);
    assert.equal(decoded.role, 'CUSTOMER');
    assert.equal(verifyAccessToken(`${token}tampered`), null);
  });

  await runTest('Rate limiter blocks calls exceeding threshold inside window', () => {
    const key = `test-limit-${Date.now()}`;
    assert.equal(checkRateLimit(key, 2, 10_000), true);
    assert.equal(checkRateLimit(key, 2, 10_000), true);
    assert.equal(checkRateLimit(key, 2, 10_000), false);
  });

  await runTest('URL sanitizer allows safe assets/HTTPS and blocks javascript:/data: payloads', () => {
    assert.equal(sanitizeUrl('/src/assets/images/test.jpg'), '/src/assets/images/test.jpg');
    assert.equal(sanitizeUrl('https://jaiora.in/banner.jpg'), 'https://jaiora.in/banner.jpg');
    assert.equal(sanitizeUrl('javascript:alert(1)'), null);
    assert.equal(sanitizeUrl('data:text/html,<script>alert(1)</script>'), null);
  });

  await runTest('Monetary formatting rounds cleanly to 2 decimal places', () => {
    assert.equal(toMoney(1499.995), '1500.00');
    assert.equal(toMoney('249.5'), '249.50');
    assert.equal(toMoney(null), '0.00');
  });

  await runTest('Stripe Phase 2 module remains cleanly separated and reports status accurately', () => {
    const status = getStripeIntegrationStatus();
    assert.ok(status.mode === 'DISABLED_PHASE_1' || status.mode === 'TEST_MODE_READY');
    assert.equal(typeof status.enabled, 'boolean');
  });
}

async function runLiveApiTests() {
  const baseUrl = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
  let serverReachable = false;
  try {
    const res = await fetch(`${baseUrl}/api/health`);
    serverReachable = res.ok;
  } catch {
    serverReachable = false;
  }

  if (!serverReachable) {
    console.log('\n2. Live API Tests skipped (dev server not reachable at ' + baseUrl + ')');
    return;
  }

  console.log('\n2. Live End-to-End API, PostgreSQL, RBAC & Simulated Payment Tests');

  const testEmail = `e2e_${Date.now()}@jaiora-test.in`;
  const testPassword = 'TestPassword#2026';
  let accessToken = '';
  let testUserId = 0;
  let sampleProductId = 0;
  let sampleAddressId = 0;
  let simOrderId = 0;

  try {
    await runTest('GET /api/health and /api/docs/openapi.json return valid responses', async () => {
      const h = await fetch(`${baseUrl}/api/health`);
      assert.equal(h.status, 200);
      const doc = await fetch(`${baseUrl}/api/docs/openapi.json`);
      assert.equal(doc.status, 200);
      const spec = await doc.json();
      assert.equal(spec.info.title, 'JAIORA Multi-Vendor Marketplace REST API');
    });

    await runTest('GET /api/catalog/home seeds and returns all 16 initial categories + products', async () => {
      const res = await fetch(`${baseUrl}/api/catalog/home`);
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.ok(Array.isArray(data.categories) && data.categories.length >= 16, 'Expected at least 16 categories');
      assert.ok(Array.isArray(data.featured) && data.featured.length > 0, 'Expected featured products');
      sampleProductId = data.featured[0].id;
    });

    await runTest('Registration -> 6-digit OTP verification -> Login -> /api/auth/me works end-to-end', async () => {
      const regRes = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: 'E2E Test Shopper',
          email: testEmail,
          password: testPassword,
          phone: '9876543210',
        }),
      });
      assert.equal(regRes.status, 201);
      const regData = await regRes.json();
      assert.match(String(regData.devOtpPreview), /^\d{6}$/);

      const verifyRes = await fetch(`${baseUrl}/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: testEmail, otp: regData.devOtpPreview }),
      });
      assert.equal(verifyRes.status, 200);
      const verifyData = await verifyRes.json();
      assert.ok(verifyData.accessToken);
      accessToken = verifyData.accessToken;
      testUserId = verifyData.user.id;

      const meRes = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      assert.equal(meRes.status, 200);
      const meData = await meRes.json();
      assert.equal(meData.user.email, testEmail);
      assert.equal(meData.user.role, 'CUSTOMER');
    });

    await runTest('RBAC strictly blocks CUSTOMER from Admin and Seller endpoints (403)', async () => {
      const adminRes = await fetch(`${baseUrl}/api/admin/overview`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      assert.equal(adminRes.status, 403);

      const sellerRes = await fetch(`${baseUrl}/api/seller/dashboard`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      assert.equal(sellerRes.status, 403);
    });

    await runTest('Cart + Indian PIN Address + Server-recalculated Checkout + Simulated Payment + Duplicate Prevention', async () => {
      const cartRes = await fetch(`${baseUrl}/api/cart`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ productId: sampleProductId, quantity: 1 }),
      });
      assert.equal(cartRes.status, 201);

      const addrRes = await fetch(`${baseUrl}/api/addresses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          fullName: 'E2E Test Shopper',
          phone: '9876543210',
          line1: '42 Indiranagar 100ft Road',
          city: 'Bengaluru',
          state: 'Karnataka',
          pincode: '560038',
          label: 'Home',
          isDefault: true,
        }),
      });
      assert.equal(addrRes.status, 201);
      const addrData = await addrRes.json();
      sampleAddressId = addrData.address.id;

      const previewRes = await fetch(`${baseUrl}/api/checkout/preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ couponCode: 'WELCOME10' }),
      });
      assert.equal(previewRes.status, 200);
      const preview = await previewRes.json();
      assert.ok(preview.pricing.totalPayable > 0);

      const idempKey = `TEST-IDEMP-${Date.now()}`;
      const orderRes = await fetch(`${baseUrl}/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          addressId: sampleAddressId,
          paymentMethod: 'SIMULATED_ONLINE',
          idempotencyKey: idempKey,
        }),
      });
      assert.equal(orderRes.status, 201);
      const orderData = await orderRes.json();
      simOrderId = orderData.order.id;

      // Idempotency check returns existing order without duplicating
      const dupOrderRes = await fetch(`${baseUrl}/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          addressId: sampleAddressId,
          paymentMethod: 'SIMULATED_ONLINE',
          idempotencyKey: idempKey,
        }),
      });
      assert.equal(dupOrderRes.status, 200);
      const dupOrderData = await dupOrderRes.json();
      assert.equal(dupOrderData.duplicatePrevented, true);

      // Complete Simulated Online Payment
      const payRes = await fetch(`${baseUrl}/api/payments/simulate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          orderId: simOrderId,
          outcome: 'SUCCESS',
          simulatedChannel: 'UPI_SIM',
        }),
      });
      assert.equal(payRes.status, 200);
      const payData = await payRes.json();
      assert.equal(payData.payment.status, 'SUCCESS');
      assert.equal(payData.order.paymentStatus, 'PAID');

      // Duplicate payment attempt must be rejected with 409
      const dupPayRes = await fetch(`${baseUrl}/api/payments/simulate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          orderId: simOrderId,
          outcome: 'SUCCESS',
          simulatedChannel: 'UPI_SIM',
        }),
      });
      assert.equal(dupPayRes.status, 409);
    });

    await runTest('Support ticket creation and retrieval works for authenticated customer', async () => {
      const tRes = await fetch(`${baseUrl}/api/support/tickets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          subject: 'E2E Delivery Query',
          category: 'Order Issues',
          priority: 'Medium',
          description: 'Confirming automated test ticket workflow end-to-end.',
          orderId: simOrderId,
        }),
      });
      assert.equal(tRes.status, 201);
      const tData = await tRes.json();
      assert.ok(tData.ticket.ticketNumber.startsWith('TKT-'));
    });
  } finally {
    // Clean up synthetic test records so PostgreSQL stays spotless
    if (testUserId) {
      const userTickets = await db
        .select({ id: supportTickets.id })
        .from(supportTickets)
        .where(eq(supportTickets.userId, testUserId));
      for (const t of userTickets) {
        await db.delete(ticketMessages).where(eq(ticketMessages.ticketId, t.id));
      }
      await db.delete(supportTickets).where(eq(supportTickets.userId, testUserId));

      const userOrders = await db
        .select({ id: orders.id })
        .from(orders)
        .where(eq(orders.userId, testUserId));
      for (const o of userOrders) {
        const sos = await db
          .select({ id: sellerOrders.id })
          .from(sellerOrders)
          .where(eq(sellerOrders.orderId, o.id));
        for (const so of sos) {
          await db.delete(sellerLedgerEntries).where(eq(sellerLedgerEntries.sellerOrderId, so.id));
        }
        await db.delete(payments).where(eq(payments.orderId, o.id));
        await db.delete(orderStatusHistory).where(eq(orderStatusHistory.orderId, o.id));
        await db.delete(orderItems).where(eq(orderItems.orderId, o.id));
        await db.delete(sellerOrders).where(eq(sellerOrders.orderId, o.id));
        await db.delete(orders).where(eq(orders.id, o.id));
      }

      await db.delete(cartItems).where(eq(cartItems.userId, testUserId));
      await db.delete(addresses).where(eq(addresses.userId, testUserId));
      await db.delete(notifications).where(eq(notifications.userId, testUserId));
      await db.delete(refreshTokens).where(eq(refreshTokens.userId, testUserId));
      await db.delete(otpVerifications).where(eq(otpVerifications.email, testEmail));
      await db.delete(users).where(eq(users.id, testUserId));
    }
  }
}

async function main() {
  console.log('=== JAIORA Automated Verification Suite ===');
  await runUnitTests();
  await runLiveApiTests();
  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) {
    process.exit(1);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
