# Database Architecture & ER Diagram

## 1. Design Principles
- **PostgreSQL 16** with `pgcrypto` / `gen_random_uuid()` UUID primary keys.
- **Monetary precision**: All prices, costs, discounts, shipping fees, and totals use `NUMERIC(12, 2)` (never `FLOAT`).
- **UTC Timestamps**: All timestamps use `TIMESTAMPTZ` stored in UTC.
- **Concurrency Safety**: Inventory reservations and stock deductions use `SELECT ... FOR UPDATE` and atomic conditional `UPDATE`s inside database transactions.
- **Auditability & Soft Deletes**: Products, users, and brands support `deleted_at` soft deletion; financial records (`orders`, `payments`, `refunds`, `inventory_movements`, `repair_status_history`, `audit_logs`) are append-only / protected from deletion.

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o{ sessions : has
    users ||--o{ user_roles : assigned
    roles ||--o{ user_roles : grants
    roles ||--o{ role_permissions : includes
    permissions ||--o{ role_permissions : mapped
    users ||--o{ customer_addresses : owns
    users ||--o{ orders : places
    users ||--o{ repair_tickets : requests
    users ||--o| technicians : "may be"

    brands ||--o{ products : manufactures
    brands ||--o{ device_models : "has repair models"
    categories ||--o{ products : classifies
    products ||--o{ product_variants : has
    products ||--o{ product_images : displays
    product_variants ||--|| inventory : tracks
    inventory ||--o{ inventory_movements : logs

    carts ||--o{ cart_items : contains
    product_variants ||--o{ cart_items : referenced_in

    orders ||--o{ order_items : contains
    orders ||--o{ payments : settled_by
    orders ||--o{ shipments : fulfilled_by
    payments ||--o{ refunds : refunded_via
    product_variants ||--o{ order_items : purchased_as

    device_models ||--o{ repair_prices : priced_for
    repair_issues ||--o{ repair_prices : priced_for
    device_models ||--o{ repair_tickets : subject_of
    repair_tickets ||--o{ repair_ticket_issues : reports
    repair_issues ||--o{ repair_ticket_issues : categorized_by
    repair_tickets ||--o{ repair_estimates : quoted_with
    repair_estimates ||--o{ repair_estimate_items : itemized_by
    repair_tickets ||--o{ repair_status_history : tracks
    repair_tickets ||--o| repair_appointments : scheduled_at
    technicians ||--o{ repair_tickets : assigned_to
    repair_tickets ||--o{ repair_photos : documented_with
```

## 3. Core Tables Overview
- **Auth & RBAC**: `users`, `roles`, `permissions`, `user_roles`, `role_permissions`, `sessions`, `password_reset_tokens`, `email_verification_tokens`, `customer_addresses`
- **Catalog & Inventory**: `brands`, `categories`, `products`, `product_variants`, `product_images`, `inventory`, `inventory_movements`, `inventory_reservations`
- **E-Commerce**: `carts`, `cart_items`, `orders`, `order_items`, `payments`, `refunds`, `shipments`, `reviews`
- **Repairs**: `device_models`, `repair_categories`, `repair_issues`, `repair_prices`, `technicians`, `repair_tickets`, `repair_ticket_issues`, `repair_estimates`, `repair_estimate_items`, `repair_status_history`, `repair_appointments`, `repair_photos`, `repair_payments`
- **System**: `notifications`, `audit_logs`, `business_settings`, `newsletter_subscribers`
