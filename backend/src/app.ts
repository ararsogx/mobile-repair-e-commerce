import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { pool } from './database/pool.js';
import { attachSession, verifyCsrf } from './middleware/auth.js';
import { errorHandler } from './middleware/errorHandler.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { customersRouter } from './modules/customers/customers.routes.js';
import { catalogRouter } from './modules/catalog/catalog.routes.js';
import { cartRouter } from './modules/cart/cart.routes.js';
import { ordersRouter } from './modules/orders/orders.routes.js';
import { paymentsRouter } from './modules/payments/payments.routes.js';
import { repairsRouter } from './modules/repairs/repairs.routes.js';
import { uploadsRouter } from './modules/uploads/uploads.routes.js';
import { adminRouter } from './modules/admin/admin.routes.js';
import { sendSuccess } from './utils/errors.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  const allowedOrigins = [env.STOREFRONT_URL, env.ADMIN_URL]
    .flatMap((u) => u.split(','))
    .map((u) => u.trim().replace(/\/$/, ''))
    .filter(Boolean);

  app.use(helmet());
  app.use(
    cors({
      origin: allowedOrigins,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.use(attachSession);

  const openApiSpec = {
    openapi: '3.0.3',
    info: {
      title: 'Mobile E-Commerce & Repair Management API',
      version: '1.0.0',
      description: 'Versioned REST API for Storefront, Admin Dashboard, and Repair Operations',
    },
    servers: [{ url: env.API_PREFIX }],
    paths: {
      '/health': { get: { summary: 'API & Database Healthcheck' } },
      '/auth/register': { post: { summary: 'Register customer account' } },
      '/auth/login': { post: { summary: 'Login with email and password' } },
      '/products': { get: { summary: 'Search and filter products' } },
      '/cart': { get: { summary: 'Get active cart' } },
      '/orders/checkout': { post: { summary: 'Transaction-safe order checkout' } },
      '/repairs/quote': { post: { summary: 'Calculate dynamic repair estimate' } },
      '/repairs/book': { post: { summary: 'Book repair appointment & generate ticket' } },
      '/repairs/track': { post: { summary: 'Public repair ticket tracking' } },
    },
  };

  app.use(`${env.API_PREFIX}/docs`, swaggerUi.serve, swaggerUi.setup(openApiSpec));

  app.get(`${env.API_PREFIX}/health`, async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      return sendSuccess(res, { status: 'ok', database: 'connected' });
    } catch {
      return res.status(503).json({
        success: false,
        error: { code: 'DB_UNAVAILABLE', message: 'Database connection unavailable' },
      });
    }
  });

  app.use(env.API_PREFIX, verifyCsrf);
  app.use(`${env.API_PREFIX}/auth`, authRouter);
  app.use(`${env.API_PREFIX}/customers`, customersRouter);
  app.use(env.API_PREFIX, catalogRouter);
  app.use(`${env.API_PREFIX}/cart`, cartRouter);
  app.use(`${env.API_PREFIX}/orders`, ordersRouter);
  app.use(`${env.API_PREFIX}/payments`, paymentsRouter);
  app.use(`${env.API_PREFIX}/repairs`, repairsRouter);
  app.use(`${env.API_PREFIX}/uploads`, uploadsRouter);
  app.use(`${env.API_PREFIX}/admin`, adminRouter);

  app.use(errorHandler);
  return app;
}
