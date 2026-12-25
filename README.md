# Mobile E-Commerce & Repair Management Platform

A production-oriented monorepo combining **Electronics E-Commerce** (smartphones, tablets, accessories) and **Device Repair & Maintenance Management** (dynamic quotations, appointment scheduling, technician workflow, customer approvals, and public tracking) on a unified PostgreSQL 16 + Express + React/Vite stack.

## Monorepo Structure

```
mobile-commerce-platform/
├── apps/
│   ├── storefront/   # Customer Storefront (React + TypeScript + Vite + Tailwind)
│   ├── admin/        # Admin & Technician Dashboard (React + TypeScript + Vite + Tailwind)
│   └── api/          # Central REST API (Node.js + Express + TypeScript + pg)
├── packages/
│   └── shared/       # Shared TypeScript types, enums & Zod validation schemas
├── database/
│   ├── migrations/   # Numbered SQL up/down migrations
│   └── seeds/        # Development-only demo data seeders
└── docs/             # Architecture, Database ER, API & Deployment documentation
```

## Quick Start

1. Copy `.env.example` to `.env` and configure `DATABASE_URL` and secrets.
2. Install dependencies: `npm install`
3. Run migrations: `npm run migrate:up`
4. Seed development data: `npm run seed`
5. Start applications:
   - API: `npm run dev:api` (http://localhost:4000)
   - Storefront: `npm run dev:storefront` (http://localhost:5173)
   - Admin: `npm run dev:admin` (http://localhost:5174)

## Documentation
- [System Architecture](docs/architecture.md)
- [Database Schema & ER Diagram](docs/database.md)
- [REST API Specification](docs/api.md)
- [Deployment Guide](docs/deployment.md)
