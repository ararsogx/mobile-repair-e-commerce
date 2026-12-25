# Administrator & Technician User Guide

## 1. Signing In
Access the Operations Console at `http://localhost:5174` (or your production admin domain).
Demo development credentials (seeded via `npm run seed`):
- **Super Admin**: `admin@nilepixel.et` / `Admin1234!`
- **Technician**: `tech@nilepixel.et` / `Tech1234!`

## 2. Managing Products & Inventory
- Navigate to **Products** to create new devices/accessories with an initial SKU and stock count.
- Navigate to **Inventory** to view `On Hand`, `Reserved`, and `Available` quantities. Low-stock items are highlighted in red. Every adjustment records an immutable row in `inventory_movements`.

## 3. Processing Orders
- Navigate to **Orders** to filter and advance order statuses (`awaiting_payment` → `paid` → `processing` → `ready_for_dispatch` → `shipped` → `delivered`).
- Do not mark unpaid orders as `paid` manually unless verified through your configured payment gateway.

## 4. Repair Ticket Lifecycle & Quotations
- Navigate to **Repair Tickets** to assign technicians and move tickets through permitted workflow stages (`requested` → `confirmed` → `received` → `diagnosing` → `awaiting_customer_approval` → `in_repair` → `quality_check` → `ready_for_pickup` / `out_for_delivery` → `completed`).
- Use **Repair Pricing** to update parts costs, labor costs, and turnaround estimates without editing source code.
