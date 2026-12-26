import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  API_PREFIX: z.string().default('/api/v1'),
  STOREFRONT_URL: z.string().default('http://localhost:5173'),
  ADMIN_URL: z.string().default('http://localhost:5174'),
  COOKIE_DOMAIN: z.string().default('localhost'),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://postgres:postgres@localhost:5432/mobile_commerce'),
  DB_POOL_MIN: z.coerce.number().int().min(1).default(2),
  DB_POOL_MAX: z.coerce.number().int().min(2).default(20),
  SESSION_SECRET: z
    .string()
    .min(16)
    .default('dev-only-session-secret-change-in-production-64chars-minimum'),
  SESSION_TTL_HOURS: z.coerce.number().int().positive().default(168),
  CSRF_SECRET: z.string().min(16).default('dev-only-csrf-secret-change-in-prod'),
  BUSINESS_CURRENCY: z.string().default('ETB'),
  BUSINESS_TIMEZONE: z.string().default('Africa/Addis_Ababa'),
  PAYMENT_PROVIDER: z.string().default('telebirr_manual'),
  TELEBIRR_MANUAL_ACCOUNT_NAME: z.string().default('NilePixel Mobile Repair'),
  TELEBIRR_MANUAL_PHONE: z.string().default('+251900000000'),
  CBE_ACCOUNT_NAME: z.string().default('NilePixel Mobile Repair'),
  CBE_ACCOUNT_NUMBER: z.string().default('1000000000000'),
  TELEBIRR_BASE_URL: z.string().default('https://developerportal.ethiotelecom.et:38443/apiaccess/payment/gateway'),
  TELEBIRR_FABRIC_APP_ID: z.string().default(''),
  TELEBIRR_APP_SECRET: z.string().default(''),
  TELEBIRR_MERCHANT_APP_ID: z.string().default(''),
  TELEBIRR_SHORT_CODE: z.string().default(''),
  TELEBIRR_PRIVATE_KEY: z.string().default(''),
  TELEBIRR_PUBLIC_KEY: z.string().default(''),
  PAYMENT_WEBHOOK_SECRET: z.string().default(''),
  CLOUDINARY_CLOUD_NAME: z.string().default(''),
  CLOUDINARY_API_KEY: z.string().default(''),
  CLOUDINARY_API_SECRET: z.string().default(''),
  SMTP_HOST: z.string().default(''),
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_USER: z.string().default(''),
  SMTP_PASS: z.string().default(''),
  SMTP_FROM: z.string().default('noreply@example-store.local'),
  SMS_PROVIDER: z.string().default('none'),
  SMS_API_KEY: z.string().default(''),
});

export const env = envSchema.parse(process.env);
