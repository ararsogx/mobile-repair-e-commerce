import { z } from 'zod';
import { REPAIR_METHODS, REPAIR_STATUSES, ORDER_STATUSES } from '../types/domain.js';

export const registerSchema = z.object({
  email: z.string().email().max(255).transform((v) => v.toLowerCase().trim()),
  password: z.string().min(8).max(128),
  firstName: z.string().min(1).max(100).trim(),
  lastName: z.string().min(1).max(100).trim(),
  phone: z.string().min(6).max(30).trim().optional(),
});

export const loginSchema = z.object({
  email: z.string().email().transform((v) => v.toLowerCase().trim()),
  password: z.string().min(1),
});

export const addToCartSchema = z.object({
  variantId: z.string().uuid(),
  quantity: z.number().int().min(1).max(20),
});

export const updateCartItemSchema = z.object({
  quantity: z.number().int().min(0).max(20),
});

export const checkoutSchema = z.object({
  customerEmail: z.string().email().transform((v) => v.toLowerCase().trim()),
  customerName: z.string().min(2).max(150).trim(),
  customerPhone: z.string().min(6).max(30).trim(),
  shippingAddress: z.object({
    line1: z.string().min(3).max(200).trim(),
    line2: z.string().max(200).trim().optional(),
    city: z.string().min(2).max(100).trim(),
    state: z.string().max(100).trim().optional(),
    postalCode: z.string().max(30).trim().optional(),
    country: z.string().min(2).max(100).trim(),
  }),
  deliveryMethod: z.enum(['standard_shipping', 'express_shipping', 'in_store_pickup']),
  paymentMethod: z.string().min(2).max(50),
  notes: z.string().max(500).optional(),
});

export const repairBookingSchema = z.object({
  deviceModelId: z.string().uuid(),
  issueIds: z.array(z.string().uuid()).min(1).max(10),
  serviceMethod: z.enum(REPAIR_METHODS),
  appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  appointmentSlot: z.string().min(3).max(40),
  customerName: z.string().min(2).max(150).trim(),
  customerEmail: z.string().email().transform((v) => v.toLowerCase().trim()),
  customerPhone: z.string().min(6).max(30).trim(),
  addressLine: z.string().max(300).trim().optional(),
  notes: z.string().max(1000).trim().optional(),
  photoUrls: z.array(z.string().url()).max(5).optional(),
});

export const updateRepairStatusSchema = z.object({
  status: z.enum(REPAIR_STATUSES),
  customerNote: z.string().max(1000).trim().optional(),
  internalNote: z.string().max(1000).trim().optional(),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  trackingNumber: z.string().max(120).trim().optional(),
  carrier: z.string().max(100).trim().optional(),
  note: z.string().max(500).trim().optional(),
});
