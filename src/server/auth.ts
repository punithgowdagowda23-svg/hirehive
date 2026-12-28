import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { getDb, writeAuditLog } from './db.ts';
import { isInternalEmail } from './mobileAuth.ts';

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');
const COOKIE_NAME = 'hh_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  hasMobileLogin: boolean;
  role: 'student' | 'employer' | 'admin';
  education: string;
  discipline: string;
  targetRoleId: string;
  locale: 'en' | 'kn' | 'hi';
  emailVerified: boolean;
  consent: {
    aiInterviewContext: boolean;
    aiPortfolioDrafting: boolean;
    publicCertificateName: boolean;
  };
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser | null;
}

function getSigningSecret(): string {
  return process.env.SESSION_SECRET?.trim() || EPHEMERAL_FALLBACK_SECRET;
}

export function isAllowlistedAdminEmail(email: string): boolean {
  const raw = process.env.ADMIN_EMAILS || '';
  if (!raw.trim()) return false;
  const list = raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.trim().toLowerCase());
}

function hashPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasscode(passcode: string, stored: string): boolean {
  const [salt, hash, extra] = stored.split(':');
  if (!salt || !hash || extra !== undefined) return false;
  try {
    const derived = crypto.scryptSync(passcode, salt, 64);
    const expected = Buffer.from(hash, 'hex');
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function createSessionToken(uid: string): string {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = Buffer.from(JSON.stringify({ uid, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): { uid: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  try {
    const expectedSig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid?: string;
      exp?: number;
    };
    if (!decoded.uid || !decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return { uid: decoded.uid };
  } catch {
    return null;
  }
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) result[k] = decodeURIComponent(v);
  }
  return result;
}

export function setSessionCookie(res: Response, token: string): void {
  const cookieOptions =
    process.env.NODE_ENV === 'production'
      ? 'HttpOnly; SameSite=None; Secure; Partitioned'
      : 'HttpOnly; SameSite=Lax';
  const cookie = `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${SESSION_TTL_SECONDS}; ${cookieOptions}`;
  res.setHeader('Set-Cookie', cookie);
}

export function clearSessionCookie(res: Response): void {
  const cookieOptions =
    process.env.NODE_ENV === 'production'
      ? 'HttpOnly; SameSite=None; Secure; Partitioned'
      : 'HttpOnly; SameSite=Lax';
  const cookie = `${COOKIE_NAME}=; Path=/; Max-Age=0; ${cookieOptions}`;
  res.setHeader('Set-Cookie', cookie);
}

export function mapUserRow(row: Record<string, unknown>): AuthenticatedUser {
  let consent = {
    aiInterviewContext: false,
    aiPortfolioDrafting: false,
    publicCertificateName: false,
  };
  try {
    const parsed = JSON.parse(String(row.consent_json || '{}'));
    consent = {
      aiInterviewContext: Boolean(parsed.aiInterviewContext),
      aiPortfolioDrafting: Boolean(parsed.aiPortfolioDrafting),
      publicCertificateName: Boolean(parsed.publicCertificateName),
    };
  } catch {
    // defaults
  }

  return {
    id: Number(row.id),
    uid: String(row.uid),
    email: isInternalEmail(row.email) ? '' : String(row.email),
    emailVerified: Boolean(row.email_verified_at),
    displayName: String(row.display_name),
    hasMobileLogin: Boolean(row.has_mobile_login),
    role: (row.role === 'admin' || isAllowlistedAdminEmail(String(row.email)) ? 'admin' : row.role === 'employer' ? 'employer' : 'student') as 'student' | 'employer' | 'admin',
    education: String(row.education || ''),
    discipline: String(row.discipline || 'software-it'),
    targetRoleId: String(row.target_role_id || 'frontend-dev'),
    locale: (row.locale === 'kn' || row.locale === 'hi' ? row.locale : 'en') as 'en' | 'kn' | 'hi',
    consent,
  };
}

export function getUserByUid(uid: string): AuthenticatedUser | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT users.id, users.uid, users.email, users.display_name, users.role, users.education, users.discipline,
              users.target_role_id, users.locale, users.consent_json, users.email_verified_at,
              EXISTS (SELECT 1 FROM student_auth WHERE student_auth.user_id=users.id) AS has_mobile_login
       FROM users WHERE users.uid = ?`
    )
    .get(uid) as Record<string, unknown> | undefined;
  return row ? mapUserRow(row) : null;
}

export function attachAuthUser(req: AuthRequest, _res: Response, next: NextFunction): void {
  req.authUser = null;

  let token = '';
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice('Bearer '.length).trim();
  }
  if (!token) {
    const cookies = parseCookies(req);
    token = cookies[COOKIE_NAME] || '';
  }

  if (token) {
    const verified = verifySessionToken(token);
    if (verified) {
      req.authUser = getUserByUid(verified.uid);
    }
  }
  next();
}

export function verifyCsrfForMutations(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  // Webhook uses HMAC header signature from Razorpay instead of browser session/CSRF
  if (req.originalUrl.startsWith('/api/payments/webhooks/')) {
    next();
    return;
  }
  // Allow Bearer header clients OR explicit custom header OR matching Origin host
  const hasBearer = req.headers.authorization?.startsWith('Bearer ');
  const hasCustomHeader = req.headers['x-requested-with'] === 'HireHive';
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();

  let originMatchesHost = false;
  if (origin && host) {
    try {
      originMatchesHost = new URL(origin).host === host;
    } catch {
      originMatchesHost = false;
    }
  }

  if (hasBearer || hasCustomHeader || originMatchesHost) {
    next();
    return;
  }

  res.status(403).json({ code: 'CSRF_REJECTED', error: 'Request origin verification failed.' });
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ code: 'UNAUTHORIZED', error: 'Please sign in to your HireHive account to continue.' });
    return;
  }
  next();
}


export function requireEmployer(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ code: 'UNAUTHORIZED', error: 'Authentication required.' });
    return;
  }
  if (req.authUser.role !== 'employer' && req.authUser.role !== 'admin') {
    res.status(403).json({ code: 'FORBIDDEN', error: 'Employer account required for this action.' });
    return;
  }
  next();
}

export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ code: 'UNAUTHORIZED', error: 'Authentication required.' });
    return;
  }
  if (req.authUser.role !== 'admin') {
    res.status(403).json({ code: 'FORBIDDEN', error: 'Admin privileges required for this action.' });
    return;
  }
  next();
}

export function claimOrVerifyAdminPasscode(user: AuthenticatedUser, passcode: string): { ok: boolean; message: string } {
  const db = getDb();
  const trimmed = passcode.trim();
  if (trimmed.length < 6) {
    return { ok: false, message: 'Admin passcode must be at least 6 characters.' };
  }

  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode) {
    const a = Buffer.from(trimmed);
    const b = Buffer.from(envPasscode);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { ok: false, message: 'Invalid admin passcode.' };
    }
    db.prepare(`UPDATE users SET role = 'admin', updated_at = ? WHERE id = ?`).run(new Date().toISOString(), user.id);
    writeAuditLog(user.email, 'Verified admin passcode and activated Admin Console', 'users');
    return { ok: true, message: 'Admin privileges activated.' };
  }

  // First-run fallback claim if ADMIN_PASSCODE env is not configured
  const existingRow = db.prepare(`SELECT value FROM system_settings WHERE key = 'admin_passcode_hash'`).get() as
    | { value: string }
    | undefined;

  if (!existingRow) {
    const hashed = hashPasscode(trimmed);
    const now = new Date().toISOString();
    db.prepare(`INSERT INTO system_settings (key, value, updated_at) VALUES ('admin_passcode_hash', ?, ?)`).run(
      hashed,
      now
    );
    db.prepare(`UPDATE users SET role = 'admin', updated_at = ? WHERE id = ?`).run(now, user.id);
    writeAuditLog(user.email, 'Initialized first-run admin passcode and claimed Admin Console', 'system_settings');
    return { ok: true, message: 'First-run admin passcode saved and Admin privileges activated.' };
  }

  if (!verifyPasscode(trimmed, existingRow.value)) {
    return { ok: false, message: 'Incorrect admin passcode.' };
  }
  db.prepare(`UPDATE users SET role = 'admin', updated_at = ? WHERE id = ?`).run(new Date().toISOString(), user.id);
  writeAuditLog(user.email, 'Verified claimed admin passcode', 'users');
  return { ok: true, message: 'Admin privileges activated.' };
}

// Fixed-window IP/user rate limiter for public and auth routes
const rateBuckets = new Map<string, { resetAt: number; count: number }>();

export function rateLimit(maxRequests: number, windowMs: number) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    const ip = (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
    const key = `${req.path}:${req.authUser ? req.authUser.uid : ip}`;
    const now = Date.now();
    const existing = rateBuckets.get(key);

    if (!existing || existing.resetAt <= now) {
      rateBuckets.set(key, { resetAt: now + windowMs, count: 1 });
      next();
      return;
    }
    if (existing.count >= maxRequests) {
      res.status(429).json({
        code: 'RATE_LIMITED',
        error: 'Too many requests in a short window. Please pause a moment and try again.',
      });
      return;
    }
    existing.count += 1;
    next();
  };
}
