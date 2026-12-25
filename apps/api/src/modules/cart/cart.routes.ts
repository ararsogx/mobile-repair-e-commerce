import { Router } from 'express';
import type { Request, Response } from 'express';
import { addToCartSchema, updateCartItemSchema } from '@mobile-commerce/shared';
import { pool } from '../../database/pool.js';
import { env } from '../../config/env.js';
import { generateOpaqueToken } from '../../utils/crypto.js';
import { AppError, sendSuccess } from '../../utils/errors.js';
import { validateBody } from '../../middleware/validate.js';

export const cartRouter = Router();
const GUEST_CART_COOKIE = 'mc_cart_guest';

export async function resolveOrCreateCartId(req: Request, res: Response): Promise<string> {
  if (req.user) {
    const existing = await pool.query<{ id: string }>('SELECT id FROM carts WHERE user_id = $1', [
      req.user.id,
    ]);
    if (existing.rows.length > 0) return existing.rows[0].id;

    const guestToken = req.cookies?.[GUEST_CART_COOKIE];
    if (guestToken) {
      const guestCart = await pool.query<{ id: string }>(
        'SELECT id FROM carts WHERE guest_token = $1 AND user_id IS NULL',
        [guestToken]
      );
      if (guestCart.rows.length > 0) {
        await pool.query('UPDATE carts SET user_id = $1, guest_token = NULL WHERE id = $2', [
          req.user.id,
          guestCart.rows[0].id,
        ]);
        return guestCart.rows[0].id;
      }
    }

    const created = await pool.query<{ id: string }>(
      'INSERT INTO carts (user_id) VALUES ($1) RETURNING id',
      [req.user.id]
    );
    return created.rows[0].id;
  }

  let guestToken = req.cookies?.[GUEST_CART_COOKIE];
  if (guestToken) {
    const existing = await pool.query<{ id: string }>(
      'SELECT id FROM carts WHERE guest_token = $1',
      [guestToken]
    );
    if (existing.rows.length > 0) return existing.rows[0].id;
  }

  guestToken = generateOpaqueToken(24);
  res.cookie(GUEST_CART_COOKIE, guestToken, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SECURE ? 'none' : 'lax',
    path: '/',
    maxAge: 30 * 24 * 3600 * 1000,
  });
  const created = await pool.query<{ id: string }>(
    'INSERT INTO carts (guest_token) VALUES ($1) RETURNING id',
    [guestToken]
  );
  return created.rows[0].id;
}

export async function buildCartSummary(cartId: string) {
  const { rows } = await pool.query<{
    id: string;
    variant_id: string;
    product_id: string;
    product_name: string;
    product_slug: string;
    sku: string;
    storage: string | null;
    color: string | null;
    condition: string;
    image_url: string | null;
    base_price: string;
    discounted_price: string | null;
    quantity: number;
    available_stock: number;
  }>(
    `SELECT ci.id, ci.variant_id, p.id AS product_id, p.name AS product_name, p.slug AS product_slug,
            pv.sku, pv.storage, pv.color, p.condition,
            (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC LIMIT 1) AS image_url,
            pv.price AS base_price, pv.discounted_price, ci.quantity,
            GREATEST(COALESCE(inv.quantity_on_hand, 0) - COALESCE(inv.quantity_reserved, 0), 0)::int AS available_stock
     FROM cart_items ci
     JOIN product_variants pv ON pv.id = ci.variant_id
     JOIN products p ON p.id = pv.product_id
     LEFT JOIN inventory inv ON inv.variant_id = pv.id
     WHERE ci.cart_id = $1 AND p.status = 'active' AND p.deleted_at IS NULL AND pv.is_active = TRUE
     ORDER BY ci.created_at ASC`,
    [cartId]
  );

  let subtotal = 0;
  let discountTotal = 0;
  let itemCount = 0;

  const items = rows.map((r) => {
    const base = Number(r.base_price);
    const effective = r.discounted_price !== null ? Number(r.discounted_price) : base;
    const lineTotal = Number((effective * r.quantity).toFixed(2));
    subtotal += lineTotal;
    if (effective < base) {
      discountTotal += Number(((base - effective) * r.quantity).toFixed(2));
    }
    itemCount += r.quantity;
    return {
      id: r.id,
      variantId: r.variant_id,
      productId: r.product_id,
      productName: r.product_name,
      productSlug: r.product_slug,
      sku: r.sku,
      storage: r.storage,
      color: r.color,
      condition: r.condition,
      imageUrl: r.image_url,
      unitPrice: effective,
      quantity: r.quantity,
      lineTotal,
      availableStock: r.available_stock,
    };
  });

  const estimatedShipping = subtotal === 0 ? 0 : subtotal >= 250 ? 0 : 12;
  const total = Number((subtotal + estimatedShipping).toFixed(2));

  return {
    id: cartId,
    items,
    subtotal: Number(subtotal.toFixed(2)),
    discountTotal: Number(discountTotal.toFixed(2)),
    estimatedShipping,
    total,
    itemCount,
  };
}

cartRouter.get('/', async (req, res, next) => {
  try {
    const cartId = await resolveOrCreateCartId(req, res);
    const summary = await buildCartSummary(cartId);
    return sendSuccess(res, summary);
  } catch (err) {
    return next(err);
  }
});

cartRouter.post('/items', validateBody(addToCartSchema), async (req, res, next) => {
  try {
    const { variantId, quantity } = req.body;
    const cartId = await resolveOrCreateCartId(req, res);

    const stockRes = await pool.query<{ available: number }>(
      `SELECT GREATEST(COALESCE(inv.quantity_on_hand, 0) - COALESCE(inv.quantity_reserved, 0), 0)::int AS available
       FROM product_variants pv
       JOIN products p ON p.id = pv.product_id
       LEFT JOIN inventory inv ON inv.variant_id = pv.id
       WHERE pv.id = $1 AND pv.is_active = TRUE AND p.status = 'active' AND p.deleted_at IS NULL`,
      [variantId]
    );
    if (stockRes.rows.length === 0) {
      throw new AppError(404, 'VARIANT_NOT_FOUND', 'Product variant not available');
    }
    const available = stockRes.rows[0].available;

    const existing = await pool.query<{ quantity: number }>(
      'SELECT quantity FROM cart_items WHERE cart_id = $1 AND variant_id = $2',
      [cartId, variantId]
    );
    const nextQty = (existing.rows[0]?.quantity ?? 0) + quantity;
    if (nextQty > available) {
      throw new AppError(400, 'INSUFFICIENT_STOCK', `Only ${available} unit(s) available in stock`);
    }

    await pool.query(
      `INSERT INTO cart_items (cart_id, variant_id, quantity)
       VALUES ($1, $2, $3)
       ON CONFLICT (cart_id, variant_id)
       DO UPDATE SET quantity = cart_items.quantity + EXCLUDED.quantity, updated_at = NOW()`,
      [cartId, variantId, quantity]
    );

    const summary = await buildCartSummary(cartId);
    return sendSuccess(res, summary, 201);
  } catch (err) {
    return next(err);
  }
});

cartRouter.patch('/items/:itemId', validateBody(updateCartItemSchema), async (req, res, next) => {
  try {
    const cartId = await resolveOrCreateCartId(req, res);
    const { quantity } = req.body;

    if (quantity === 0) {
      await pool.query('DELETE FROM cart_items WHERE id = $1 AND cart_id = $2', [
        req.params.itemId,
        cartId,
      ]);
      return sendSuccess(res, await buildCartSummary(cartId));
    }

    const itemRes = await pool.query<{ available: number }>(
      `SELECT GREATEST(COALESCE(inv.quantity_on_hand, 0) - COALESCE(inv.quantity_reserved, 0), 0)::int AS available
       FROM cart_items ci
       JOIN inventory inv ON inv.variant_id = ci.variant_id
       WHERE ci.id = $1 AND ci.cart_id = $2`,
      [req.params.itemId, cartId]
    );
    if (itemRes.rows.length === 0) {
      throw new AppError(404, 'CART_ITEM_NOT_FOUND', 'Cart item not found');
    }
    if (quantity > itemRes.rows[0].available) {
      throw new AppError(
        400,
        'INSUFFICIENT_STOCK',
        `Only ${itemRes.rows[0].available} unit(s) available`
      );
    }

    await pool.query(
      'UPDATE cart_items SET quantity = $1, updated_at = NOW() WHERE id = $2 AND cart_id = $3',
      [quantity, req.params.itemId, cartId]
    );
    return sendSuccess(res, await buildCartSummary(cartId));
  } catch (err) {
    return next(err);
  }
});

cartRouter.delete('/items/:itemId', async (req, res, next) => {
  try {
    const cartId = await resolveOrCreateCartId(req, res);
    await pool.query('DELETE FROM cart_items WHERE id = $1 AND cart_id = $2', [
      req.params.itemId,
      cartId,
    ]);
    return sendSuccess(res, await buildCartSummary(cartId));
  } catch (err) {
    return next(err);
  }
});
