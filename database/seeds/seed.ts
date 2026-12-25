/**
 * DEVELOPMENT DEMO SEEDER
 * Populates roles, permissions, sample catalog products, device models,
 * repair issues, dynamic repair pricing, and demo staff/customer accounts.
 */
import argon2 from 'argon2';
import { pool, withTransaction } from '../../apps/api/src/database/pool.js';

async function seed() {
  await withTransaction(async (client) => {
    // 1. Roles
    const roles = [
      ['customer', 'Standard customer account'],
      ['super_admin', 'Full system administrator'],
      ['store_manager', 'Catalog, inventory, and order manager'],
      ['repair_manager', 'Repair operations and technician manager'],
      ['technician', 'Device repair technician'],
      ['customer_support', 'Order and customer support agent'],
    ];
    for (const [name, desc] of roles) {
      await client.query(
        'INSERT INTO roles (name, description) VALUES ($1, $2) ON CONFLICT (name) DO NOTHING',
        [name, desc]
      );
    }

    // 2. Demo Users (Admin, Technician, Customer)
    const adminPass = await argon2.hash('Admin1234!', { type: argon2.argon2id });
    const techPass = await argon2.hash('Tech1234!', { type: argon2.argon2id });
    const custPass = await argon2.hash('Customer1234!', { type: argon2.argon2id });

    async function upsertUser(email: string, hash: string, first: string, last: string, role: string) {
      const existing = await client.query<{ id: string }>(
        'SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND deleted_at IS NULL',
        [email]
      );
      if (existing.rows.length > 0) return existing.rows[0].id;
      const uRes = await client.query<{ id: string }>(
        `INSERT INTO users (email, password_hash, first_name, last_name, email_verified)
         VALUES ($1, $2, $3, $4, TRUE) RETURNING id`,
        [email, hash, first, last]
      );
      const userId = uRes.rows[0].id;
      await client.query(
        'INSERT INTO user_roles (user_id, role_id) SELECT $1, id FROM roles WHERE name = $2 ON CONFLICT DO NOTHING',
        [userId, role]
      );
      return userId;
    }

    await upsertUser('admin@nilepixel.et', adminPass, 'Alex', 'Morgan', 'super_admin');
    const techUserId = await upsertUser('tech@nilepixel.et', techPass, 'Jordan', 'Lee', 'technician');
    await upsertUser('customer@nilepixel.et', custPass, 'Sam', 'Taylor', 'customer');

    await client.query(
      `INSERT INTO technicians (user_id, specialization, is_available, max_daily_tickets)
       VALUES ($1, 'Apple & Samsung Micro-Soldering / Screen Specialist', TRUE, 8)
       ON CONFLICT (user_id) DO NOTHING`,
      [techUserId]
    );

    // 3. Brands
    const brandList = [
      ['Apple', 'apple'],
      ['Samsung', 'samsung'],
      ['Google', 'google'],
      ['Xiaomi', 'xiaomi'],
      ['Anker', 'anker'],
    ];
    const brandIds: Record<string, string> = {};
    for (const [name, slug] of brandList) {
      const res = await client.query<{ id: string }>(
        `INSERT INTO brands (name, slug, supports_products, supports_repairs)
         VALUES ($1, $2, TRUE, $3)
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [name, slug, slug !== 'anker']
      );
      brandIds[slug] = res.rows[0].id;
    }

    // 4. Categories
    const categoryList = [
      ['Smartphones', 'smartphones', 1],
      ['Tablets', 'tablets', 2],
      ['Accessories', 'accessories', 3],
      ['Chargers & Cables', 'chargers', 4],
      ['Audio & Earphones', 'earphones', 5],
      ['Cases & Protection', 'cases', 6],
    ];
    const catIds: Record<string, string> = {};
    for (const [name, slug, order] of categoryList) {
      const res = await client.query<{ id: string }>(
        `INSERT INTO categories (name, slug, sort_order)
         VALUES ($1, $2, $3)
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [name, slug, order]
      );
      catIds[slug] = res.rows[0].id;
    }

    // 5. Demo Products & Variants
    const products = [
      {
        name: 'iPhone 15 Pro',
        slug: 'iphone-15-pro',
        model: 'A2848',
        brand: 'apple',
        cat: 'smartphones',
        condition: 'new',
        featured: true,
        desc: 'Aerospace-grade titanium design with A17 Pro chip, ProMotion 120Hz OLED display, and 48MP main camera system.',
        image: 'https://images.unsplash.com/photo-1592750475338-74b7b21085ab?auto=format&fit=crop&w=800&q=80',
        variants: [
          { sku: 'APL-15P-128-TI', storage: '128GB', color: 'Natural Titanium', price: 999, discounted: 949, stock: 14 },
          { sku: 'APL-15P-256-BK', storage: '256GB', color: 'Black Titanium', price: 1099, discounted: null, stock: 9 },
        ],
      },
      {
        name: 'Samsung Galaxy S24 Ultra',
        slug: 'samsung-galaxy-s24-ultra',
        model: 'SM-S928B',
        brand: 'samsung',
        cat: 'smartphones',
        condition: 'new',
        featured: true,
        desc: '6.8-inch QHD+ Dynamic AMOLED 2X display, integrated S Pen, 200MP camera, and Snapdragon 8 Gen 3.',
        image: 'https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?auto=format&fit=crop&w=800&q=80',
        variants: [
          { sku: 'SAM-S24U-256-GR', storage: '256GB', color: 'Titanium Gray', price: 1199, discounted: 1099, stock: 11 },
          { sku: 'SAM-S24U-512-BK', storage: '512GB', color: 'Titanium Black', price: 1319, discounted: null, stock: 6 },
        ],
      },
      {
        name: 'Google Pixel 8 Pro (Certified Refurbished)',
        slug: 'google-pixel-8-pro-refurbished',
        model: 'GC3VE',
        brand: 'google',
        cat: 'smartphones',
        condition: 'refurbished',
        featured: true,
        desc: 'Professionally inspected and certified 40-point checked Pixel 8 Pro with 12-month store warranty.',
        image: 'https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=800&q=80',
        variants: [
          { sku: 'GOO-P8P-128-OB', storage: '128GB', color: 'Obsidian', price: 699, discounted: 589, stock: 8 },
        ],
      },
      {
        name: 'iPad Air M2 11-inch',
        slug: 'ipad-air-m2-11',
        model: 'A2902',
        brand: 'apple',
        cat: 'tablets',
        condition: 'new',
        featured: true,
        desc: 'Apple M2 chip performance in a thin, lightweight 11-inch Liquid Retina tablet.',
        image: 'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?auto=format&fit=crop&w=800&q=80',
        variants: [
          { sku: 'APL-IPAD-128-SG', storage: '128GB', color: 'Space Gray', price: 599, discounted: null, stock: 10 },
        ],
      },
      {
        name: 'Anker 65W GaN Prime USB-C Charger',
        slug: 'anker-65w-gan-charger',
        model: 'A2667',
        brand: 'anker',
        cat: 'chargers',
        condition: 'new',
        featured: false,
        desc: 'Compact 3-port GaN fast charger supporting USB-C Power Delivery for laptops, tablets, and phones.',
        image: 'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=800&q=80',
        variants: [
          { sku: 'ANK-65W-BK', storage: null, color: 'Matte Black', price: 49, discounted: 39, stock: 32 },
        ],
      },
    ];

    for (const p of products) {
      const pRes = await client.query<{ id: string }>(
        `INSERT INTO products (brand_id, category_id, name, slug, model, description, condition, warranty_months, is_featured, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,12,$8,'active')
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [brandIds[p.brand], catIds[p.cat], p.name, p.slug, p.model, p.desc, p.condition, p.featured]
      );
      const pid = pRes.rows[0].id;

      await client.query('DELETE FROM product_images WHERE product_id = $1', [pid]);
      await client.query(
        'INSERT INTO product_images (product_id, url, alt_text, is_primary) VALUES ($1,$2,$3,TRUE)',
        [pid, p.image, p.name]
      );

      for (const v of p.variants) {
        const vRes = await client.query<{ id: string }>(
          `INSERT INTO product_variants (product_id, sku, storage, color, price, discounted_price)
           VALUES ($1,$2,$3,$4,$5,$6)
           ON CONFLICT (sku) DO UPDATE SET price = EXCLUDED.price
           RETURNING id`,
          [pid, v.sku, v.storage, v.color, v.price.toFixed(2), v.discounted ? v.discounted.toFixed(2) : null]
        );
        await client.query(
          `INSERT INTO inventory (variant_id, quantity_on_hand, low_stock_threshold)
           VALUES ($1, $2, 5)
           ON CONFLICT (variant_id) DO NOTHING`,
          [vRes.rows[0].id, v.stock]
        );
      }
    }

    // 6. Device Models & Repair Issues + Pricing
    const models = [
      ['apple', 'iPhone 15 Pro', 'iphone-15-pro-repair', 'smartphone'],
      ['apple', 'iPhone 14', 'iphone-14-repair', 'smartphone'],
      ['samsung', 'Galaxy S24 Ultra', 'galaxy-s24-ultra-repair', 'smartphone'],
      ['google', 'Pixel 8 Pro', 'pixel-8-pro-repair', 'smartphone'],
      ['xiaomi', 'Redmi Note 13 Pro', 'redmi-note-13-pro-repair', 'smartphone'],
    ];
    const modelIds: string[] = [];
    for (const [bSlug, name, slug, type] of models) {
      const mRes = await client.query<{ id: string }>(
        `INSERT INTO device_models (brand_id, name, slug, device_type)
         VALUES ($1,$2,$3,$4)
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [brandIds[bSlug], name, slug, type]
      );
      modelIds.push(mRes.rows[0].id);
    }

    const issues = [
      ['Screen Replacement', 'screen-replacement', 'OEM-grade OLED/LCD assembly replacement'],
      ['Battery Replacement', 'battery-replacement', 'High-capacity zero-cycle battery replacement'],
      ['Charging Port Repair', 'charging-port', 'USB-C / Lightning port cleaning or replacement'],
      ['Water Damage Diagnostics', 'water-damage', 'Ultrasonic board cleaning and liquid diagnostics'],
      ['Camera Glass & Module', 'camera-repair', 'Rear or front camera module and lens repair'],
    ];
    const issueIds: Array<{ id: string; slug: string }> = [];
    for (const [name, slug, desc] of issues) {
      const iRes = await client.query<{ id: string }>(
        `INSERT INTO repair_issues (name, slug, description)
         VALUES ($1,$2,$3)
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [name, slug, desc]
      );
      issueIds.push({ id: iRes.rows[0].id, slug });
    }

    const basePricing: Record<string, [number, number, number]> = {
      'screen-replacement': [140, 60, 4],
      'battery-replacement': [45, 35, 2],
      'charging-port': [35, 45, 3],
      'water-damage': [25, 65, 24],
      'camera-repair': [85, 45, 4],
    };

    for (const mId of modelIds) {
      for (const issue of issueIds) {
        const [parts, labor, hours] = basePricing[issue.slug];
        await client.query(
          `INSERT INTO repair_prices (device_model_id, repair_issue_id, parts_cost, labor_cost, service_fee, estimated_hours, warranty_days)
           VALUES ($1,$2,$3,$4,10.00,$5,90)
           ON CONFLICT (device_model_id, repair_issue_id) DO NOTHING`,
          [mId, issue.id, parts.toFixed(2), labor.toFixed(2), hours]
        );
      }
    }

    // 7. Business Settings Placeholder
    await client.query(
      `INSERT INTO business_settings (key, value)
       VALUES ('branding', $1::jsonb)
       ON CONFLICT (key) DO NOTHING`,
      [
        JSON.stringify({
          companyName: 'NilePixel Mobile Repair',
          supportEmail: 'support@nilepixel.et',
          currency: 'ETB',
          paymentProvider: 'telebirr_manual',
        }),
      ]
    );
  });

  console.log('[seed] Development demo data seeded successfully.');
}

seed()
  .then(() => pool.end())
  .catch((err) => {
    console.error('[seed] Failed:', err);
    process.exit(1);
  });
