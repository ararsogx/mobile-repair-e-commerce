import { Router } from 'express';
import { z } from 'zod';
import { checkoutSchema } from '@mobile-commerce/shared';
import { pool, withTransaction } from '../../database/pool.js';
import { AppError, sendSuccess } from '../../utils/errors.js';
import { generateOrderNumber, generateOpaqueToken } from '../../utils/crypto.js';
import { validateBody } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import { resolveOrCreateCartId } from '../cart/cart.routes.js';
import { getPaymentGateway } from '../../integrations/payment.js';
import { dispatchNotification } from '../../integrations/notifications.js';
import { env } from '../../config/env.js';

export const ordersRouter = Router();

ordersRouter.post('/checkout', validateBody(checkoutSchema), async (req, res, next) => {
  try {
    const cartId = await resolveOrCreateCartId(req, res);
    const body = req.body;

    const result = await withTransaction(async (client) => {
      const cartItemsRes = await client.query<{
        variant_id: string;
        quantity: number;
        product_name: string;
        sku: string;
        storage: string | null;
        color: string | null;
        price: string;
        discounted_price: string | null;
        warranty_months: number;
      }>(
        `SELECT ci.variant_id, ci.quantity, p.name AS product_name, pv.sku, pv.storage, pv.color,
                pv.price, pv.discounted_price, p.warranty_months
         FROM cart_items ci
         JOIN product_variants pv ON pv.id = ci.variant_id
         JOIN products p ON p.id = pv.product_id
         WHERE ci.cart_id = $1 AND pv.is_active = TRUE AND p.status = 'active' AND p.deleted_at IS NULL`,
        [cartId]
      );

      if (cartItemsRes.rows.length === 0) {
        throw new AppError(400, 'EMPTY_CART', 'Your shopping cart is empty');
      }

      let subtotal = 0;
      let discountTotal = 0;
      const preparedItems: Array<{
        variantId: string;
        productName: string;
        sku: string;
        variantLabel: string;
        unitPrice: number;
        quantity: number;
        lineTotal: number;
        warrantyMonths: number;
      }> = [];

      // Lock inventory rows in deterministic order to prevent deadlocks & overselling
      const sortedItems = [...cartItemsRes.rows].sort((a, b) =>
        a.variant_id.localeCompare(b.variant_id)
      );

      for (const item of sortedItems) {
        const invRes = await client.query<{
          quantity_on_hand: number;
          quantity_reserved: number;
        }>(
          'SELECT quantity_on_hand, quantity_reserved FROM inventory WHERE variant_id = $1 FOR UPDATE',
          [item.variant_id]
        );
        const available =
          (invRes.rows[0]?.quantity_on_hand ?? 0) - (invRes.rows[0]?.quantity_reserved ?? 0);
        if (available < item.quantity) {
          throw new AppError(
            409,
            'INSUFFICIENT_STOCK',
            `Insufficient stock for ${item.product_name} (${item.sku}). Available: ${Math.max(0, available)}`
          );
        }

        const basePrice = Number(item.price);
        const effectivePrice =
          item.discounted_price !== null ? Number(item.discounted_price) : basePrice;
        const lineTotal = Number((effectivePrice * item.quantity).toFixed(2));
        subtotal += lineTotal;
        if (effectivePrice < basePrice) {
          discountTotal += Number(((basePrice - effectivePrice) * item.quantity).toFixed(2));
        }

        const variantLabel = [item.storage, item.color].filter(Boolean).join(' / ') || 'Standard';
        preparedItems.push({
          variantId: item.variant_id,
          productName: item.product_name,
          sku: item.sku,
          variantLabel,
          unitPrice: effectivePrice,
          quantity: item.quantity,
          lineTotal,
          warrantyMonths: item.warranty_months,
        });
      }

      const shippingFee =
        body.deliveryMethod === 'in_store_pickup'
          ? 0
          : body.deliveryMethod === 'express_shipping'
            ? 25
            : subtotal >= 250
              ? 0
              : 12;

      const totalAmount = Number((subtotal + shippingFee).toFixed(2));
      const orderNumber = generateOrderNumber();

      const orderRes = await client.query<{ id: string; order_number: string; status: string }>(
        `INSERT INTO orders
         (order_number, user_id, customer_email, customer_name, customer_phone, shipping_address,
          delivery_method, status, subtotal, discount_total, shipping_fee, total_amount, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'awaiting_payment',$8,$9,$10,$11,$12)
         RETURNING id, order_number, status`,
        [
          orderNumber,
          req.user?.id ?? null,
          body.customerEmail,
          body.customerName,
          body.customerPhone,
          JSON.stringify(body.shippingAddress),
          body.deliveryMethod,
          subtotal.toFixed(2),
          discountTotal.toFixed(2),
          shippingFee.toFixed(2),
          totalAmount.toFixed(2),
          body.notes ?? null,
        ]
      );
      const order = orderRes.rows[0];

      for (const item of preparedItems) {
        await client.query(
          `INSERT INTO order_items
           (order_id, variant_id, product_name, sku, variant_label, unit_price, quantity, line_total, warranty_months)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [
            order.id,
            item.variantId,
            item.productName,
            item.sku,
            item.variantLabel,
            item.unitPrice.toFixed(2),
            item.quantity,
            item.lineTotal.toFixed(2),
            item.warrantyMonths,
          ]
        );

        await client.query(
          `UPDATE inventory
           SET quantity_reserved = quantity_reserved + $1, updated_at = NOW()
           WHERE variant_id = $2`,
          [item.quantity, item.variantId]
        );

        await client.query(
          `INSERT INTO inventory_movements (variant_id, movement_type, quantity_delta, reference_type, reference_id, note, performed_by)
           VALUES ($1, 'reservation', $2, 'order', $3, $4, $5)`,
          [
            item.variantId,
            -item.quantity,
            order.id,
            `Reserved for order ${orderNumber}`,
            req.user?.id ?? null,
          ]
        );
      }

      const gateway = getPaymentGateway(body.paymentMethod);
      const idempotencyKey = `pay_${order.id}_${generateOpaqueToken(8)}`;
      const paymentInit = await gateway.initiatePayment({
        orderId: order.id,
        orderNumber,
        amount: totalAmount,
        currency: env.BUSINESS_CURRENCY,
        customerEmail: body.customerEmail,
        idempotencyKey,
        returnUrl: `${env.STOREFRONT_URL}/orders/${order.order_number}`,
      });

      await client.query(
        `INSERT INTO payments (order_id, provider, provider_reference, idempotency_key, amount, currency, status, raw_response)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          order.id,
          paymentInit.provider,
          paymentInit.providerReference ?? null,
          idempotencyKey,
          totalAmount.toFixed(2),
          env.BUSINESS_CURRENCY,
          paymentInit.status === 'initiated' ? 'initiated' : 'pending',
          JSON.stringify(paymentInit),
        ]
      );

      await client.query('DELETE FROM cart_items WHERE cart_id = $1', [cartId]);

      return {
        orderId: order.id,
        orderNumber: order.order_number,
        status: order.status,
        subtotal,
        discountTotal,
        shippingFee,
        totalAmount,
        payment: paymentInit,
      };
    });

    await dispatchNotification({
      userId: req.user?.id ?? null,
      channel: 'email',
      recipient: body.customerEmail,
      subject: `Order Received — ${result.orderNumber}`,
      body: `Thank you for your order ${result.orderNumber}. Total: $${result.totalAmount.toFixed(2)}.`,
      idempotencyKey: `order_created:${result.orderId}`,
    });

    return sendSuccess(res, result, 201);
  } catch (err) {
    return next(err);
  }
});

ordersRouter.get('/my', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT o.id, o.order_number, o.status, o.subtotal, o.shipping_fee, o.total_amount, o.created_at,
              (SELECT p.status FROM payments p WHERE p.order_id = o.id ORDER BY p.created_at DESC LIMIT 1) AS payment_status
       FROM orders o
       WHERE o.user_id = $1
       ORDER BY o.created_at DESC`,
      [req.user!.id]
    );
    return sendSuccess(res, rows);
  } catch (err) {
    return next(err);
  }
});

ordersRouter.get('/my/:orderNumber', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM orders WHERE order_number = $1 AND user_id = $2',
      [req.params.orderNumber, req.user!.id]
    );
    if (rows.length === 0) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
    }
    const order = rows[0];
    const [itemsRes, paymentsRes, shipmentsRes] = await Promise.all([
      pool.query('SELECT * FROM order_items WHERE order_id = $1', [order.id]),
      pool.query(
        'SELECT id, provider, provider_reference, amount, currency, status, verified_at, created_at FROM payments WHERE order_id = $1',
        [order.id]
      ),
      pool.query('SELECT * FROM shipments WHERE order_id = $1', [order.id]),
    ]);

    return sendSuccess(res, {
      ...order,
      items: itemsRes.rows,
      payments: paymentsRes.rows,
      shipments: shipmentsRes.rows,
    });
  } catch (err) {
    return next(err);
  }
});

ordersRouter.post(
  '/track',
  validateBody(
    z.object({
      orderNumber: z.string().min(4).max(40).trim().transform((v) => v.toUpperCase()),
      email: z.string().email().transform((v) => v.toLowerCase().trim()),
    })
  ),
  async (req, res, next) => {
    try {
      const { orderNumber, email } = req.body;
      const { rows } = await pool.query(
        `SELECT id, order_number, status, delivery_method, subtotal, shipping_fee, total_amount, created_at
         FROM orders
         WHERE order_number = $1 AND LOWER(customer_email) = $2`,
        [orderNumber, email]
      );
      if (rows.length === 0) {
        throw new AppError(404, 'ORDER_NOT_FOUND', 'No order matched that order number and email');
      }
      const order = rows[0];
      const [itemsRes, shipmentsRes] = await Promise.all([
        pool.query(
          'SELECT id, product_name, sku, variant_label, quantity, line_total, warranty_months FROM order_items WHERE order_id = $1',
          [order.id]
        ),
        pool.query('SELECT carrier, tracking_number, status, shipped_at FROM shipments WHERE order_id = $1', [
          order.id,
        ]),
      ]);
      return sendSuccess(res, {
        ...order,
        items: itemsRes.rows,
        shipments: shipmentsRes.rows,
      });
    } catch (err) {
      return next(err);
    }
  }
);
