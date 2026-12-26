# NilePixel Mobile Repair — E-Commerce & Repair Platform

A production-grade platform organized into three **standalone** folders:

```
mobile-commerce-platform/
├── client/     # Customer Storefront (React + TypeScript + Vite + Tailwind)
├── admin/      # Admin & Technician Dashboard (React + TypeScript + Vite + Tailwind)
├── backend/    # Central REST API + PostgreSQL 16 migrations & seeds
└── docs/       # Architecture, Database ER, API & Deployment documentation
```

Each folder (`client/`, `admin/`, `backend/`) is self-contained and can be run, built, or deployed independently.

## Quick Start

1. Copy `.env.example` to `.env` (and `backend/.env`) and configure `DATABASE_URL` and secrets.
2. Install dependencies: `npm install`
3. Run migrations: `npm run migrate:up`
4. Seed development data: `npm run seed`
5. Start applications:
   - Backend API: `npm run dev:backend` (http://localhost:4000)
   - Client Storefront: `npm run dev:client` (http://localhost:5173)
   - Admin Console: `npm run dev:admin` (http://localhost:5174)
