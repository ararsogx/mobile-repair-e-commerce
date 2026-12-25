import { Router } from 'express';
import argon2 from 'argon2';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { registerSchema, loginSchema } from '@mobile-commerce/shared';
import { pool, withTransaction } from '../../database/pool.js';
import { env } from '../../config/env.js';
import { AppError, sendSuccess } from '../../utils/errors.js';
import { generateOpaqueToken, hashToken } from '../../utils/crypto.js';
import { validateBody } from '../../middleware/validate.js';
import {
  CSRF_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  requireAuth,
} from '../../middleware/auth.js';
import { dispatchNotification } from '../../integrations/notifications.js';

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'RATE_LIMITED', message: 'Too many authentication attempts. Please try again later.' },
  },
});

function setSessionCookie(res: import('express').Response, rawToken: string) {
  res.cookie(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SECURE ? 'none' : 'lax',
    path: '/',
    maxAge: env.SESSION_TTL_HOURS * 60 * 60 * 1000,
  });
}

authRouter.get('/csrf-token', (req, res) => {
  let token = req.cookies?.[CSRF_COOKIE_NAME];
  if (!token) {
    token = generateOpaqueToken(24);
    res.cookie(CSRF_COOKIE_NAME, token, {
      httpOnly: false,
      secure: env.COOKIE_SECURE,
      sameSite: env.COOKIE_SECURE ? 'none' : 'lax',
      path: '/',
    });
  }
  return sendSuccess(res, { csrfToken: token });
});

authRouter.post('/register', authLimiter, validateBody(registerSchema), async (req, res, next) => {
  try {
    const { email, password, firstName, lastName, phone } = req.body;
    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });

    const user = await withTransaction(async (client) => {
      const existing = await client.query(
        'SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND deleted_at IS NULL',
        [email]
      );
      if (existing.rows.length > 0) {
        throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
      }

      const inserted = await client.query<{
        id: string;
        email: string;
        first_name: string;
        last_name: string;
        phone: string | null;
        email_verified: boolean;
      }>(
        `INSERT INTO users (email, password_hash, first_name, last_name, phone)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, email, first_name, last_name, phone, email_verified`,
        [email, passwordHash, firstName, lastName, phone ?? null]
      );
      const created = inserted.rows[0];

      await client.query(
        `INSERT INTO user_roles (user_id, role_id)
         SELECT $1, id FROM roles WHERE name = 'customer'`,
        [created.id]
      );

      const rawSession = generateOpaqueToken(32);
      const expiresAt = new Date(Date.now() + env.SESSION_TTL_HOURS * 3600 * 1000);
      await client.query(
        `INSERT INTO sessions (user_id, token_hash, ip_address, user_agent, expires_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [created.id, hashToken(rawSession), req.ip || null, req.get('user-agent') || null, expiresAt]
      );

      const verifyToken = generateOpaqueToken(24);
      await client.query(
        `INSERT INTO email_verification_tokens (user_id, token_hash, expires_at)
         VALUES ($1, $2, NOW() + INTERVAL '24 hours')`,
        [created.id, hashToken(verifyToken)]
      );

      setSessionCookie(res, rawSession);
      return created;
    });

    await dispatchNotification({
      userId: user.id,
      channel: 'email',
      recipient: user.email,
      subject: 'Welcome — Verify your email',
      body: `Welcome ${user.first_name}! Your account has been created.`,
      idempotencyKey: `welcome:${user.id}`,
    });

    return sendSuccess(
      res,
      {
        id: user.id,
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name,
        phone: user.phone,
        emailVerified: user.email_verified,
        roles: ['customer'],
      },
      201
    );
  } catch (err) {
    return next(err);
  }
});

authRouter.post('/login', authLimiter, validateBody(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const { rows } = await pool.query<{
      id: string;
      email: string;
      password_hash: string;
      first_name: string;
      last_name: string;
      phone: string | null;
      email_verified: boolean;
      is_active: boolean;
    }>(
      `SELECT id, email, password_hash, first_name, last_name, phone, email_verified, is_active
       FROM users
       WHERE LOWER(email) = LOWER($1) AND deleted_at IS NULL`,
      [email]
    );

    if (rows.length === 0) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const u = rows[0];
    if (!u.is_active) {
      throw new AppError(403, 'ACCOUNT_DISABLED', 'This account has been deactivated');
    }

    const valid = await argon2.verify(u.password_hash, password);
    if (!valid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const rawSession = generateOpaqueToken(32);
    const expiresAt = new Date(Date.now() + env.SESSION_TTL_HOURS * 3600 * 1000);

    await pool.query(
      `INSERT INTO sessions (user_id, token_hash, ip_address, user_agent, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [u.id, hashToken(rawSession), req.ip || null, req.get('user-agent') || null, expiresAt]
    );
    await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [u.id]);

    const roleRows = await pool.query<{ name: string }>(
      `SELECT r.name FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = $1`,
      [u.id]
    );

    setSessionCookie(res, rawSession);

    return sendSuccess(res, {
      id: u.id,
      email: u.email,
      firstName: u.first_name,
      lastName: u.last_name,
      phone: u.phone,
      emailVerified: u.email_verified,
      roles: roleRows.rows.map((r) => r.name),
    });
  } catch (err) {
    return next(err);
  }
});

authRouter.post('/logout', async (req, res, next) => {
  try {
    if (req.sessionId) {
      await pool.query('UPDATE sessions SET revoked_at = NOW() WHERE id = $1', [req.sessionId]);
    }
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    return sendSuccess(res, { loggedOut: true });
  } catch (err) {
    return next(err);
  }
});

authRouter.get('/me', requireAuth, (req, res) => {
  return sendSuccess(res, req.user);
});

authRouter.post(
  '/forgot-password',
  authLimiter,
  validateBody(z.object({ email: z.string().email() })),
  async (req, res, next) => {
    try {
      const email = req.body.email.toLowerCase().trim();
      const { rows } = await pool.query<{ id: string; email: string }>(
        'SELECT id, email FROM users WHERE LOWER(email) = $1 AND deleted_at IS NULL',
        [email]
      );

      if (rows.length > 0) {
        const raw = generateOpaqueToken(24);
        await pool.query(
          `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
           VALUES ($1, $2, NOW() + INTERVAL '1 hour')`,
          [rows[0].id, hashToken(raw)]
        );
        await dispatchNotification({
          userId: rows[0].id,
          channel: 'email',
          recipient: rows[0].email,
          subject: 'Password Reset Request',
          body: `Use this reset token within 1 hour: ${raw}`,
        });
      }

      return sendSuccess(res, {
        message: 'If an account exists for that email, password reset instructions have been queued.',
      });
    } catch (err) {
      return next(err);
    }
  }
);

authRouter.post(
  '/reset-password',
  authLimiter,
  validateBody(z.object({ token: z.string().min(10), newPassword: z.string().min(8).max(128) })),
  async (req, res, next) => {
    try {
      const tokenHash = hashToken(req.body.token);
      const passwordHash = await argon2.hash(req.body.newPassword, { type: argon2.argon2id });

      await withTransaction(async (client) => {
        const { rows } = await client.query<{ id: string; user_id: string }>(
          `SELECT id, user_id FROM password_reset_tokens
           WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()`,
          [tokenHash]
        );
        if (rows.length === 0) {
          throw new AppError(400, 'INVALID_TOKEN', 'Reset token is invalid or expired');
        }
        await client.query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [
          passwordHash,
          rows[0].user_id,
        ]);
        await client.query('UPDATE password_reset_tokens SET used_at = NOW() WHERE id = $1', [rows[0].id]);
        await client.query('UPDATE sessions SET revoked_at = NOW() WHERE user_id = $1', [rows[0].user_id]);
      });

      return sendSuccess(res, { reset: true });
    } catch (err) {
      return next(err);
    }
  }
);
