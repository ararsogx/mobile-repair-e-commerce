export const USER_ROLES = [
  'customer',
  'super_admin',
  'store_manager',
  'repair_manager',
  'technician',
  'customer_support',
] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const PRODUCT_CONDITIONS = ['new', 'refurbished'] as const;
export type ProductCondition = (typeof PRODUCT_CONDITIONS)[number];

export const PRODUCT_STATUSES = ['draft', 'active', 'archived'] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const ORDER_STATUSES = [
  'pending',
  'awaiting_payment',
  'paid',
  'processing',
  'ready_for_dispatch',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = [
  'pending',
  'initiated',
  'paid',
  'failed',
  'refunded',
  'partially_refunded',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const REPAIR_STATUSES = [
  'requested',
  'confirmed',
  'received',
  'diagnosing',
  'awaiting_customer_approval',
  'awaiting_parts',
  'in_repair',
  'quality_check',
  'ready_for_pickup',
  'out_for_delivery',
  'completed',
  'cancelled',
] as const;
export type RepairStatus = (typeof REPAIR_STATUSES)[number];

export const REPAIR_METHODS = [
  'in_store_drop_off',
  'courier_pickup',
  'mail_in',
] as const;
export type RepairMethod = (typeof REPAIR_METHODS)[number];

export const REPAIR_TRANSITIONS: Record<RepairStatus, readonly RepairStatus[]> = {
  requested: ['confirmed', 'cancelled'],
  confirmed: ['received', 'cancelled'],
  received: ['diagnosing', 'cancelled'],
  diagnosing: ['awaiting_customer_approval', 'awaiting_parts', 'in_repair', 'cancelled'],
  awaiting_customer_approval: ['awaiting_parts', 'in_repair', 'cancelled'],
  awaiting_parts: ['in_repair', 'cancelled'],
  in_repair: ['quality_check', 'awaiting_parts', 'awaiting_customer_approval', 'cancelled'],
  quality_check: ['ready_for_pickup', 'out_for_delivery', 'in_repair'],
  ready_for_pickup: ['completed'],
  out_for_delivery: ['completed'],
  completed: [],
  cancelled: [],
};

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown[];
  };
}
