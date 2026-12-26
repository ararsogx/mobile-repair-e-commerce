import { describe, it, expect } from 'vitest';
import {
  REPAIR_TRANSITIONS,
  checkoutSchema,
  repairBookingSchema,
} from '../../src/shared/index.js';
import {
  generateOrderNumber,
  generateTicketNumber,
  hashToken,
} from '../../src/utils/crypto.js';
import { PendingPaymentGateway, TelebirrPaymentGateway } from '../../src/integrations/payment.js';

describe('Domain Rules & Crypto Utilities', () => {
  it('validates permitted repair status transitions', () => {
    expect(REPAIR_TRANSITIONS.requested).toContain('confirmed');
    expect(REPAIR_TRANSITIONS.completed).toHaveLength(0);
    expect(REPAIR_TRANSITIONS.diagnosing).toContain('awaiting_customer_approval');
  });

  it('generates unique order and repair ticket numbers', () => {
    const o1 = generateOrderNumber();
    const o2 = generateOrderNumber();
    expect(o1).toMatch(/^ORD-\d{8}-[A-F0-9]{6}$/);
    expect(o1).not.toBe(o2);

    const t1 = generateTicketNumber();
    expect(t1).toMatch(/^RPR-\d{6}-[A-F0-9]{6}$/);
  });

  it('hashes tokens deterministically with SHA-256', () => {
    const h1 = hashToken('sample-secret-token');
    const h2 = hashToken('sample-secret-token');
    expect(h1).toHaveLength(64);
    expect(h1).toBe(h2);
  });

  it('rejects invalid checkout payload via Zod', () => {
    const result = checkoutSchema.safeParse({
      customerEmail: 'not-an-email',
      customerName: 'A',
      customerPhone: '123',
      shippingAddress: { line1: 'x', city: 'y', country: 'z' },
      deliveryMethod: 'invalid_method',
      paymentMethod: 'card',
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid repair booking date format', () => {
    const result = repairBookingSchema.safeParse({
      deviceModelId: '00000000-0000-0000-0000-000000000000',
      issueIds: ['00000000-0000-0000-0000-000000000001'],
      serviceMethod: 'in_store_drop_off',
      appointmentDate: '25-12-2026',
      appointmentSlot: '09:00 - 11:00',
      customerName: 'Sam Taylor',
      customerEmail: 'sam@example.com',
      customerPhone: '1234567890',
    });
    expect(result.success).toBe(false);
  });

  it('keeps PendingPaymentGateway honest without faking payment success', async () => {
    const gw = new PendingPaymentGateway();
    const init = await gw.initiatePayment({
      orderId: 'id-1',
      orderNumber: 'ORD-20261225-ABC123',
      amount: 199.99,
      currency: 'USD',
      customerEmail: 'sam@example.com',
      idempotencyKey: 'idem-1',
      returnUrl: 'http://localhost:5173/orders/ORD-1',
    });
    expect(init.status).toBe('pending_configuration');

    const verify = await gw.verifyPayment('ref-1');
    expect(verify.verified).toBe(false);
  });

  it('keeps TelebirrPaymentGateway in pending_configuration when keys are absent', async () => {
    const gw = new TelebirrPaymentGateway();
    const init = await gw.initiatePayment({
      orderId: 'id-2',
      orderNumber: 'ORD-20261225-TB01',
      amount: 15000,
      currency: 'ETB',
      customerEmail: 'sam@example.com',
      idempotencyKey: 'idem-2',
      returnUrl: 'http://localhost:5173/orders/ORD-2',
    });
    expect(init.provider).toBe('telebirr');
    expect(init.status).toBe('pending_configuration');
    expect(gw.verifyWebhookSignature({ a: 1 }, 'bad-sig')).toBe(false);
  });
});
