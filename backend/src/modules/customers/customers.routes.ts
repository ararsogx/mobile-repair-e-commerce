import { Router } from 'express';
import { z } from 'zod';
import argon2 from 'argon2';
import { pool } from '../../database/pool.js';
import { requireAuth } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { AppError, sendSuccess } from '../../utils/errors.js';

export const customersRouter = Router();

customersRouter.use(requireAuth);

customersRouter.get('/overview', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const [ordersRes, repairsRes, notifRes] = await Promise.all([
      pool.query(
        `SELECT id, order_number, status, total_amount, created_at
         FROM orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 5`,
        [userId]
      ),
      pool.query(
        `SELECT rt.id, rt.ticket_number, rt.status, rt.initial_estimate_total, rt.approved_total,
                rt.created_at, dm.name AS device_model, b.name AS brand_name
         FROM repair_tickets rt
         JOIN device_models dm ON dm.id = rt.device_model_id
         JOIN brands b ON b.id = dm.brand_id
         WHERE rt.user_id = $1 ORDER BY rt.created_at DESC LIMIT 5`,
        [userId]
      ),
      pool.query(
        `SELECT id, subject, body, status, created_at
         FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 10`,
        [userId]
      ),
    ]);

    return sendSuccess(res, {
      recentOrders: ordersRes.rows,
      activeRepairs: repairsRes.rows,
      notifications: notifRes.rows,
    });
  } catch (err) {
    return next(err);
  }
});

customersRouter.patch(
  '/profile',
  validateBody(
    z.object({
      firstName: z.string().min(1).max(100).trim(),
      lastName: z.string().min(1).max(100).trim(),
      phone: z.string().max(30).trim().optional().nullable(),
    })
  ),
  async (req, res, next) => {
    try {
      const { firstName, lastName, phone } = req.body;
      const { rows } = await pool.query(
        `UPDATE users SET first_name = $1, last_name = $2, phone = $3, updated_at = NOW()
         WHERE id = $4
         RETURNING id, email, first_name AS "firstName", last_name AS "lastName", phone`,
        [firstName, lastName, phone ?? null, req.user!.id]
      );
      return sendSuccess(res, rows[0]);
    } catch (err) {
      return next(err);
    }
  }
);

customersRouter.post(
  '/change-password',
  validateBody(
    z.object({
      currentPassword: z.string().min(1),
      newPassword: z.string().min(8).max(128),
    })
  ),
  async (req, res, next) => {
    try {
      const { rows } = await pool.query<{ password_hash: string }>(
        'SELECT password_hash FROM users WHERE id = $1',
        [req.user!.id]
      );
      if (rows.length === 0) throw new AppError(404, 'NOT_FOUND', 'User not found');
      const ok = await argon2.verify(rows[0].password_hash, req.body.currentPassword);
      if (!ok) throw new AppError(400, 'INVALID_PASSWORD', 'Current password is incorrect');

      const nextHash = await argon2.hash(req.body.newPassword, { type: argon2.argon2id });
      await pool.query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [
        nextHash,
        req.user!.id,
      ]);
      return sendSuccess(res, { updated: true });
    } catch (err) {
      return next(err);
    }
  }
);

customersRouter.get('/addresses', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM customer_addresses WHERE user_id = $1 ORDER BY is_default DESC, created_at DESC',
      [req.user!.id]
    );
    return sendSuccess(res, rows);
  } catch (err) {
    return next(err);
  }
});

customersRouter.post(
  '/addresses',
  validateBody(
    z.object({
      label: z.string().min(1).max(60).trim(),
      recipientName: z.string().min(2).max(150).trim(),
      phone: z.string().min(6).max(30).trim(),
      line1: z.string().min(3).max(200).trim(),
      line2: z.string().max(200).trim().optional(),
      city: z.string().min(2).max(100).trim(),
      state: z.string().max(100).trim().optional(),
      postalCode: z.string().max(30).trim().optional(),
      country: z.string().min(2).max(100).trim(),
      isDefault: z.boolean().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const b = req.body;
      if (b.isDefault) {
        await pool.query('UPDATE customer_addresses SET is_default = FALSE WHERE user_id = $1', [
          req.user!.id,
        ]);
      }
      const { rows } = await pool.query(
        `INSERT INTO customer_addresses
         (user_id, label, recipient_name, phone, line1, line2, city, state, postal_code, country, is_default)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         RETURNING *`,
        [
          req.user!.id,
          b.label,
          b.recipientName,
          b.phone,
          b.line1,
          b.line2 ?? null,
          b.city,
          b.state ?? null,
          b.postalCode ?? null,
          b.country,
          Boolean(b.isDefault),
        ]
      );
      return sendSuccess(res, rows[0], 201);
    } catch (err) {
      return next(err);
    }
  }
);

customersRouter.delete('/addresses/:id', async (req, res, next) => {
  try {
    await pool.query('DELETE FROM customer_addresses WHERE id = $1 AND user_id = $2', [
      req.params.id,
      req.user!.id,
    ]);
    return sendSuccess(res, { deleted: true });
  } catch (err) {
    return next(err);
  }
});
