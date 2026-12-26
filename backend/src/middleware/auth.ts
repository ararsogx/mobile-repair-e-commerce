import type { Request, Response, NextFunction } from 'express';
import { pool } from '../database/pool.js';
import { hashToken } from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';

export const SESSION_COOKIE_NAME = 'mc_session';
export const CSRF_COOKIE_NAME = 'mc_csrf';

export interface AuthenticatedUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  emailVerified: boolean;
  roles: string[];
  permissions: string[];
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      sessionId?: string;
    }
  }
}

export async function attachSession(req: Request, _res: Response, next: NextFunction) {
  try {
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
    if (!rawToken || typeof rawToken !== 'string') {
      return next();
    }

    const tokenHash = hashToken(rawToken);
    const { rows } = await pool.query<{
      session_id: string;
      user_id: string;
      email: string;
      first_name: string;
      last_name: string;
      phone: string | null;
      email_verified: boolean;
      is_active: boolean;
    }>(
      `SELECT s.id AS session_id, u.id AS user_id, u.email, u.first_name, u.last_name,
              u.phone, u.email_verified, u.is_active
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1
         AND s.revoked_at IS NULL
         AND s.expires_at > NOW()
         AND u.deleted_at IS NULL`,
      [tokenHash]
    );

    if (rows.length === 0 || !rows[0].is_active) {
      return next();
    }

    const u = rows[0];
    const roleRows = await pool.query<{ role_name: string; perm_code: string | null }>(
      `SELECT r.name AS role_name, p.code AS perm_code
       FROM user_roles ur
       JOIN roles r ON r.id = ur.role_id
       LEFT JOIN role_permissions rp ON rp.role_id = r.id
       LEFT JOIN permissions p ON p.id = rp.permission_id
       WHERE ur.user_id = $1`,
      [u.user_id]
    );

    const roles = Array.from(new Set(roleRows.rows.map((r) => r.role_name)));
    const permissions = Array.from(
      new Set(roleRows.rows.map((r) => r.perm_code).filter((c): c is string => Boolean(c)))
    );

    req.sessionId = u.session_id;
    req.user = {
      id: u.user_id,
      email: u.email,
      firstName: u.first_name,
      lastName: u.last_name,
      phone: u.phone,
      emailVerified: u.email_verified,
      roles,
      permissions,
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) {
    return next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required'));
  }
  return next();
}

export function requireRole(...allowedRoles: string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required'));
    }
    const isSuperAdmin = req.user.roles.includes('super_admin');
    const hasAllowed = req.user.roles.some((r) => allowedRoles.includes(r));
    if (!isSuperAdmin && !hasAllowed) {
      return next(new AppError(403, 'FORBIDDEN', 'Insufficient role permissions'));
    }
    return next();
  };
}

export function verifyCsrf(req: Request, _res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }
  // Webhooks from payment providers use signature verification instead of CSRF cookies
  if (req.path.startsWith('/payments/webhook')) {
    return next();
  }
  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = req.headers['x-csrf-token'];
  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    return next(new AppError(403, 'CSRF_INVALID', 'Invalid or missing CSRF token'));
  }
  return next();
}
