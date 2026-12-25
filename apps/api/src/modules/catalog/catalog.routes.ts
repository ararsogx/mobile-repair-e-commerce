import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../../database/pool.js';
import { AppError, sendSuccess } from '../../utils/errors.js';
import { validateBody } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';

export const catalogRouter = Router();

catalogRouter.get('/categories', async (_req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, parent_id, name, slug, description, image_url, sort_order
       FROM categories WHERE is_active = TRUE ORDER BY sort_order ASC, name ASC`
    );
    return sendSuccess(res, rows);
  } catch (err) {
    return next(err);
  }
});

catalogRouter.get('/brands', async (req, res, next) => {
  try {
    const purpose = req.query.purpose as string | undefined;
    const where: string[] = ['deleted_at IS NULL', 'is_active = TRUE'];
    if (purpose === 'products') where.push('supports_products = TRUE');
    if (purpose === 'repairs') where.push('supports_repairs = TRUE');

    const { rows } = await pool.query(
      `SELECT id, name, slug, logo_url, supports_products, supports_repairs
       FROM brands WHERE ${where.join(' AND ')} ORDER BY name ASC`
    );
    return sendSuccess(res, rows);
  } catch (err) {
    return next(err);
  }
});

catalogRouter.get('/products', async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(48, Math.max(1, Number(req.query.limit) || 12));
    const offset = (page - 1) * limit;

    const conditions: string[] = ["p.status = 'active'", 'p.deleted_at IS NULL'];
    const params: unknown[] = [];

    if (req.query.q && typeof req.query.q === 'string' && req.query.q.trim()) {
      params.push(`%${req.query.q.trim()}%`);
      conditions.push(`(p.name ILIKE $${params.length} OR p.model ILIKE $${params.length} OR b.name ILIKE $${params.length})`);
    }
    if (req.query.category && typeof req.query.category === 'string') {
      params.push(req.query.category);
      conditions.push(`c.slug = $${params.length}`);
    }
    if (req.query.brand && typeof req.query.brand === 'string') {
      params.push(req.query.brand);
      conditions.push(`b.slug = $${params.length}`);
    }
    if (req.query.condition && typeof req.query.condition === 'string') {
      params.push(req.query.condition);
      conditions.push(`p.condition = $${params.length}`);
    }
    if (req.query.featured === 'true') {
      conditions.push('p.is_featured = TRUE');
    }
    if (req.query.inStock === 'true') {
      conditions.push(
        `EXISTS (SELECT 1 FROM product_variants pv JOIN inventory inv ON inv.variant_id = pv.id WHERE pv.product_id = p.id AND pv.is_active = TRUE AND (inv.quantity_on_hand - inv.quantity_reserved) > 0)`
      );
    }
    if (req.query.storage && typeof req.query.storage === 'string') {
      params.push(req.query.storage);
      conditions.push(
        `EXISTS (SELECT 1 FROM product_variants pv WHERE pv.product_id = p.id AND pv.storage = $${params.length})`
      );
    }
    if (req.query.minPrice && !Number.isNaN(Number(req.query.minPrice))) {
      params.push(Number(req.query.minPrice));
      conditions.push(
        `EXISTS (SELECT 1 FROM product_variants pv WHERE pv.product_id = p.id AND COALESCE(pv.discounted_price, pv.price) >= $${params.length})`
      );
    }
    if (req.query.maxPrice && !Number.isNaN(Number(req.query.maxPrice))) {
      params.push(Number(req.query.maxPrice));
      conditions.push(
        `EXISTS (SELECT 1 FROM product_variants pv WHERE pv.product_id = p.id AND COALESCE(pv.discounted_price, pv.price) <= $${params.length})`
      );
    }

    const sortMap: Record<string, string> = {
      price_asc: 'min_effective_price ASC',
      price_desc: 'min_effective_price DESC',
      popularity: 'p.popularity_score DESC, p.created_at DESC',
      newest: 'p.created_at DESC',
    };
    const orderBy = sortMap[String(req.query.sort || 'newest')] || 'p.created_at DESC';

    const whereSql = conditions.join(' AND ');

    const countRes = await pool.query<{ total: string }>(
      `SELECT COUNT(DISTINCT p.id) AS total
       FROM products p
       JOIN brands b ON b.id = p.brand_id
       JOIN categories c ON c.id = p.category_id
       WHERE ${whereSql}`,
      params
    );
    const total = Number(countRes.rows[0]?.total || 0);

    params.push(limit, offset);
    const { rows } = await pool.query(
      `SELECT
         p.id, p.name, p.slug, p.model, p.condition, p.warranty_months, p.is_featured, p.created_at,
         b.name AS brand_name, b.slug AS brand_slug,
         c.name AS category_name, c.slug AS category_slug,
         (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC LIMIT 1) AS primary_image,
         COALESCE(MIN(COALESCE(pv.discounted_price, pv.price)), 0)::numeric(12,2) AS min_effective_price,
         COALESCE(MIN(pv.price), 0)::numeric(12,2) AS min_price,
         BOOL_OR(pv.discounted_price IS NOT NULL AND pv.discounted_price < pv.price) AS has_discount,
         COALESCE(SUM(GREATEST(inv.quantity_on_hand - inv.quantity_reserved, 0)), 0)::int AS total_stock
       FROM products p
       JOIN brands b ON b.id = p.brand_id
       JOIN categories c ON c.id = p.category_id
       LEFT JOIN product_variants pv ON pv.product_id = p.id AND pv.is_active = TRUE
       LEFT JOIN inventory inv ON inv.variant_id = pv.id
       WHERE ${whereSql}
       GROUP BY p.id, b.name, b.slug, c.name, c.slug
       ORDER BY ${orderBy}
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    return sendSuccess(res, rows, 200, {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (err) {
    return next(err);
  }
});

catalogRouter.get('/products/:slug', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT p.*, b.name AS brand_name, b.slug AS brand_slug,
              c.name AS category_name, c.slug AS category_slug
       FROM products p
       JOIN brands b ON b.id = p.brand_id
       JOIN categories c ON c.id = p.category_id
       WHERE p.slug = $1 AND p.status = 'active' AND p.deleted_at IS NULL`,
      [req.params.slug]
    );
    if (rows.length === 0) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    }
    const product = rows[0];

    const [variantsRes, imagesRes, reviewsRes, relatedRes] = await Promise.all([
      pool.query(
        `SELECT pv.id, pv.sku, pv.storage, pv.color, pv.price, pv.discounted_price,
                GREATEST(COALESCE(inv.quantity_on_hand, 0) - COALESCE(inv.quantity_reserved, 0), 0)::int AS available_stock
         FROM product_variants pv
         LEFT JOIN inventory inv ON inv.variant_id = pv.id
         WHERE pv.product_id = $1 AND pv.is_active = TRUE
         ORDER BY pv.price ASC`,
        [product.id]
      ),
      pool.query(
        'SELECT id, url, alt_text, is_primary FROM product_images WHERE product_id = $1 ORDER BY is_primary DESC, sort_order ASC',
        [product.id]
      ),
      pool.query(
        `SELECT r.id, r.rating, r.title, r.comment, r.is_verified_purchase, r.created_at,
                u.first_name || ' ' || LEFT(u.last_name, 1) || '.' AS author_name
         FROM reviews r JOIN users u ON u.id = r.user_id
         WHERE r.product_id = $1 ORDER BY r.created_at DESC LIMIT 20`,
        [product.id]
      ),
      pool.query(
        `SELECT p.id, p.name, p.slug, p.condition, b.name AS brand_name,
                (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC LIMIT 1) AS primary_image,
                COALESCE(MIN(COALESCE(pv.discounted_price, pv.price)), 0)::numeric(12,2) AS min_effective_price
         FROM products p
         JOIN brands b ON b.id = p.brand_id
         LEFT JOIN product_variants pv ON pv.product_id = p.id AND pv.is_active = TRUE
         WHERE p.category_id = $1 AND p.id <> $2 AND p.status = 'active' AND p.deleted_at IS NULL
         GROUP BY p.id, b.name
         ORDER BY p.popularity_score DESC LIMIT 4`,
        [product.category_id, product.id]
      ),
    ]);

    return sendSuccess(res, {
      ...product,
      variants: variantsRes.rows,
      images: imagesRes.rows,
      reviews: reviewsRes.rows,
      relatedProducts: relatedRes.rows,
    });
  } catch (err) {
    return next(err);
  }
});

catalogRouter.post(
  '/products/:id/reviews',
  requireAuth,
  validateBody(
    z.object({
      rating: z.number().int().min(1).max(5),
      title: z.string().max(150).trim().optional(),
      comment: z.string().min(5).max(1500).trim(),
    })
  ),
  async (req, res, next) => {
    try {
      const productId = req.params.id;
      const purchased = await pool.query(
        `SELECT 1 FROM orders o
         JOIN order_items oi ON oi.order_id = o.id
         JOIN product_variants pv ON pv.id = oi.variant_id
         WHERE o.user_id = $1 AND pv.product_id = $2 AND o.status IN ('paid','processing','shipped','delivered')
         LIMIT 1`,
        [req.user!.id, productId]
      );

      const { rows } = await pool.query(
        `INSERT INTO reviews (product_id, user_id, rating, title, comment, is_verified_purchase)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (product_id, user_id)
         DO UPDATE SET rating = EXCLUDED.rating, title = EXCLUDED.title, comment = EXCLUDED.comment
         RETURNING *`,
        [
          productId,
          req.user!.id,
          req.body.rating,
          req.body.title ?? null,
          req.body.comment,
          purchased.rows.length > 0,
        ]
      );
      return sendSuccess(res, rows[0], 201);
    } catch (err) {
      return next(err);
    }
  }
);

catalogRouter.post(
  '/newsletter/subscribe',
  validateBody(z.object({ email: z.string().email().transform((v) => v.toLowerCase().trim()) })),
  async (req, res, next) => {
    try {
      await pool.query(
        'INSERT INTO newsletter_subscribers (email) VALUES ($1) ON CONFLICT (email) DO NOTHING',
        [req.body.email]
      );
      return sendSuccess(res, { subscribed: true }, 201);
    } catch (err) {
      return next(err);
    }
  }
);

catalogRouter.get('/settings/branding', async (_req, res, next) => {
  try {
    const { rows } = await pool.query<{ value: Record<string, unknown> }>(
      "SELECT value FROM business_settings WHERE key = 'branding'"
    );
    return sendSuccess(res, rows[0]?.value ?? {});
  } catch (err) {
    return next(err);
  }
});
