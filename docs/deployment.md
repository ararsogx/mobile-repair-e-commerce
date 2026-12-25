# Deployment & Operations Guide

## 1. Prerequisites
- Node.js >= 20
- PostgreSQL 16
- Reverse proxy (Nginx / Caddy) with TLS termination for HTTPS in production

## 2. Database Setup & Migrations
```bash
# Create database
createdb mobile_commerce

# Run SQL migrations
npm run migrate:up

# (Development only) Seed demo catalog, repair pricing, and staff accounts
npm run seed
```

## 3. Production Build & Start
```bash
npm ci
npm run build
NODE_ENV=production node apps/api/dist/server.js
```
Serve `apps/storefront/dist` and `apps/admin/dist` via static CDN or Nginx with SPA fallback (`try_files $uri /index.html;`), proxying `/api/*` to the Node API on port `4000`.

## 4. Security Checklist
- Set `COOKIE_SECURE=true` and `NODE_ENV=production`.
- Use a unique 64+ character `SESSION_SECRET`.
- Configure `STOREFRONT_URL` and `ADMIN_URL` to exact HTTPS origins.
- Schedule automated daily `pg_dump` backups with off-site retention.
