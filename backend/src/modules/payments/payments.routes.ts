import { Router } from 'express';
import { z } from 'zod';
import { pool, withTransaction } from '../../database/pool.js';
import { AppError, sendSuccess } from '../../utils/errors.js';
import { getPaymentGateway } from '../../integrations/payment.js';
import { dispatchNotification } from '../../integrations/notifications.js';
import { validateBody } from '../../middleware/validate.js';

export const paymentsRouter = Router();

export async function settlePaidOrder(orderNumber: string, providerRef: string, rawPayload: unknown) {
  await withTransaction(async (client) => {
    const orderRes = await client.query<{
      id: string;
      status: string;
      customer_email: string;
      user_id: string | null;
      total_amount: string;
    }>('SELECT id, status, customer_email, user_id, total_amount FROM orders WHERE order_number = $1 FOR UPDATE', [
      orderNumber,
    ]);
    if (orderRes.rows.length === 0) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
    }
    const order = orderRes.rows[0];
    if (order.status === 'paid' || order.status === 'processing' || order.status === 'shipped' || order.status === 'delivered') {
      return; // Idempotent: already settled
    }

    await client.query(
      `UPDATE payments
       SET status = 'paid', provider_reference = $1, verified_at = NOW(), raw_response = $2, updated_at = NOW()
       WHERE order_id = $3`,
      [providerRef, JSON.stringify(rawPayload), order.id]
    );

    await client.query("UPDATE orders SET status = 'paid', updated_at = NOW() WHERE id = $1", [order.id]);

    const items = await client.query<{ variant_id: string; quantity: number }>(
      'SELECT variant_id, quantity FROM order_items WHERE order_id = $1',
      [order.id]
    );
    for (const item of items.rows) {
      await client.query(
        `UPDATE inventory
         SET quantity_on_hand = GREATEST(quantity_on_hand - $1, 0),
             quantity_reserved = GREATEST(quantity_reserved - $1, 0),
             updated_at = NOW()
         WHERE variant_id = $2`,
        [item.quantity, item.variant_id]
      );
      await client.query(
        `INSERT INTO inventory_movements (variant_id, movement_type, quantity_delta, reference_type, reference_id, note)
         VALUES ($1, 'sale', $2, 'order', $3, $4)`,
        [item.variant_id, -item.quantity, order.id, `Payment verified for ${orderNumber}`]
      );
    }

    await dispatchNotification({
      userId: order.user_id,
      channel: 'email',
      recipient: order.customer_email,
      subject: `Payment Confirmed — ${orderNumber}`,
      body: `We received your payment of ${order.total_amount} ETB for order ${orderNumber}.`,
      idempotencyKey: `payment_paid:${order.id}`,
    });
  });
}

paymentsRouter.get('/verify/:orderNumber', async (req, res, next) => {
  try {
    const gateway = getPaymentGateway();
    const verification = await gateway.verifyPayment(req.params.orderNumber);
    if (verification.verified) {
      await settlePaidOrder(req.params.orderNumber, verification.providerReference, verification.raw);
    }
    return sendSuccess(res, verification);
  } catch (err) {
    return next(err);
  }
});

paymentsRouter.post('/webhook/telebirr', async (req, res, next) => {
  try {
    const gateway = getPaymentGateway();
    const signature = String(req.body?.sign || req.headers['x-telebirr-signature'] || '');
    const valid = gateway.verifyWebhookSignature(req.body || {}, signature);
    if (!valid) {
      throw new AppError(401, 'INVALID_SIGNATURE', 'Invalid Telebirr webhook signature');
    }

    const orderNumber = String(req.body?.merch_order_id || '');
    const tradeStatus = String(req.body?.trade_status || '');
    if (orderNumber && (tradeStatus === 'Completed' || tradeStatus === 'PAY_SUCCESS')) {
      await settlePaidOrder(orderNumber, String(req.body?.payment_order_id || orderNumber), req.body);
    }

    return res.status(200).json({ code: 0, msg: 'success' });
  } catch (err) {
    return next(err);
  }
});

paymentsRouter.post(
  '/manual-telebirr/submit',
  validateBody(
    z.object({
      orderNumber: z.string().min(5).max(40).trim(),
      customerEmail: z.string().email().transform((v) => v.toLowerCase().trim()),
      transactionReference: z.string().min(4).max(100).trim(),
      receiptUrl: z
        .string()
        .max(2_200_000)
        .refine(
          (val) =>
            /^https:\/\/.+/.test(val) ||
            /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(val),
          'Receipt must be an HTTPS image URL or PNG/JPEG/WEBP image'
        )
        .optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const { orderNumber, customerEmail, transactionReference, receiptUrl } = req.body;
      const { rows } = await pool.query<{ id: string }>(
        `SELECT id FROM orders WHERE order_number = $1 AND LOWER(customer_email) = $2 AND status = 'awaiting_payment'`,
        [orderNumber, customerEmail]
      );
      if (rows.length === 0) {
        throw new AppError(404, 'ORDER_NOT_FOUND', 'Awaiting-payment order not found for this email');
      }

      await pool.query(
        `UPDATE payments
         SET provider_reference = $1,
             status = 'initiated',
             raw_response = COALESCE(raw_response, '{}'::jsonb) || $2::jsonb,
             updated_at = NOW()
         WHERE order_id = $3`,
        [
          transactionReference,
          JSON.stringify({
            customerSubmittedReference: transactionReference,
            ...(receiptUrl ? { receiptUrl } : {}),
            submittedAt: new Date().toISOString(),
          }),
          rows[0].id,
        ]
      );

      return sendSuccess(res, {
        submitted: true,
        orderNumber,
        transactionReference,
        receiptAttached: Boolean(receiptUrl),
        message: 'Telebirr transaction reference and receipt recorded. Our team will verify and confirm your order shortly.',
      });
    } catch (err) {
      return next(err);
    }
  }
);
