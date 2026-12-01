/**
 * Future Stripe Test Mode Payment Service Module (Phase 2)
 *
 * Phase 1 uses the JAIORA Simulated Online Payment Gateway and Cash on Delivery (COD).
 * Simulated payments are strictly separated from Stripe and never collect real card details.
 *
 * To activate Stripe Test Mode in Phase 2:
 * 1. Set STRIPE_TEST_SECRET_KEY and STRIPE_WEBHOOK_SECRET in server environment secrets.
 * 2. Install the `stripe` server SDK and wire `createStripePaymentIntent` + webhook verification.
 */

export interface StripeStatus {
  enabled: boolean;
  mode: 'DISABLED_PHASE_1' | 'TEST_MODE_READY';
  message: string;
}

export function getStripeIntegrationStatus(): StripeStatus {
  const hasKey = Boolean(process.env.STRIPE_TEST_SECRET_KEY?.startsWith('sk_test_'));
  if (!hasKey) {
    return {
      enabled: false,
      mode: 'DISABLED_PHASE_1',
      message:
        'Stripe Test Mode is prepared for Phase 2. Configure STRIPE_TEST_SECRET_KEY and STRIPE_WEBHOOK_SECRET to activate.',
    };
  }
  return {
    enabled: true,
    mode: 'TEST_MODE_READY',
    message: 'Stripe Test Mode credentials detected.',
  };
}

export async function createStripeTestIntent(_params: {
  orderId: number;
  amountInr: number;
  currency: 'inr';
}): Promise<never> {
  throw new Error(
    'Stripe Test Mode is not enabled in Phase 1. Please use JAIORA Simulated Online Payment or Cash on Delivery.'
  );
}
