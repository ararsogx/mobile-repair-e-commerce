import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../../database/pool.js';
import { requireAuth } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { createCloudinaryUploadSignature } from '../../integrations/cloudinary.js';
import { AppError, sendSuccess } from '../../utils/errors.js';

export const uploadsRouter = Router();

uploadsRouter.post(
  '/signature',
  requireAuth,
  validateBody(
    z.object({
      folder: z.enum(['products', 'repairs', 'brands']).default('repairs'),
    })
  ),
  (req, res) => {
    const result = createCloudinaryUploadSignature(`mobile-commerce/${req.body.folder}`);
    return sendSuccess(res, result);
  }
);

uploadsRouter.post(
  '/receipt-signature',
  validateBody(
    z.object({
      orderNumber: z.string().min(5).max(40).trim(),
      customerEmail: z.string().email().transform((v) => v.toLowerCase().trim()),
    })
  ),
  async (req, res, next) => {
    try {
      const { orderNumber, customerEmail } = req.body;
      const { rows } = await pool.query(
        `SELECT id FROM orders WHERE order_number = $1 AND LOWER(customer_email) = $2 AND status = 'awaiting_payment'`,
        [orderNumber, customerEmail]
      );
      if (rows.length === 0) {
        throw new AppError(404, 'ORDER_NOT_FOUND', 'Awaiting-payment order not found');
      }
      const result = createCloudinaryUploadSignature('mobile-commerce/receipts');
      return sendSuccess(res, result);
    } catch (err) {
      return next(err);
    }
  }
);
