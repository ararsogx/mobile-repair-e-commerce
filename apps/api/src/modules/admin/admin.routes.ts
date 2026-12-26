import { Router } from 'express';
import { z } from 'zod';
import argon2 from 'argon2';
import {
  REPAIR_TRANSITIONS,
  updateOrderStatusSchema,
  updateRepairStatusSchema,
} from '@mobile-commerce/shared';
import { pool, withTransaction } from '../../database/pool.js';
import { AppError, sendSuccess } from '../../utils/errors.js';
import { requireRole } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { dispatchNotification } from '../../integrations/notifications.js';
import { settlePaidOrder } from '../payments/payments.routes.js';

export const adminRouter = Router();

const STAFF_ROLES = ['super_admin', 'store_manager', 'repair_manager', 'technician', 'customer_support'];
adminRouter.use(requireRole(...STAFF_ROLES));

// 1. Analytics Overview (Managers & Super Admin) + Technician Summary
adminRouter.get(
  '/analytics/overview',
  requireRole('super_admin', 'store_manager', 'repair_manager'),
  async (_req, res, next) => {
  try {
    const [salesStats, productStats, repairStats, salesTrend, recentOrders, recentRepairs] =
      await Promise.all([
        pool.query(`
          SELECT
            COUNT(*)::int AS total_orders,
            COUNT(*) FILTER (WHERE status IN ('pending','awaiting_payment','processing'))::int AS pending_orders,
            COUNT(*) FILTER (WHERE status IN ('delivered','paid','shipped'))::int AS completed_orders,
            COALESCE(SUM(total_amount) FILTER (WHERE status NOT IN ('cancelled','refunded')), 0)::numeric(12,2) AS total_revenue
          FROM orders
        `),
        pool.query(`
          SELECT
            (SELECT COUNT(*)::int FROM products WHERE deleted_at IS NULL) AS total_products,
            (SELECT COUNT(*)::int FROM inventory WHERE (quantity_on_hand - quantity_reserved) <= low_stock_threshold) AS low_stock_count
        `),
        pool.query(`
          SELECT
            COUNT(*) FILTER (WHERE status NOT IN ('completed','cancelled'))::int AS active_repairs,
            COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_repairs,
            COUNT(*) FILTER (WHERE status = 'requested')::int AS pending_repairs,
            COALESCE(SUM(COALESCE(approved_total, initial_estimate_total)) FILTER (WHERE status = 'completed'), 0)::numeric(12,2) AS repair_revenue
          FROM repair_tickets
        `),
        pool.query(`
          SELECT TO_CHAR(DATE_TRUNC('day', created_at), 'YYYY-MM-DD') AS day,
                 COUNT(*)::int AS orders_count,
                 COALESCE(SUM(total_amount), 0)::numeric(12,2) AS revenue
          FROM orders
          WHERE created_at >= NOW() - INTERVAL '14 days' AND status NOT IN ('cancelled','refunded')
          GROUP BY DATE_TRUNC('day', created_at)
          ORDER BY DATE_TRUNC('day', created_at) ASC
        `),
        pool.query(`
          SELECT id, order_number, customer_name, status, total_amount, created_at
          FROM orders ORDER BY created_at DESC LIMIT 6
        `),
        pool.query(`
          SELECT rt.id, rt.ticket_number, rt.customer_name, rt.status, rt.initial_estimate_total,
                 rt.created_at, dm.name AS device_model
          FROM repair_tickets rt
          JOIN device_models dm ON dm.id = rt.device_model_id
          ORDER BY rt.created_at DESC LIMIT 6
        `),
      ]);

    return sendSuccess(res, {
      sales: salesStats.rows[0],
      catalog: productStats.rows[0],
      repairs: repairStats.rows[0],
      salesTrend: salesTrend.rows,
      recentOrders: recentOrders.rows,
      recentRepairs: recentRepairs.rows,
    });
  } catch (err) {
    return next(err);
  }
});

adminRouter.get('/technician/my-summary', async (req, res, next) => {
  try {
    const { rows: techRows } = await pool.query<{ id: string; specialization: string }>(
      'SELECT id, specialization FROM technicians WHERE user_id = $1',
      [req.user!.id]
    );
    const techId = techRows[0]?.id ?? null;

    const [countsRes, myTicketsRes] = await Promise.all([
      techId
        ? pool.query(
            `SELECT
               COUNT(*) FILTER (WHERE status NOT IN ('completed','cancelled'))::int AS active_assigned,
               COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_assigned,
               COUNT(*) FILTER (WHERE status = 'diagnosing')::int AS diagnosing_count
             FROM repair_tickets WHERE assigned_technician_id = $1`,
            [techId]
          )
        : Promise.resolve({ rows: [{ active_assigned: 0, completed_assigned: 0, diagnosing_count: 0 }] }),
      techId
        ? pool.query(
            `SELECT rt.id, rt.ticket_number, rt.customer_name, rt.status, rt.created_at,
                    dm.name AS device_model, b.name AS brand_name,
                    ra.appointment_date, ra.time_slot
             FROM repair_tickets rt
             JOIN device_models dm ON dm.id = rt.device_model_id
             JOIN brands b ON b.id = dm.brand_id
             LEFT JOIN repair_appointments ra ON ra.repair_ticket_id = rt.id
             WHERE rt.assigned_technician_id = $1 AND rt.status NOT IN ('completed','cancelled')
             ORDER BY rt.created_at DESC LIMIT 10`,
            [techId]
          )
        : Promise.resolve({ rows: [] }),
    ]);

    return sendSuccess(res, {
      specialization: techRows[0]?.specialization || 'Technician',
      stats: countsRes.rows[0],
      assignedTickets: myTicketsRes.rows,
    });
  } catch (err) {
    return next(err);
  }
});

// 2. Products Management
adminRouter.get('/products', async (_req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT p.id, p.name, p.slug, p.model, p.condition, p.status, p.is_featured, p.warranty_months,
             b.name AS brand_name, c.name AS category_name,
             COALESCE(SUM(inv.quantity_on_hand), 0)::int AS total_on_hand,
             COUNT(pv.id)::int AS variant_count,
             COALESCE(MIN(pv.price), 0)::numeric(12,2) AS base_price
      FROM products p
      JOIN brands b ON b.id = p.brand_id
      JOIN categories c ON c.id = p.category_id
      LEFT JOIN product_variants pv ON pv.product_id = p.id
      LEFT JOIN inventory inv ON inv.variant_id = pv.id
      WHERE p.deleted_at IS NULL
      GROUP BY p.id, b.name, c.name
      ORDER BY p.created_at DESC
    `);
    return sendSuccess(res, rows);
  } catch (err) {
    return next(err);
  }
});

adminRouter.post(
  '/products',
  requireRole('super_admin', 'store_manager'),
  validateBody(
    z.object({
      name: z.string().min(2).max(200).trim(),
      slug: z.string().min(2).max(220).trim(),
      model: z.string().min(1).max(120).trim(),
      brandId: z.string().uuid(),
      categoryId: z.string().uuid(),
      description: z.string().min(5),
      condition: z.enum(['new', 'refurbished']),
      warrantyMonths: z.number().int().min(0).default(12),
      isFeatured: z.boolean().default(false),
      imageUrl: z.string().url().optional(),
      sku: z.string().min(2).max(80).trim(),
      storage: z.string().max(50).optional(),
      color: z.string().max(50).optional(),
      price: z.number().nonnegative(),
      discountedPrice: z.number().nonnegative().optional().nullable(),
      initialStock: z.number().int().min(0).default(0),
    })
  ),
  async (req, res, next) => {
    try {
      const b = req.body;
      const created = await withTransaction(async (client) => {
        const pRes = await client.query<{ id: string }>(
          `INSERT INTO products (brand_id, category_id, name, slug, model, description, condition, warranty_months, is_featured, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'active') RETURNING id`,
          [b.brandId, b.categoryId, b.name, b.slug, b.model, b.description, b.condition, b.warrantyMonths, b.isFeatured]
        );
        const productId = pRes.rows[0].id;

        if (b.imageUrl) {
          await client.query(
            'INSERT INTO product_images (product_id, url, alt_text, is_primary) VALUES ($1,$2,$3,TRUE)',
            [productId, b.imageUrl, b.name]
          );
        }

        const vRes = await client.query<{ id: string }>(
          `INSERT INTO product_variants (product_id, sku, storage, color, price, discounted_price)
           VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
          [productId, b.sku, b.storage ?? null, b.color ?? null, b.price.toFixed(2), b.discountedPrice != null ? b.discountedPrice.toFixed(2) : null]
        );

        await client.query(
          'INSERT INTO inventory (variant_id, quantity_on_hand) VALUES ($1, $2)',
          [vRes.rows[0].id, b.initialStock]
        );

        if (b.initialStock > 0) {
          await client.query(
            `INSERT INTO inventory_movements (variant_id, movement_type, quantity_delta, note, performed_by)
             VALUES ($1, 'restock', $2, 'Initial product stock', $3)`,
            [vRes.rows[0].id, b.initialStock, req.user!.id]
          );
        }

        return { productId, variantId: vRes.rows[0].id };
      });
      return sendSuccess(res, created, 201);
    } catch (err) {
      return next(err);
    }
  }
);

adminRouter.patch(
  '/products/:id/archive',
  requireRole('super_admin', 'store_manager'),
  async (req, res, next) => {
    try {
      await pool.query(
        "UPDATE products SET status = 'archived', deleted_at = NOW(), updated_at = NOW() WHERE id = $1",
        [req.params.id]
      );
      return sendSuccess(res, { archived: true });
    } catch (err) {
      return next(err);
    }
  }
);

adminRouter.patch(
  '/products/:id',
  requireRole('super_admin', 'store_manager'),
  validateBody(
    z.object({
      status: z.enum(['draft', 'active', 'archived']).optional(),
      isFeatured: z.boolean().optional(),
      warrantyMonths: z.number().int().min(0).optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const b = req.body;
      await pool.query(
        `UPDATE products
         SET status = COALESCE($1, status),
             is_featured = COALESCE($2, is_featured),
             warranty_months = COALESCE($3, warranty_months),
             updated_at = NOW()
         WHERE id = $4`,
        [b.status ?? null, b.isFeatured ?? null, b.warrantyMonths ?? null, req.params.id]
      );
      return sendSuccess(res, { updated: true });
    } catch (err) {
      return next(err);
    }
  }
);

adminRouter.post(
  '/products/:id/variants',
  requireRole('super_admin', 'store_manager'),
  validateBody(
    z.object({
      sku: z.string().min(2).max(80).trim(),
      storage: z.string().max(50).optional(),
      color: z.string().max(50).optional(),
      price: z.number().nonnegative(),
      discountedPrice: z.number().nonnegative().optional().nullable(),
      initialStock: z.number().int().min(0).default(0),
    })
  ),
  async (req, res, next) => {
    try {
      const b = req.body;
      const variantId = await withTransaction(async (client) => {
        const vRes = await client.query<{ id: string }>(
          `INSERT INTO product_variants (product_id, sku, storage, color, price, discounted_price)
           VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
          [
            req.params.id,
            b.sku,
            b.storage ?? null,
            b.color ?? null,
            b.price.toFixed(2),
            b.discountedPrice != null ? b.discountedPrice.toFixed(2) : null,
          ]
        );
        await client.query(
          'INSERT INTO inventory (variant_id, quantity_on_hand) VALUES ($1, $2)',
          [vRes.rows[0].id, b.initialStock]
        );
        return vRes.rows[0].id;
      });
      return sendSuccess(res, { variantId }, 201);
    } catch (err) {
      return next(err);
    }
  }
);

// 2b. Brands & Categories Management
adminRouter.post(
  '/brands',
  requireRole('super_admin', 'store_manager'),
  validateBody(
    z.object({
      name: z.string().min(1).max(100).trim(),
      supportsProducts: z.boolean().default(true),
      supportsRepairs: z.boolean().default(true),
    })
  ),
  async (req, res, next) => {
    try {
      const slug = req.body.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const { rows } = await pool.query(
        `INSERT INTO brands (name, slug, supports_products, supports_repairs)
         VALUES ($1,$2,$3,$4) RETURNING *`,
        [req.body.name, slug, req.body.supportsProducts, req.body.supportsRepairs]
      );
      return sendSuccess(res, rows[0], 201);
    } catch (err) {
      return next(err);
    }
  }
);

adminRouter.post(
  '/categories',
  requireRole('super_admin', 'store_manager'),
  validateBody(z.object({ name: z.string().min(1).max(100).trim() })),
  async (req, res, next) => {
    try {
      const slug = req.body.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const { rows } = await pool.query(
        'INSERT INTO categories (name, slug) VALUES ($1,$2) RETURNING *',
        [req.body.name, slug]
      );
      return sendSuccess(res, rows[0], 201);
    } catch (err) {
      return next(err);
    }
  }
);

// 3. Inventory Management
adminRouter.get('/inventory', async (_req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT pv.id AS variant_id, pv.sku, pv.storage, pv.color, pv.price,
             p.name AS product_name, p.condition,
             inv.quantity_on_hand, inv.quantity_reserved,
             (inv.quantity_on_hand - inv.quantity_reserved)::int AS available,
             inv.low_stock_threshold, inv.updated_at
      FROM product_variants pv
      JOIN products p ON p.id = pv.product_id
      JOIN inventory inv ON inv.variant_id = pv.id
      WHERE p.deleted_at IS NULL
      ORDER BY (inv.quantity_on_hand - inv.quantity_reserved) ASC, p.name ASC
    `);
    return sendSuccess(res, rows);
  } catch (err) {
    return next(err);
  }
});

adminRouter.post(
  '/inventory/:variantId/adjust',
  requireRole('super_admin', 'store_manager'),
  validateBody(
    z.object({
      delta: z.number().int().refine((v) => v !== 0, 'Delta cannot be zero'),
      type: z.enum(['restock', 'adjustment', 'return']),
      note: z.string().min(2).max(300).trim(),
    })
  ),
  async (req, res, next) => {
    try {
      const { variantId } = req.params;
      const { delta, type, note } = req.body;
      const updated = await withTransaction(async (client) => {
        const invRes = await client.query<{ quantity_on_hand: number; quantity_reserved: number }>(
          'SELECT quantity_on_hand, quantity_reserved FROM inventory WHERE variant_id = $1 FOR UPDATE',
          [variantId]
        );
        if (invRes.rows.length === 0) {
          throw new AppError(404, 'INVENTORY_NOT_FOUND', 'Inventory record not found');
        }
        const nextQty = invRes.rows[0].quantity_on_hand + delta;
        if (nextQty < invRes.rows[0].quantity_reserved) {
          throw new AppError(400, 'INVALID_ADJUSTMENT', 'Cannot reduce stock below reserved quantity');
        }
        await client.query(
          'UPDATE inventory SET quantity_on_hand = $1, updated_at = NOW() WHERE variant_id = $2',
          [nextQty, variantId]
        );
        await client.query(
          `INSERT INTO inventory_movements (variant_id, movement_type, quantity_delta, note, performed_by)
           VALUES ($1, $2, $3, $4, $5)`,
          [variantId, type, delta, note, req.user!.id]
        );
        return { variantId, quantityOnHand: nextQty };
      });
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  }
);

adminRouter.get('/inventory/movements', async (_req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT im.id, im.movement_type, im.quantity_delta, im.note, im.created_at,
             pv.sku, p.name AS product_name,
             u.email AS actor_email
      FROM inventory_movements im
      JOIN product_variants pv ON pv.id = im.variant_id
      JOIN products p ON p.id = pv.product_id
      LEFT JOIN users u ON u.id = im.performed_by
      ORDER BY im.created_at DESC
      LIMIT 50
    `);
    return sendSuccess(res, rows);
  } catch (err) {
    return next(err);
  }
});

// 4. Orders Management
adminRouter.get('/orders', async (req, res, next) => {
  try {
    const status = req.query.status as string | undefined;
    const params: unknown[] = [];
    let where = '1=1';
    if (status) {
      params.push(status);
      where = `o.status = $1`;
    }
    const { rows } = await pool.query(
      `SELECT o.*,
              (SELECT p.provider FROM payments p WHERE p.order_id = o.id ORDER BY p.created_at DESC LIMIT 1) AS payment_provider,
              (SELECT p.status FROM payments p WHERE p.order_id = o.id ORDER BY p.created_at DESC LIMIT 1) AS payment_status,
              (SELECT p.provider_reference FROM payments p WHERE p.order_id = o.id ORDER BY p.created_at DESC LIMIT 1) AS payment_reference,
              (SELECT p.raw_response->>'receiptUrl' FROM payments p WHERE p.order_id = o.id ORDER BY p.created_at DESC LIMIT 1) AS payment_receipt_url
       FROM orders o
       WHERE ${where}
       ORDER BY o.created_at DESC
       LIMIT 100`,
      params
    );
    return sendSuccess(res, rows);
  } catch (err) {
    return next(err);
  }
});

adminRouter.post(
  '/orders/:id/verify-manual-payment',
  requireRole('super_admin', 'store_manager'),
  validateBody(z.object({ transactionReference: z.string().min(3).max(120).trim() })),
  async (req, res, next) => {
    try {
      const orderRes = await pool.query<{ order_number: string }>(
        'SELECT order_number FROM orders WHERE id = $1',
        [req.params.id]
      );
      if (orderRes.rows.length === 0) {
        throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
      }
      await settlePaidOrder(orderRes.rows[0].order_number, req.body.transactionReference, {
        verifiedBy: req.user!.id,
        method: 'telebirr_manual',
        transactionReference: req.body.transactionReference,
        verifiedAt: new Date().toISOString(),
      });
      await pool.query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
         VALUES ($1, 'payment.manual_telebirr_verified', 'order', $2, $3)`,
        [req.user!.id, req.params.id, JSON.stringify({ transactionReference: req.body.transactionReference })]
      );
      return sendSuccess(res, { verified: true });
    } catch (err) {
      return next(err);
    }
  }
);

adminRouter.patch(
  '/orders/:id/status',
  requireRole('super_admin', 'store_manager', 'customer_support'),
  validateBody(updateOrderStatusSchema),
  async (req, res, next) => {
    try {
      const { status, trackingNumber, carrier, note } = req.body;
      const orderId = req.params.id;
      await withTransaction(async (client) => {
        const orderRes = await client.query<{ id: string; customer_email: string; order_number: string }>(
          'SELECT id, customer_email, order_number FROM orders WHERE id = $1 FOR UPDATE',
          [orderId]
        );
        if (orderRes.rows.length === 0) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');

        await client.query('UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2', [
          status,
          orderId,
        ]);

        if (trackingNumber || carrier) {
          await client.query(
            `INSERT INTO shipments (order_id, carrier, tracking_number, status, shipped_at)
             VALUES ($1, $2, $3, $4, NOW())`,
            [orderId, carrier ?? null, trackingNumber ?? null, status]
          );
        }

        await client.query(
          `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
           VALUES ($1, 'order.status_updated', 'order', $2, $3)`,
          [req.user!.id, orderId, JSON.stringify({ status, note })]
        );

        await dispatchNotification({
          channel: 'email',
          recipient: orderRes.rows[0].customer_email,
          subject: `Order ${orderRes.rows[0].order_number} Update`,
          body: `Your order status is now: ${status}.`,
        });
      });

      return sendSuccess(res, { updated: true, status });
    } catch (err) {
      return next(err);
    }
  }
);

adminRouter.post(
  '/orders/:id/refund',
  requireRole('super_admin', 'store_manager'),
  validateBody(z.object({ reason: z.string().min(3).max(500).trim() })),
  async (req, res, next) => {
    try {
      await withTransaction(async (client) => {
        const payRes = await client.query<{ id: string; amount: string; status: string }>(
          "SELECT id, amount, status FROM payments WHERE order_id = $1 AND status = 'paid' ORDER BY created_at DESC LIMIT 1 FOR UPDATE",
          [req.params.id]
        );
        if (payRes.rows.length === 0) {
          throw new AppError(400, 'NO_PAID_PAYMENT', 'Only paid orders can be refunded');
        }
        const payment = payRes.rows[0];
        await client.query(
          `INSERT INTO refunds (payment_id, order_id, amount, reason, status, processed_by)
           VALUES ($1, $2, $3, $4, 'recorded', $5)`,
          [payment.id, req.params.id, payment.amount, req.body.reason, req.user!.id]
        );
        await client.query("UPDATE payments SET status = 'refunded', updated_at = NOW() WHERE id = $1", [payment.id]);
        await client.query("UPDATE orders SET status = 'refunded', updated_at = NOW() WHERE id = $1", [req.params.id]);
        await client.query(
          `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
           VALUES ($1, 'order.refunded', 'order', $2, $3)`,
          [req.user!.id, req.params.id, JSON.stringify({ amount: payment.amount, reason: req.body.reason })]
        );
      });
      return sendSuccess(res, { refunded: true });
    } catch (err) {
      return next(err);
    }
  }
);

// 5. Repairs Management
adminRouter.get('/repairs', async (req, res, next) => {
  try {
    const status = req.query.status as string | undefined;
    const isManagerOrAdmin = req.user!.roles.some((r) =>
      ['super_admin', 'repair_manager', 'customer_support'].includes(r)
    );
    const params: unknown[] = [];
    const conditions: string[] = [];
    if (status) {
      params.push(status);
      conditions.push(`rt.status = $${params.length}`);
    }
    if (!isManagerOrAdmin && req.user!.roles.includes('technician')) {
      params.push(req.user!.id);
      conditions.push(`t.user_id = $${params.length}`);
    }
    const where = conditions.length ? conditions.join(' AND ') : '1=1';
    const { rows } = await pool.query(
      `SELECT rt.*, dm.name AS device_model, b.name AS brand_name,
              ra.appointment_date, ra.time_slot,
              tu.first_name || ' ' || tu.last_name AS technician_name
       FROM repair_tickets rt
       JOIN device_models dm ON dm.id = rt.device_model_id
       JOIN brands b ON b.id = dm.brand_id
       LEFT JOIN repair_appointments ra ON ra.repair_ticket_id = rt.id
       LEFT JOIN technicians t ON t.id = rt.assigned_technician_id
       LEFT JOIN users tu ON tu.id = t.user_id
       WHERE ${where}
       ORDER BY rt.created_at DESC
       LIMIT 100`,
      params
    );
    return sendSuccess(res, rows);
  } catch (err) {
    return next(err);
  }
});

adminRouter.patch(
  '/repairs/:id/assign',
  requireRole('super_admin', 'repair_manager'),
  validateBody(z.object({ technicianId: z.string().uuid() })),
  async (req, res, next) => {
    try {
      await pool.query(
        'UPDATE repair_tickets SET assigned_technician_id = $1, updated_at = NOW() WHERE id = $2',
        [req.body.technicianId, req.params.id]
      );
      return sendSuccess(res, { assigned: true });
    } catch (err) {
      return next(err);
    }
  }
);

adminRouter.patch(
  '/repairs/:id/status',
  requireRole('super_admin', 'repair_manager', 'technician'),
  validateBody(updateRepairStatusSchema),
  async (req, res, next) => {
    try {
      const { status, customerNote, internalNote } = req.body;
      await withTransaction(async (client) => {
        const tRes = await client.query<{
          id: string;
          status: keyof typeof REPAIR_TRANSITIONS;
          customer_email: string;
          ticket_number: string;
        }>(
          'SELECT id, status, customer_email, ticket_number FROM repair_tickets WHERE id = $1 FOR UPDATE',
          [req.params.id]
        );
        if (tRes.rows.length === 0) throw new AppError(404, 'TICKET_NOT_FOUND', 'Repair ticket not found');
        const current = tRes.rows[0];
        const allowed = REPAIR_TRANSITIONS[current.status] || [];
        if (!allowed.includes(status)) {
          throw new AppError(
            400,
            'INVALID_TRANSITION',
            `Cannot transition repair ticket from ${current.status} to ${status}`
          );
        }

        await client.query(
          `UPDATE repair_tickets
           SET status = $1::varchar,
               completed_at = CASE WHEN $1::text = 'completed' THEN NOW() ELSE completed_at END,
               updated_at = NOW()
           WHERE id = $2`,
          [status, current.id]
        );

        await client.query(
          `INSERT INTO repair_status_history
           (repair_ticket_id, previous_status, new_status, changed_by, customer_note, internal_note)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [current.id, current.status, status, req.user!.id, customerNote ?? null, internalNote ?? null]
        );

        await dispatchNotification({
          channel: 'email',
          recipient: current.customer_email,
          subject: `Repair Ticket ${current.ticket_number} — ${status}`,
          body: customerNote || `Your repair status has been updated to ${status}.`,
        });
      });

      return sendSuccess(res, { updated: true, status });
    } catch (err) {
      return next(err);
    }
  }
);

adminRouter.post(
  '/repairs/:id/estimates',
  requireRole('super_admin', 'repair_manager', 'technician'),
  validateBody(
    z.object({
      partsTotal: z.number().nonnegative(),
      laborTotal: z.number().nonnegative(),
      serviceFee: z.number().nonnegative().default(0),
      notes: z.string().min(3).max(1000),
    })
  ),
  async (req, res, next) => {
    try {
      const b = req.body;
      const total = Number((b.partsTotal + b.laborTotal + b.serviceFee).toFixed(2));
      await withTransaction(async (client) => {
        const verRes = await client.query<{ next_ver: number }>(
          'SELECT COALESCE(MAX(version), 0) + 1 AS next_ver FROM repair_estimates WHERE repair_ticket_id = $1',
          [req.params.id]
        );
        await client.query(
          "UPDATE repair_estimates SET status = 'superseded' WHERE repair_ticket_id = $1 AND status = 'pending'",
          [req.params.id]
        );
        await client.query(
          `INSERT INTO repair_estimates
           (repair_ticket_id, version, is_initial, parts_total, labor_total, service_fee, total_amount, status, notes, created_by)
           VALUES ($1,$2,FALSE,$3,$4,$5,$6,'pending',$7,$8)`,
          [
            req.params.id,
            verRes.rows[0].next_ver,
            b.partsTotal.toFixed(2),
            b.laborTotal.toFixed(2),
            b.serviceFee.toFixed(2),
            total.toFixed(2),
            b.notes,
            req.user!.id,
          ]
        );
        await client.query(
          "UPDATE repair_tickets SET status = 'awaiting_customer_approval', updated_at = NOW() WHERE id = $1",
          [req.params.id]
        );
      });
      return sendSuccess(res, { total }, 201);
    } catch (err) {
      return next(err);
    }
  }
);

// 6. Repair Pricing Matrix
adminRouter.get('/repair-prices', async (_req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT rp.*, dm.name AS device_model, b.name AS brand_name, ri.name AS issue_name
      FROM repair_prices rp
      JOIN device_models dm ON dm.id = rp.device_model_id
      JOIN brands b ON b.id = dm.brand_id
      JOIN repair_issues ri ON ri.id = rp.repair_issue_id
      ORDER BY b.name ASC, dm.name ASC, ri.name ASC
    `);
    return sendSuccess(res, rows);
  } catch (err) {
    return next(err);
  }
});

adminRouter.put(
  '/repair-prices/:id',
  requireRole('super_admin', 'repair_manager'),
  validateBody(
    z.object({
      partsCost: z.number().nonnegative(),
      laborCost: z.number().nonnegative(),
      serviceFee: z.number().nonnegative(),
      estimatedHours: z.number().int().positive(),
      warrantyDays: z.number().int().min(0),
      isAvailable: z.boolean(),
    })
  ),
  async (req, res, next) => {
    try {
      const b = req.body;
      await pool.query(
        `UPDATE repair_prices
         SET parts_cost = $1, labor_cost = $2, service_fee = $3,
             estimated_hours = $4, warranty_days = $5, is_available = $6, updated_at = NOW()
         WHERE id = $7`,
        [
          b.partsCost.toFixed(2),
          b.laborCost.toFixed(2),
          b.serviceFee.toFixed(2),
          b.estimatedHours,
          b.warrantyDays,
          b.isAvailable,
          req.params.id,
        ]
      );
      return sendSuccess(res, { updated: true });
    } catch (err) {
      return next(err);
    }
  }
);

adminRouter.post(
  '/device-models',
  requireRole('super_admin', 'repair_manager'),
  validateBody(
    z.object({
      brandId: z.string().uuid(),
      name: z.string().min(1).max(120).trim(),
      deviceType: z.enum(['smartphone', 'tablet', 'other']).default('smartphone'),
    })
  ),
  async (req, res, next) => {
    try {
      const slug = `${req.body.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-repair-${Date.now().toString().slice(-4)}`;
      const { rows } = await pool.query(
        `INSERT INTO device_models (brand_id, name, slug, device_type)
         VALUES ($1,$2,$3,$4) RETURNING *`,
        [req.body.brandId, req.body.name, slug, req.body.deviceType]
      );
      return sendSuccess(res, rows[0], 201);
    } catch (err) {
      return next(err);
    }
  }
);

adminRouter.post(
  '/repair-issues',
  requireRole('super_admin', 'repair_manager'),
  validateBody(
    z.object({
      name: z.string().min(2).max(120).trim(),
      description: z.string().max(300).trim().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const slug = req.body.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const { rows } = await pool.query(
        'INSERT INTO repair_issues (name, slug, description) VALUES ($1,$2,$3) RETURNING *',
        [req.body.name, slug, req.body.description ?? null]
      );
      return sendSuccess(res, rows[0], 201);
    } catch (err) {
      return next(err);
    }
  }
);

adminRouter.post(
  '/repair-prices',
  requireRole('super_admin', 'repair_manager'),
  validateBody(
    z.object({
      deviceModelId: z.string().uuid(),
      repairIssueId: z.string().uuid(),
      partsCost: z.number().nonnegative(),
      laborCost: z.number().nonnegative(),
      serviceFee: z.number().nonnegative().default(0),
      estimatedHours: z.number().int().positive().default(24),
      warrantyDays: z.number().int().min(0).default(90),
    })
  ),
  async (req, res, next) => {
    try {
      const b = req.body;
      const { rows } = await pool.query(
        `INSERT INTO repair_prices
         (device_model_id, repair_issue_id, parts_cost, labor_cost, service_fee, estimated_hours, warranty_days)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (device_model_id, repair_issue_id)
         DO UPDATE SET parts_cost = EXCLUDED.parts_cost, labor_cost = EXCLUDED.labor_cost,
                       service_fee = EXCLUDED.service_fee, estimated_hours = EXCLUDED.estimated_hours,
                       warranty_days = EXCLUDED.warranty_days, updated_at = NOW()
         RETURNING *`,
        [
          b.deviceModelId,
          b.repairIssueId,
          b.partsCost.toFixed(2),
          b.laborCost.toFixed(2),
          b.serviceFee.toFixed(2),
          b.estimatedHours,
          b.warrantyDays,
        ]
      );
      return sendSuccess(res, rows[0], 201);
    } catch (err) {
      return next(err);
    }
  }
);

// 7. Technicians, Staff, Customers & Appointments
adminRouter.get('/technicians', async (_req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT t.id, t.specialization, t.is_available, t.max_daily_tickets,
             u.id AS user_id, u.first_name, u.last_name, u.email, u.phone,
             COUNT(rt.id) FILTER (WHERE rt.status NOT IN ('completed','cancelled'))::int AS active_tickets
      FROM technicians t
      JOIN users u ON u.id = t.user_id
      LEFT JOIN repair_tickets rt ON rt.assigned_technician_id = t.id
      GROUP BY t.id, u.id
      ORDER BY u.first_name ASC
    `);
    return sendSuccess(res, rows);
  } catch (err) {
    return next(err);
  }
});

adminRouter.get('/appointments', async (_req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT ra.*, rt.ticket_number, rt.customer_name, rt.customer_phone, rt.status AS ticket_status,
             dm.name AS device_model
      FROM repair_appointments ra
      JOIN repair_tickets rt ON rt.id = ra.repair_ticket_id
      JOIN device_models dm ON dm.id = rt.device_model_id
      ORDER BY ra.appointment_date ASC, ra.time_slot ASC
      LIMIT 100
    `);
    return sendSuccess(res, rows);
  } catch (err) {
    return next(err);
  }
});

adminRouter.patch(
  '/appointments/:id',
  requireRole('super_admin', 'repair_manager', 'customer_support'),
  validateBody(
    z.object({
      status: z.enum(['scheduled', 'confirmed', 'rescheduled', 'cancelled', 'completed']),
      appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      timeSlot: z.string().min(3).max(40).optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const b = req.body;
      await pool.query(
        `UPDATE repair_appointments
         SET status = $1,
             appointment_date = COALESCE($2::date, appointment_date),
             time_slot = COALESCE($3, time_slot),
             updated_at = NOW()
         WHERE id = $4`,
        [b.status, b.appointmentDate ?? null, b.timeSlot ?? null, req.params.id]
      );
      return sendSuccess(res, { updated: true });
    } catch (err) {
      return next(err);
    }
  }
);

adminRouter.get('/staff', requireRole('super_admin'), async (_req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT u.id, u.email, u.first_name, u.last_name, u.is_active, u.last_login_at,
             ARRAY_AGG(r.name) AS roles
      FROM users u
      JOIN user_roles ur ON ur.user_id = u.id
      JOIN roles r ON r.id = ur.role_id
      WHERE r.name <> 'customer' AND u.deleted_at IS NULL
      GROUP BY u.id
      ORDER BY u.created_at DESC
    `);
    return sendSuccess(res, rows);
  } catch (err) {
    return next(err);
  }
});

adminRouter.post(
  '/staff',
  requireRole('super_admin'),
  validateBody(
    z.object({
      email: z.string().email(),
      password: z.string().min(8),
      firstName: z.string().min(1),
      lastName: z.string().min(1),
      role: z.enum(['super_admin', 'store_manager', 'repair_manager', 'technician', 'customer_support']),
      specialization: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const b = req.body;
      const hash = await argon2.hash(b.password, { type: argon2.argon2id });
      const created = await withTransaction(async (client) => {
        const uRes = await client.query<{ id: string }>(
          `INSERT INTO users (email, password_hash, first_name, last_name, email_verified)
           VALUES ($1,$2,$3,$4,TRUE) RETURNING id`,
          [b.email.toLowerCase(), hash, b.firstName, b.lastName]
        );
        const userId = uRes.rows[0].id;
        await client.query(
          `INSERT INTO user_roles (user_id, role_id) SELECT $1, id FROM roles WHERE name = $2`,
          [userId, b.role]
        );
        if (b.role === 'technician') {
          await client.query(
            'INSERT INTO technicians (user_id, specialization) VALUES ($1, $2)',
            [userId, b.specialization || 'General Mobile Repair']
          );
        }
        return { userId };
      });
      return sendSuccess(res, created, 201);
    } catch (err) {
      return next(err);
    }
  }
);

adminRouter.patch(
  '/staff/:id/status',
  requireRole('super_admin'),
  validateBody(z.object({ isActive: z.boolean() })),
  async (req, res, next) => {
    try {
      if (req.params.id === req.user!.id && !req.body.isActive) {
        throw new AppError(400, 'CANNOT_DEACTIVATE_SELF', 'Super Admin cannot deactivate their own account');
      }
      await pool.query('UPDATE users SET is_active = $1, updated_at = NOW() WHERE id = $2', [
        req.body.isActive,
        req.params.id,
      ]);
      return sendSuccess(res, { updated: true });
    } catch (err) {
      return next(err);
    }
  }
);

adminRouter.patch(
  '/technicians/:id/availability',
  requireRole('super_admin', 'repair_manager'),
  validateBody(z.object({ isAvailable: z.boolean() })),
  async (req, res, next) => {
    try {
      await pool.query('UPDATE technicians SET is_available = $1 WHERE id = $2', [
        req.body.isAvailable,
        req.params.id,
      ]);
      return sendSuccess(res, { updated: true });
    } catch (err) {
      return next(err);
    }
  }
);

adminRouter.get('/customers', requireRole('super_admin', 'customer_support', 'store_manager'), async (_req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT u.id, u.email, u.first_name, u.last_name, u.phone, u.is_active, u.created_at,
             (SELECT COUNT(*)::int FROM orders o WHERE o.user_id = u.id) AS orders_count,
             (SELECT COUNT(*)::int FROM repair_tickets rt WHERE rt.user_id = u.id) AS repairs_count
      FROM users u
      JOIN user_roles ur ON ur.user_id = u.id
      JOIN roles r ON r.id = ur.role_id
      WHERE r.name = 'customer' AND u.deleted_at IS NULL
      ORDER BY u.created_at DESC
      LIMIT 100
    `);
    return sendSuccess(res, rows);
  } catch (err) {
    return next(err);
  }
});

adminRouter.patch(
  '/customers/:id/status',
  requireRole('super_admin'),
  validateBody(z.object({ isActive: z.boolean() })),
  async (req, res, next) => {
    try {
      await pool.query('UPDATE users SET is_active = $1, updated_at = NOW() WHERE id = $2', [
        req.body.isActive,
        req.params.id,
      ]);
      return sendSuccess(res, { updated: true });
    } catch (err) {
      return next(err);
    }
  }
);

// 8. Reports CSV Export & Business Settings
adminRouter.get('/reports/sales.csv', requireRole('super_admin', 'store_manager'), async (_req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT order_number, customer_email, status, subtotal, shipping_fee, total_amount, created_at
      FROM orders ORDER BY created_at DESC LIMIT 500
    `);
    const header = 'order_number,customer_email,status,subtotal,shipping_fee,total_amount,created_at\n';
    const csv =
      header +
      rows
        .map((r) =>
          [r.order_number, r.customer_email, r.status, r.subtotal, r.shipping_fee, r.total_amount, r.created_at.toISOString()].join(',')
        )
        .join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="sales-report.csv"');
    return res.send(csv);
  } catch (err) {
    return next(err);
  }
});

adminRouter.get('/settings', requireRole('super_admin'), async (_req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT key, value, updated_at FROM business_settings');
    return sendSuccess(res, rows);
  } catch (err) {
    return next(err);
  }
});

adminRouter.put(
  '/settings/:key',
  requireRole('super_admin'),
  validateBody(z.object({ value: z.record(z.unknown()) })),
  async (req, res, next) => {
    try {
      await pool.query(
        `INSERT INTO business_settings (key, value, updated_by, updated_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
        [req.params.key, JSON.stringify(req.body.value), req.user!.id]
      );
      return sendSuccess(res, { saved: true });
    } catch (err) {
      return next(err);
    }
  }
);
