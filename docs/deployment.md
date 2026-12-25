# Deployment & Operations Guide (Vercel + Render/Railway)

## 1. Deploy Backend API & PostgreSQL 16 (Render Blueprint)
1. Push your repository to GitHub (already done).
2. In **Render Dashboard**, click **New + → Blueprint** and select `ararsogx/mobile-repair-e-commerce`.
3. Render automatically reads `render.yaml`, creates `nilepixel-postgres` (PostgreSQL 16) and `nilepixel-api`, runs migrations on startup (`npm --workspace=apps/api run migrate:up`), and exposes `/api/v1/health`.
4. Note your live API URL (e.g., `https://nilepixel-api.onrender.com`).

*(If using **Railway** instead of Render: add a PostgreSQL 16 service, add a Node service from GitHub with build command `npm install && npm --workspace=packages/shared run build && npm --workspace=apps/api run build` and start command `npm --workspace=apps/api run migrate:up && npm --workspace=apps/api run start`.)*

## 2. Deploy Customer Storefront (Vercel)
1. In **Vercel**, click **Add New → Project** and import `ararsogx/mobile-repair-e-commerce`.
2. Set **Root Directory** to `apps/storefront`.
3. Add Environment Variable:
   - `VITE_API_BASE_URL` = `https://<your-api-domain>/api/v1`
4. Deploy. `apps/storefront/vercel.json` handles SPA routing automatically.

## 3. Deploy Admin & Technician Console (Vercel)
1. In **Vercel**, import `ararsogx/mobile-repair-e-commerce` a second time.
2. Set **Root Directory** to `apps/admin`.
3. Add Environment Variable:
   - `VITE_API_BASE_URL` = `https://<your-api-domain>/api/v1`
4. Deploy. `apps/admin/vercel.json` handles SPA routing automatically.

## 4. Connect CORS & Seed Initial Data
1. In Render/Railway environment variables for `nilepixel-api`, set:
   - `STOREFRONT_URL` = `https://<your-storefront>.vercel.app`
   - `ADMIN_URL` = `https://<your-admin>.vercel.app`
   - `COOKIE_SECURE` = `true`
   - `TELEBIRR_MANUAL_PHONE` & `CBE_ACCOUNT_NUMBER`
2. To seed initial roles, demo products, and repair pricing into production/staging DB (run once from Render Shell or locally pointing `DATABASE_URL` to the cloud DB):
   ```bash
   npm run seed
   ```
   *(Change the seeded `admin@nilepixel.et` password immediately after first login.)*
