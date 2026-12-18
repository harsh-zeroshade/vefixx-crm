// JWT authentication + role-based access control middleware.
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { query } from '../db.js';

export type Role = 'ADMIN' | 'EMPLOYEE';

export interface AuthUser {
  id: number;
  email: string;
  full_name: string;
  role: Role;
  phone: string | null;
  employee_code: string | null;
  site_id: number | null;
  monthly_base_salary: number;
  standard_shift_hours: number;
  is_active: boolean;
  company_id?: number | null;
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
}

export function signToken(user: { id: number; role: Role; email: string; full_name: string; company_id?: number | null }): string {
  return jwt.sign(
    { sub: user.id, role: user.role, email: user.email, name: user.full_name, company_id: user.company_id ?? null },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'] }
  );
}

export function verifyToken(token: string): { sub: number; role: Role; email: string; name: string; company_id?: number | null } {
  return jwt.verify(token, config.jwtSecret) as unknown as { sub: number; role: Role; email: string; name: string; company_id?: number | null };
}

export async function authenticate(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (!token) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Missing Authorization: Bearer <token> header' });
    return;
  }
  try {
    const payload = verifyToken(token);
    const result = await query<AuthUser & { password_hash: string }>('SELECT * FROM users WHERE id = $1', [payload.sub]);
    const user = result.rows[0];
    if (!user) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'User no longer exists' });
      return;
    }
    if (!user.is_active) {
      res.status(403).json({ error: 'ACCOUNT_DISABLED', message: 'This account has been deactivated' });
      return;
    }
    req.user = {
      id: user.id,
      email: user.email,
      full_name: user.full_name,
      role: user.role,
      phone: user.phone,
      employee_code: user.employee_code,
      site_id: user.site_id,
      monthly_base_salary: Number(user.monthly_base_salary),
      standard_shift_hours: Number(user.standard_shift_hours),
      is_active: user.is_active,
      company_id: (user as any).company_id ?? payload.company_id ?? null,
    } as any;
    next();
  } catch {
    res.status(401).json({ error: 'INVALID_TOKEN', message: 'Invalid or expired token' });
  }
}

export function requireRole(...roles: Role[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'UNAUTHORIZED' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'FORBIDDEN', message: `This endpoint requires role: ${roles.join(' or ')}` });
      return;
    }
    next();
  };
}

/** Express error wrapper for async route handlers. */
export function asyncHandler(fn: (req: AuthedRequest, res: Response, next: NextFunction) => Promise<unknown>) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
