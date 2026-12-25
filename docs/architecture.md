# System Architecture — Mobile E-Commerce & Repair Management Platform

## 1. Architectural Overview

The platform is structured as a **modular monolith** inside an npm-workspaces monorepo, separating two independent React + TypeScript + Vite frontends from a single centralized Node.js + Express + TypeScript REST API backed by PostgreSQL 16.

```
┌──────────────────────────┐     ┌──────────────────────────┐
│   Application A          │     │   Application B          │
│   Customer Storefront    │     │   Admin Dashboard        │
│   React + Vite + TS      │     │   React + Vite + TS      │
│   Port: 5173             │     │   Port: 5174             │
└────────────┬─────────────┘     └────────────┬─────────────┘
             │ HTTPS / REST + HttpOnly Cookies │
             └───────────────┬─────────────────┘
                             ▼
             ┌───────────────────────────────┐
             │   Application C               │
             │   Central Backend API         │
             │   Node.js + Express + TS      │
             │   /api/v1/* (Port: 4000)      │
             └───┬───────────┬───────────┬───┘
                 │           │           │
        ┌────────▼───┐  ┌────▼─────┐  ┌──▼──────────────────┐
        │ PostgreSQL │  │Cloudinary│  │ Modular Adapters    │
        │ 16 (pg)    │  │ Media    │  │ Payment / Email/SMS │
        └────────────┘  └──────────┘  └─────────────────────┘
```

## 2. Application Responsibilities

### Application A: Customer Storefront (`apps/storefront`)
- Public e-commerce catalog, variant selection, search, filtering, and SEO metadata.
- Persistent shopping cart and multi-step checkout (guest + registered).
- 7-step interactive device repair booking wizard with dynamic quotations and slot selection.
- Public repair ticket tracking (ticket ID + email/phone verification, internal notes excluded).
- Authenticated customer dashboard (orders, repairs, approvals, addresses, warranties, profile).

### Application B: Admin Dashboard (`apps/admin`)
- Role-protected business operations console (Super Admin, Store Manager, Repair Manager, Technician, Customer Support).
- Real-time PostgreSQL-backed analytics (sales trends, repair revenue, technician workload).
- Product, variant, brand, category, and atomic inventory management.
- Order processing, shipping updates, and authorized refund/cancellation workflows.
- Repair ticket lifecycle, technician assignment, diagnosis & revised quotation requests, appointment calendar, and dynamic repair pricing matrix.

### Application C: Central Backend API (`apps/api`)
- Single source of truth for all business rules, financial calculations, stock reservations, and repair state transitions.
- Argon2id password hashing, opaque HttpOnly session cookies stored in PostgreSQL, CSRF protection, rate limiting, and RBAC permission checks.
- Modular domain layout (`auth`, `catalog`, `inventory`, `cart`, `orders`, `payments`, `repairs`, `appointments`, `technicians`, `notifications`, `reports`, `settings`).
- External service adapters (`integrations/cloudinary`, `integrations/email`, `integrations/sms`, `integrations/payment`) isolated behind TypeScript interfaces.

### Shared Package (`packages/shared`)
- Shared TypeScript interfaces, enums, status transition maps, and Zod validation schemas used across API and frontends without duplicating business rules.

## 3. Unresolved Client Decisions & External Dependencies

The following items require client confirmation before production cutover and are implemented behind clean abstractions with explicit configuration placeholders:
1. **Brand Identity**: Company name, logo, physical store addresses, support phone/email, and legal terms (configured via `business_settings` table and `apps/storefront/src/config/branding.ts`).
2. **Operating Country & Currency**: Determines default currency, tax rules, shipping zones, and local payment/SMS providers.
3. **Payment Gateway**: Pending client confirmation (e.g., Stripe, Paystack, Flutterwave, Paymob, Moyasar). The `PaymentGatewayAdapter` interface supports initiation, server-side verification, idempotent webhook handling, and refunds without altering order logic.
4. **SMS & Email Credentials**: Pending SMTP / transactional email and local SMS provider API keys.
5. **Cloudinary Credentials**: Pending cloud name and API keys for media uploads.
