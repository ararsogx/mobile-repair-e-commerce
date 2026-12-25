# REST API Specification (`/api/v1`)

All responses follow a consistent envelope:
```json
{
  "success": true,
  "data": {},
  "meta": { "page": 1, "limit": 20, "total": 100 }
}
```
Errors return:
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable error message",
    "details": []
  }
}
```

## Endpoint Groups
- `/api/v1/health` — Liveness & DB readiness check
- `/api/v1/auth` — Register, login, logout, me, verify-email, forgot-password, reset-password, csrf-token
- `/api/v1/customers` — Profile, addresses, orders, repairs, warranties, notifications
- `/api/v1/products` — Public catalog listing (search, filter, sort, paginate), product detail by slug, reviews
- `/api/v1/categories` — Category tree & listing
- `/api/v1/brands` — Product & device brands
- `/api/v1/cart` — Guest/authenticated cart CRUD, server-side subtotal/shipping calculation
- `/api/v1/orders` — Checkout order creation (transactional), customer order history, tracking, receipt
- `/api/v1/payments` — Payment initiation, verification, authenticated webhooks
- `/api/v1/repairs` — Device models, repair issues, dynamic quotation calculator, available slots, ticket submission, public tracking, customer estimate approval/rejection
- `/api/v1/admin/*` — RBAC-protected management for analytics, products, variants, inventory, orders, repairs, technicians, appointments, staff/roles, reports (CSV), and business settings
- `/api/v1/docs` — Interactive Swagger / OpenAPI UI
