import { INITIAL_COURSES } from './data/courses';
import { INITIAL_CERTIFICATIONS } from './data/certifications';
import { INITIAL_JOBS } from './data/jobs';
import { calculateReferralDiscountPaise, calculateReferralRewardPaise } from './lib/referrals';
import { makeGoogleKeyFetcher, verifyGoogleIdToken } from './server/googleIdToken';
import {
  hashPassword,
  internalEmailForMobile,
  isInternalEmail,
  normalizeEmail,
  normalizeMobileNumber,
  parseStudentRegistration,
  validatePassword,
  verifyPassword,
} from './server/mobileAuth';
import {
  clampString,
  createGeminiClient,
  generateCareerRecommendations,
  generateInterviewAnswerAndNext,
  generateInterviewEvaluationReport,
  generateInterviewHint,
  generateInterviewStart,
  generateJobMatchAnalysis,
  generatePortfolioSuggestions,
  generateProjectAssistantResponse,
} from './server/ai';
import {
  activationBatch,
  consumeQuotaStmt,
  insertWebhookEvent,
  rateLimitStmt,
  refundBatch,
  type Stmt,
} from './server/payments/paymentSql';

interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  SESSION_SECRET?: string;
  GEMINI_API_KEY?: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  RAZORPAY_WEBHOOK_SECRET?: string;
  ADMIN_EMAILS?: string;
  ADMIN_PASSCODE?: string;
  APP_URL?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  GOOGLE_CLIENT_ID?: string;
}

const COOKIE_NAME = 'hh_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;
const googleKeyFetcher = makeGoogleKeyFetcher();

function json(data: unknown, status = 200, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

function clamp(value: unknown, max: number): string {
  return typeof value === 'string' ? value.slice(0, max).trim() : '';
}

function bindSqlStatement(db: D1Database, statement: Stmt): D1PreparedStatement {
  return db.prepare(statement.sql).bind(...statement.params);
}

function bytesToHex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomHex(bytes = 16): string {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(bytes)).buffer);
}

function sameOriginMutation(request: Request): boolean {
  if (request.headers.get('X-Requested-With') === 'HireHive') return true;
  const origin = request.headers.get('Origin');
  if (!origin) return false;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

async function mobileAuthRateLimited(
  env: Env,
  request: Request,
  flow: string,
  mobileNumber: string | null
): Promise<boolean> {
  const ip = request.headers.get('CF-Connecting-IP')
    || request.headers.get('X-Forwarded-For')?.split(',')[0].trim()
    || 'unknown';
  const ipHash = await sha256Hex(ip);
  const mobileHash = await sha256Hex(mobileNumber || 'invalid-mobile');
  const now = Date.now();
  const ipLimit = rateLimitStmt(`mobile-${flow}:ip:${ipHash}`, 60_000, now);
  const mobileLimit = rateLimitStmt(`mobile-${flow}:mobile:${mobileHash}`, 60_000, now);
  const ipRow = await env.DB.prepare(ipLimit.sql).bind(...ipLimit.params).first<{ count: number }>();
  const mobileRow = await env.DB.prepare(mobileLimit.sql).bind(...mobileLimit.params).first<{ count: number }>();
  return Number(ipRow?.count || 0) > 20 || Number(mobileRow?.count || 0) > 10;
}

async function hmacSha256(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  return bytesToHex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload)));
}

async function hmacBase64Url(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  return base64Url(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload))));
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return mismatch === 0;
}

async function createSessionToken(uid: string, secret: string): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = base64Url(new TextEncoder().encode(JSON.stringify({ uid, exp })));
  const sig = await hmacBase64Url(secret, payload);
  return `${payload}.${sig}`;
}

async function verifySessionToken(token: string, secret: string): Promise<{ uid: string } | null> {
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = await hmacBase64Url(secret, payload);
  if (!timingSafeEqualHex(sig, expected)) return null;
  try {
    const decoded = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(payload), (c) => c.charCodeAt(0))));
    if (!decoded.uid || !decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return { uid: String(decoded.uid) };
  } catch {
    return null;
  }
}

async function issuePasswordResetToken(db: D1Database, userId: number): Promise<string> {
  const token = randomHex(32);
  const now = new Date();
  await db.batch([
    db.prepare(`UPDATE password_reset_tokens SET used_at=? WHERE user_id=? AND used_at IS NULL`)
      .bind(now.toISOString(), userId),
    db.prepare(
      `INSERT INTO password_reset_tokens (token_hash,user_id,expires_at,created_at) VALUES (?,?,?,?)`
    ).bind(
      await sha256Hex(token),
      userId,
      new Date(now.getTime() + 60 * 60 * 1000).toISOString(),
      now.toISOString()
    ),
  ]);
  return token;
}

async function sendPasswordResetEmail(
  env: Env,
  email: string,
  displayName: string,
  token: string,
  request: Request
): Promise<void> {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    throw new Error('Resend API key and verified sender address are not configured.');
  }
  const resetUrl = `${secureAppUrl(request, env)}/?reset_token=${encodeURIComponent(token)}#/profile`;
  const safeName = displayName.replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[char] || char);
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [email],
      subject: 'Reset your HireHive password',
      html: `<p>Hi ${safeName},</p><p>Use this link to reset your HireHive password.</p><p><a href="${resetUrl}">Reset password</a></p><p>This link expires in one hour. If you did not request this, you can ignore this email.</p>`,
    }),
  });
  if (!response.ok) {
    console.error('Resend password reset email failed with status:', response.status);
    throw new Error('Email provider rejected the password reset message.');
  }
}

function parseCookies(request: Request): Record<string, string> {
  const result: Record<string, string> = {};
  const header = request.headers.get('Cookie') || '';
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    result[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return result;
}

async function getAuthUser(request: Request, env: Env): Promise<any | null> {
  const secret = env.SESSION_SECRET?.trim();
  if (!secret) return null;
  let token = '';
  const auth = request.headers.get('Authorization') || '';
  if (auth.startsWith('Bearer ')) token = auth.slice(7).trim();
  if (!token) token = parseCookies(request)[COOKIE_NAME] || '';
  const verified = token ? await verifySessionToken(token, secret) : null;
  if (!verified) return null;
  const row = await env.DB.prepare(
    `SELECT users.id, users.uid, users.email, users.display_name, users.role, users.education, users.discipline,
            users.target_role_id, users.locale, users.consent_json, users.email_verified_at,
            EXISTS (SELECT 1 FROM student_auth WHERE student_auth.user_id=users.id) AS has_mobile_login
     FROM users WHERE users.uid = ?`
  ).bind(verified.uid).first();
  if (row && isInternalEmail(row.email)) row.email = '';
  return row;
}

function mapUser(row: any, env?: Env): any {
  let consent = { aiInterviewContext: false, aiPortfolioDrafting: false, publicCertificateName: false };
  try {
    const parsed = JSON.parse(row.consent_json || '{}');
    consent = {
      aiInterviewContext: Boolean(parsed.aiInterviewContext),
      aiPortfolioDrafting: Boolean(parsed.aiPortfolioDrafting),
      publicCertificateName: Boolean(parsed.publicCertificateName),
    };
  } catch {}
  return {
    id: Number(row.id),
    uid: String(row.uid),
    email: isInternalEmail(row.email) ? '' : String(row.email),
    displayName: String(row.display_name),
    hasMobileLogin: Boolean(row.has_mobile_login),
    role: env && isAdmin(row, env) ? 'admin' : row.role,
    education: String(row.education || ''),
    discipline: String(row.discipline || 'software-it'),
    targetRoleId: String(row.target_role_id || 'frontend-dev'),
    locale: row.locale === 'kn' || row.locale === 'hi' ? row.locale : 'en',
    emailVerified: Boolean(row.email_verified_at),
    consent,
  };
}

function isAdmin(row: any, env: Env): boolean {
  const allowedEmails = (env.ADMIN_EMAILS || '').split(',').map((email) => email.trim().toLowerCase());
  return row?.role === 'admin' || allowedEmails.includes(String(row?.email || '').toLowerCase());
}

function secureAppUrl(request: Request, env: Env): string {
  const candidate = env.APP_URL?.trim() || new URL(request.url).origin;
  const parsed = new URL(candidate);
  if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
    throw new Error('APP_URL must use HTTPS.');
  }
  return parsed.origin;
}

async function sha256Hex(value: string): Promise<string> {
  return bytesToHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
}

async function sendVerificationEmail(
  env: Env,
  email: string,
  displayName: string,
  token: string,
  request: Request
): Promise<void> {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    throw new Error('Resend API key and verified sender address are not configured.');
  }
  const verifyUrl = `${secureAppUrl(request, env)}/api/auth/verify-email?token=${encodeURIComponent(token)}`;
  const safeName = displayName.replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[char] || char);
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [email],
      subject: 'Verify your HireHive email',
      html: `<p>Hi ${safeName},</p><p>Verify your HireHive email to complete account verification and qualify referral rewards.</p><p><a href="${verifyUrl}">Verify email address</a></p><p>This link expires in 24 hours.</p>`,
    }),
  });
  if (!response.ok) {
    console.error('Resend verification email failed with status:', response.status);
    throw new Error('Email provider rejected the verification message.');
  }
}

async function issueEmailVerification(db: D1Database, user: any, env: Env, request: Request): Promise<void> {
  const token = randomHex(32);
  const now = new Date();
  await db.batch([
    db.prepare(`UPDATE email_verification_tokens SET used_at=? WHERE user_id=? AND used_at IS NULL`).bind(now.toISOString(), user.id),
    db.prepare(
      `INSERT INTO email_verification_tokens (token_hash,user_id,expires_at,created_at) VALUES (?,?,?,?)`
    ).bind(await sha256Hex(token), user.id, new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(), now.toISOString()),
  ]);
  await sendVerificationEmail(env, String(user.email), String(user.display_name), token, request);
}

async function ensureReferralCode(db: D1Database, userId: number): Promise<string> {
  const existing = await db.prepare(`SELECT code FROM referral_codes WHERE user_id=?`).bind(userId).first<{ code: string }>();
  if (existing?.code) return existing.code;
  const code = randomHex(8).toUpperCase();
  await db.prepare(
    `INSERT OR IGNORE INTO referral_codes (user_id,code,created_at) VALUES (?,?,?)`
  ).bind(userId, code, new Date().toISOString()).run();
  const saved = await db.prepare(`SELECT code FROM referral_codes WHERE user_id=?`).bind(userId).first<{ code: string }>();
  if (!saved?.code) throw new Error('Could not create a unique referral code.');
  return saved.code;
}

async function getReferralSummary(db: D1Database, userId: number, request: Request, env: Env): Promise<any> {
  const code = await ensureReferralCode(db, userId);
  const summary = await db.prepare(
    `SELECT COUNT(*) AS total_referrals,
       SUM(CASE WHEN verified_at IS NOT NULL THEN 1 ELSE 0 END) AS successful_registrations,
       SUM(CASE WHEN status='pending_verification' THEN 1 ELSE 0 END) AS pending_verifications
     FROM referral_attributions WHERE referrer_user_id=?`
  ).bind(userId).first<any>();
  const balance = await db.prepare(
    `SELECT COALESCE(SUM(CASE WHEN entry_type='award' THEN amount_delta_paise ELSE 0 END),0) AS earned_paise,
       COALESCE(SUM(amount_delta_paise),0) AS balance_paise
     FROM referral_credit_ledger WHERE user_id=?`
  ).bind(userId).first<any>();
  const reservations = await db.prepare(
    `SELECT COALESCE(SUM(amount_paise),0) AS reserved_paise
     FROM referral_credit_reservations WHERE user_id=? AND status='reserved'`
  ).bind(userId).first<any>();
  const earnedPaise = Number(balance?.earned_paise || 0);
  const availablePaise = Math.max(0, Number(balance?.balance_paise || 0) - Number(reservations?.reserved_paise || 0));
  return {
    code,
    link: `${secureAppUrl(request, env)}/?ref=${encodeURIComponent(code)}#/profile`,
    totalReferrals: Number(summary?.total_referrals || 0),
    successfulRegistrations: Number(summary?.successful_registrations || 0),
    pendingVerifications: Number(summary?.pending_verifications || 0),
    earnedPaise,
    availablePaise,
    reservedPaise: Number(reservations?.reserved_paise || 0),
  };
}

async function getAvailableReferralCreditPaise(db: D1Database, userId: number): Promise<number> {
  const row = await db.prepare(
    `SELECT MAX(0,
       COALESCE((SELECT SUM(amount_delta_paise) FROM referral_credit_ledger WHERE user_id=?),0)
       - COALESCE((SELECT SUM(amount_paise) FROM referral_credit_reservations WHERE user_id=? AND status='reserved'),0)
     ) AS available_paise`
  ).bind(userId, userId).first<{ available_paise: number }>();
  return Number(row?.available_paise || 0);
}

async function reserveReferralCredit(
  db: D1Database,
  userId: number,
  idempotencyKey: string,
  amountPaise: number,
  now: string
): Promise<boolean> {
  if (amountPaise <= 0) return true;
  const result = await db.prepare(
    `INSERT INTO referral_credit_reservations (user_id,idempotency_key,amount_paise,status,created_at,updated_at)
     SELECT ?,?,?,'reserved',?,?
     WHERE ? <= MAX(0,
       COALESCE((SELECT SUM(amount_delta_paise) FROM referral_credit_ledger WHERE user_id=?),0)
       - COALESCE((SELECT SUM(amount_paise) FROM referral_credit_reservations WHERE user_id=? AND status='reserved'),0))
     ON CONFLICT(idempotency_key) DO NOTHING`
  ).bind(userId, idempotencyKey, amountPaise, now, now, amountPaise, userId, userId).run();
  return Number(result.meta.changes || 0) === 1;
}

function referralCreditSettlementStatements(
  db: D1Database,
  orderId: number,
  userId: number,
  now: string
): D1PreparedStatement[] {
  return [
    db.prepare(
      `UPDATE referral_credit_reservations SET status='consumed',updated_at=?
       WHERE order_id=? AND user_id=? AND status='reserved'
         AND EXISTS (SELECT 1 FROM payment_orders WHERE id=? AND status='paid')`
    ).bind(now, orderId, userId, orderId),
    db.prepare(
      `INSERT OR IGNORE INTO referral_credit_ledger
       (user_id,order_id,entry_type,amount_delta_paise,idempotency_key,reason,created_at)
       SELECT user_id,order_id,'spend',-amount_paise,'referral-spend:' || order_id,
         'Premium purchase using referral credits',?
       FROM referral_credit_reservations
       WHERE order_id=? AND user_id=? AND status='consumed'
         AND EXISTS (SELECT 1 FROM payment_orders WHERE id=? AND status='paid')`
    ).bind(now, orderId, userId, orderId),
  ];
}

async function releaseReferralCredit(db: D1Database, orderId: number, now: string): Promise<void> {
  await db.prepare(
    `UPDATE referral_credit_reservations SET status='released',updated_at=? WHERE order_id=? AND status='reserved'`
  ).bind(now, orderId).run();
}

async function awardPendingReferralCredits(db: D1Database, referrerUserId: number): Promise<void> {
  const now = new Date().toISOString();
  const plan = await db.prepare(
    `SELECT sp.code, sp.price_paise
     FROM user_subscriptions us JOIN subscription_plans sp ON sp.id=us.plan_id
     JOIN users u ON u.id=us.user_id
     WHERE us.user_id=? AND us.status IN ('active','cancelled')
       AND (us.expires_at IS NULL OR us.expires_at>?) AND sp.price_paise>0 AND u.email_verified_at IS NOT NULL
     ORDER BY us.id DESC LIMIT 1`
  ).bind(referrerUserId, now).first<any>();
  if (!plan) return;
  const pending = await db.prepare(
    `SELECT id FROM referral_attributions WHERE referrer_user_id=? AND status='pending_plan' ORDER BY id`
  ).bind(referrerUserId).all<{ id: number }>();
  for (const attribution of pending.results || []) {
    const rewardPaise = calculateReferralRewardPaise(Number(plan.price_paise));
    if (rewardPaise <= 0) continue;
    await db.batch([
      db.prepare(
        `UPDATE referral_attributions
         SET status='rewarded', reward_plan_code=?, reward_amount_paise=?, rewarded_at=?
         WHERE id=? AND status='pending_plan'`
      ).bind(plan.code, rewardPaise, now, attribution.id),
      db.prepare(
        `INSERT OR IGNORE INTO referral_credit_ledger
         (user_id,attribution_id,entry_type,amount_delta_paise,idempotency_key,reason,created_at)
         SELECT referrer_user_id,id,'award',?,'referral-award:' || id,'Verified referred student',?
         FROM referral_attributions WHERE id=? AND status='rewarded'
           AND NOT EXISTS (SELECT 1 FROM referral_credit_ledger WHERE idempotency_key='referral-award:' || id)`
      ).bind(rewardPaise, now, attribution.id),
    ]);
  }
}

async function seedPlans(db: D1Database): Promise<void> {
  const count = await db.prepare(`SELECT COUNT(*) AS count FROM subscription_plans`).first<{ count: number }>();
  if (count?.count) return;
  const now = new Date().toISOString();
  const plans = [
    ['free', 'Free Explorer', 'Core career readiness checks free forever', 0, 0, 1, { interviewSessionsPerMonth: 2, aiHintsPerMonth: 6, portfolioAiEnhancementsPerMonth: 2, projectAiPerMonth: 5, careerRecommendationsPerMonth: 4, allowedTemplates: ['minimal-professional', 'creative-portfolio'], canExportPdf: true, canPublishPortfolio: true }, ['Unlimited local browser Resume Roast scans']],
    ['monthly', 'Starter Monthly', 'Focused monthly interview & portfolio prep', 5900, 30, 2, { interviewSessionsPerMonth: 12, aiHintsPerMonth: 40, portfolioAiEnhancementsPerMonth: 15, projectAiPerMonth: 30, careerRecommendationsPerMonth: 20, allowedTemplates: ['minimal-professional', 'creative-portfolio', 'technical-developer', 'data-ai', 'business-management'], canExportPdf: true, canPublishPortfolio: true }, ['12 adaptive AI Interview Studio sessions per month']],
    ['half_yearly', 'Growth Semester', 'Best for semester placement preparation', 12900, 180, 3, { interviewSessionsPerMonth: 25, aiHintsPerMonth: 80, portfolioAiEnhancementsPerMonth: 35, projectAiPerMonth: 60, careerRecommendationsPerMonth: 40, allowedTemplates: ['minimal-professional', 'creative-portfolio', 'technical-developer', 'data-ai', 'business-management'], canExportPdf: true, canPublishPortfolio: true }, ['25 adaptive AI Interview Studio sessions per month']],
    ['yearly', 'Career Annual', 'Year-round placement & internship coaching', 19900, 365, 4, { interviewSessionsPerMonth: 50, aiHintsPerMonth: 160, portfolioAiEnhancementsPerMonth: 75, projectAiPerMonth: 120, careerRecommendationsPerMonth: 80, allowedTemplates: ['minimal-professional', 'creative-portfolio', 'technical-developer', 'data-ai', 'business-management'], canExportPdf: true, canPublishPortfolio: true }, ['50 adaptive AI Interview Studio sessions per month']],
  ];
  await db.batch(plans.map((p) => db.prepare(
    `INSERT INTO subscription_plans
      (code, name, tagline, price_paise, currency, billing_interval_days, quotas_json, features_json, is_active, sort_order, updated_at)
     VALUES (?, ?, ?, ?, 'INR', ?, ?, ?, 1, ?, ?)`
  ).bind(p[0], p[1], p[2], p[3], p[4], JSON.stringify(p[6]), JSON.stringify(p[7]), p[5], now)));
}

async function getEntitlements(db: D1Database, userId: number): Promise<any> {
  await seedPlans(db);
  const now = new Date();
  const nowIso = now.toISOString();
  await db.prepare(
    `UPDATE user_subscriptions SET status='expired', updated_at=? WHERE user_id=? AND status IN ('active','cancelled') AND expires_at IS NOT NULL AND expires_at <= ?`
  ).bind(nowIso, userId, nowIso).run();
  const active = await db.prepare(
    `SELECT us.status, us.starts_at, us.expires_at, sp.*
     FROM user_subscriptions us JOIN subscription_plans sp ON sp.id=us.plan_id
     WHERE us.user_id=? AND us.status IN ('active','cancelled')
       AND (us.expires_at IS NULL OR us.expires_at > ?)
     ORDER BY us.id DESC LIMIT 1`
  ).bind(userId, nowIso).first<any>();
  const free = await db.prepare(`SELECT * FROM subscription_plans WHERE code='free'`).first<any>();
  const row = active || free;
  const quotas = JSON.parse(row.quotas_json || '{}');
  const periodKey = nowIso.slice(0, 7);
  const usageRows = await db.prepare(
    `SELECT feature_type, usage_count FROM ai_usage_records WHERE user_id=? AND period_key=?`
  ).bind(userId, periodKey).all<{ feature_type: string; usage_count: number }>();
  const usage = { interviewSessions: 0, aiHints: 0, portfolioAiEnhancements: 0, projectAi: 0, careerRecommendations: 0 };
  for (const r of usageRows.results || []) {
    if (r.feature_type === 'interview_session') usage.interviewSessions = r.usage_count;
    if (r.feature_type === 'interview_hint') usage.aiHints = r.usage_count;
    if (r.feature_type === 'portfolio_ai') usage.portfolioAiEnhancements = r.usage_count;
    if (r.feature_type === 'project_ai') usage.projectAi = r.usage_count;
    if (r.feature_type === 'career_recommendations') usage.careerRecommendations = r.usage_count;
  }
  return {
    plan: {
      id: row.id,
      code: row.code,
      name: row.name,
      tagline: row.tagline,
      pricePaise: row.price_paise,
      currency: row.currency,
      billingIntervalDays: row.billing_interval_days,
      quotas,
      features: JSON.parse(row.features_json || '[]'),
      isActive: Boolean(row.is_active),
      sortOrder: row.sort_order,
    },
    subscriptionStatus: active ? active.status : 'free',
    startsAt: active?.starts_at || null,
    expiresAt: active?.expires_at || null,
    periodKey,
    usage,
    remaining: {
      interviewSessions: Math.max(0, quotas.interviewSessionsPerMonth - usage.interviewSessions),
      aiHints: Math.max(0, quotas.aiHintsPerMonth - usage.aiHints),
      portfolioAiEnhancements: Math.max(0, quotas.portfolioAiEnhancementsPerMonth - usage.portfolioAiEnhancements),
      projectAi: Math.max(0, quotas.projectAiPerMonth - usage.projectAi),
      careerRecommendations: Math.max(0, quotas.careerRecommendationsPerMonth - usage.careerRecommendations),
    },
  };
}

function forbiddenWebhookMutation(request: Request): boolean {
  return !['GET', 'HEAD', 'OPTIONS'].includes(request.method);
}

type AiQuotaFeature =
  | 'interview_session'
  | 'interview_hint'
  | 'portfolio_ai'
  | 'career_recommendations'
  | 'project_ai';

async function consumeWorkerAiQuota(
  db: D1Database,
  userId: number,
  feature: AiQuotaFeature
): Promise<{ allowed: boolean; snapshot: any; limit: number }> {
  const snapshot = await getEntitlements(db, userId);
  const quotaByFeature: Record<AiQuotaFeature, { limit: number; used: number }> = {
    interview_session: {
      limit: Number(snapshot.plan.quotas.interviewSessionsPerMonth) || 0,
      used: snapshot.usage.interviewSessions,
    },
    interview_hint: {
      limit: Number(snapshot.plan.quotas.aiHintsPerMonth) || 0,
      used: snapshot.usage.aiHints,
    },
    portfolio_ai: {
      limit: Number(snapshot.plan.quotas.portfolioAiEnhancementsPerMonth) || 0,
      used: snapshot.usage.portfolioAiEnhancements,
    },
    career_recommendations: {
      limit: Number(snapshot.plan.quotas.careerRecommendationsPerMonth) || 0,
      used: snapshot.usage.careerRecommendations,
    },
    project_ai: {
      limit: Number(snapshot.plan.quotas.projectAiPerMonth) || 0,
      used: snapshot.usage.projectAi,
    },
  };
  const quota = quotaByFeature[feature];
  if (quota.used >= quota.limit) {
    return { allowed: false, snapshot, limit: quota.limit };
  }

  const now = new Date().toISOString();
  const statement = consumeQuotaStmt(userId, feature, snapshot.periodKey, quota.limit, now);
  const consumed = await db.prepare(statement.sql).bind(...statement.params).first<{ usage_count: number }>();
  const updatedSnapshot = await getEntitlements(db, userId);
  return { allowed: Boolean(consumed), snapshot: updatedSnapshot, limit: quota.limit };
}

async function isAiRateLimited(env: Env, request: Request, route: string, limit: number): Promise<boolean> {
  const ip = request.headers.get('CF-Connecting-IP')
    || request.headers.get('X-Forwarded-For')?.split(',')[0].trim()
    || 'unknown';
  const ipHash = await sha256Hex(ip);
  const statement = rateLimitStmt(`ai:${route}:${ipHash}`, 60_000, Date.now());
  const result = await env.DB.prepare(statement.sql).bind(...statement.params).first<{ count: number }>();
  return Number(result?.count || 0) > limit;
}

async function readJsonObject(request: Request): Promise<Record<string, unknown> | null> {
  let value: unknown;
  try {
    value = await request.json();
  } catch {
    return null;
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function sanitizeInterviewTranscript(value: unknown, limit: number): { speaker: string; content: string }[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, limit).flatMap((turn) => {
    if (!turn || typeof turn !== 'object' || Array.isArray(turn)) return [];
    const item = turn as Record<string, unknown>;
    const content = clamp(item.content, 900);
    if (!content) return [];
    return [{
      id: clamp(item.id, 80),
      speaker: item.speaker === 'student' ? 'student' : 'interviewer',
      modality: clamp(item.modality, 30) || 'text',
      content,
      questionCategory: clamp(item.questionCategory, 50),
      focusArea: clamp(item.focusArea, 100),
      timestamp: clamp(item.timestamp, 40),
    }];
  });
}

interface WorkerCareerRecommendation {
  category: string;
  title: string;
  rationale: string;
  careerGoal: string;
  nextStep: string;
  priorityRank: number;
  actionRoute: string;
  actionLabel: string;
}

async function buildWorkerStudentContext(db: D1Database, userId: number): Promise<{
  summary: string;
  roleTitle: string;
  matchedSkills: string[];
  missingSkills: string[];
  projectCount: number;
}> {
  const [user, progress, interviews, projects, portfolio] = await Promise.all([
    db.prepare(`SELECT display_name,education,discipline,target_role_id FROM users WHERE id=?`).bind(userId).first<any>(),
    db.prepare(`SELECT last_roast_json,skill_gap_json,course_progress_json,saved_certs_json FROM workspace_progress WHERE user_id=?`).bind(userId).first<any>(),
    db.prepare(`SELECT role_title,overall_score,status FROM interview_sessions WHERE user_id=? ORDER BY created_at DESC LIMIT 5`).bind(userId).all<any>(),
    db.prepare(`SELECT title,track,status,progress_percent FROM student_projects WHERE user_id=? ORDER BY updated_at DESC LIMIT 5`).bind(userId).all<any>(),
    db.prepare(`SELECT visibility,template FROM portfolios WHERE user_id=?`).bind(userId).first<any>(),
  ]);
  const latestRoast = progress?.last_roast_json ? JSON.parse(progress.last_roast_json) : null;
  const matchedSkills = Array.isArray(latestRoast?.matchedSkills)
    ? latestRoast.matchedSkills.filter((skill: unknown): skill is string => typeof skill === 'string').slice(0, 30)
    : [];
  const missingSkills = Array.isArray(latestRoast?.missingMustHaves)
    ? latestRoast.missingMustHaves.filter((skill: unknown): skill is string => typeof skill === 'string').slice(0, 30)
    : [];
  const roleTitle = clampString(latestRoast?.roleTitle, 120)
    || clampString(user?.target_role_id, 120)
    || 'Target Role';
  const projectRows = projects.results || [];
  return {
    roleTitle,
    matchedSkills,
    missingSkills,
    projectCount: Number(projectRows.length),
    summary: JSON.stringify({
      education: user?.education || '',
      discipline: user?.discipline || 'software-it',
      targetRoleId: user?.target_role_id || '',
      roleTitle,
      latestResumeScore: latestRoast?.totalScore ?? null,
      matchedSkills,
      missingMustHaves: missingSkills,
      recentInterviews: interviews.results || [],
      projects: projectRows,
      portfolioPublished: portfolio?.visibility === 'public',
    }),
  };
}

function buildWorkerDeterministicRecommendations(context: Awaited<ReturnType<typeof buildWorkerStudentContext>>): WorkerCareerRecommendation[] {
  const recommendations: WorkerCareerRecommendation[] = [];
  if (context.missingSkills.length > 0) {
    recommendations.push({
      category: 'missing-skill',
      title: `Close Priority Skill Gap: ${context.missingSkills.slice(0, 2).join(', ')}`,
      rationale: `Resume analysis flagged ${context.missingSkills.slice(0, 3).join(', ')} as missing skills for ${context.roleTitle}.`,
      careerGoal: context.roleTitle,
      nextStep: 'Review the Job Gap Meter and attach evidence for one priority skill.',
      priorityRank: 1,
      actionRoute: 'job-gap',
      actionLabel: 'Open Job Gap Meter',
    });
  }
  if (context.projectCount === 0) {
    recommendations.push({
      category: 'project',
      title: 'Start a Guided Project Lab Build',
      rationale: 'A completed project gives you evidence to discuss in interviews and show in your portfolio.',
      careerGoal: context.roleTitle,
      nextStep: 'Choose a project template and complete its first milestone.',
      priorityRank: recommendations.length + 1,
      actionRoute: 'project-lab',
      actionLabel: 'Open Project Lab',
    });
  }
  recommendations.push({
    category: 'interview-prep',
    title: `Practice a ${context.roleTitle} Mock Interview`,
    rationale: 'Structured practice helps you explain your skills and project decisions clearly.',
    careerGoal: context.roleTitle,
    nextStep: 'Complete a practice session in Interview Studio and review the feedback.',
    priorityRank: recommendations.length + 1,
    actionRoute: 'interview-studio',
    actionLabel: 'Open Interview Studio',
  });
  recommendations.push({
    category: 'certification',
    title: 'Explore Verified Free Certifications',
    rationale: 'A relevant credential can provide additional evidence of skills you are building.',
    careerGoal: context.roleTitle,
    nextStep: 'Bookmark one verified certification that matches your target role.',
    priorityRank: recommendations.length + 1,
    actionRoute: 'certifications',
    actionLabel: 'Browse Certifications',
  });
  return recommendations;
}

function mapWorkerRecommendation(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    category: String(row.category),
    title: String(row.title),
    rationale: String(row.rationale),
    careerGoal: String(row.career_goal || ''),
    nextStep: String(row.next_step || ''),
    priorityRank: Number(row.priority_rank),
    actionRoute: String(row.action_route),
    actionLabel: String(row.action_label),
    status: String(row.status),
    source: String(row.source),
    createdAt: String(row.created_at),
  };
}

async function saveWorkerRecommendations(
  db: D1Database,
  userId: number,
  items: WorkerCareerRecommendation[],
  source: 'ai' | 'deterministic'
): Promise<void> {
  const now = new Date().toISOString();
  const statements = [
    db.prepare(`DELETE FROM career_recommendations WHERE user_id=? AND status='active'`).bind(userId),
    ...items.slice(0, 8).map((item, index) => db.prepare(
      `INSERT INTO career_recommendations
        (id,user_id,category,title,rationale,career_goal,next_step,priority_rank,action_route,action_label,status,source,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,'active',?,?,?)`
    ).bind(
      `rec-${Date.now()}-${randomHex(4)}`,
      userId,
      clampString(item.category, 40) || 'career-development',
      clampString(item.title, 160),
      clampString(item.rationale, 500),
      clampString(item.careerGoal, 140),
      clampString(item.nextStep, 300),
      Number(item.priorityRank) || index + 1,
      clampString(item.actionRoute, 40) || 'dashboard',
      clampString(item.actionLabel, 60) || 'Open',
      source,
      now,
      now
    )),
  ];
  await db.batch(statements);
}

async function hydrateWorkerProject(db: D1Database, row: Record<string, any>) {
  const [milestoneRows, updateRows] = await Promise.all([
    db.prepare(`SELECT * FROM project_milestones WHERE project_id=? ORDER BY sort_order ASC`).bind(String(row.id)).all<any>(),
    db.prepare(`SELECT * FROM project_updates WHERE project_id=? ORDER BY created_at DESC LIMIT 20`).bind(String(row.id)).all<any>(),
  ]);
  return {
    id: String(row.id),
    templateId: row.template_id ? String(row.template_id) : null,
    track: String(row.track),
    title: String(row.title),
    difficulty: String(row.difficulty),
    problemStatement: String(row.problem_statement || ''),
    objective: String(row.objective || ''),
    requiredSkills: JSON.parse(String(row.required_skills_json || '[]')),
    recommendedStack: JSON.parse(String(row.recommended_stack_json || '[]')),
    expectedOutput: String(row.expected_output || ''),
    estimatedHours: Number(row.estimated_hours || 12),
    testingRequirements: JSON.parse(String(row.testing_requirements_json || '[]')),
    portfolioGuidance: String(row.portfolio_guidance || ''),
    status: String(row.status),
    progressPercent: Number(row.progress_percent || 0),
    githubOrEvidenceUrl: String(row.github_or_evidence_url || ''),
    demoUrl: String(row.demo_url || ''),
    evidenceNotes: String(row.evidence_notes || ''),
    generatedDocs: String(row.generated_docs || ''),
    portfolioDescription: String(row.portfolio_description || ''),
    exportedToPortfolio: Boolean(row.exported_to_portfolio),
    showcasePublicly: Boolean(row.showcase_publicly),
    milestones: (milestoneRows.results || []).map((milestone) => ({
      id: Number(milestone.id),
      projectId: String(milestone.project_id),
      sortOrder: Number(milestone.sort_order),
      title: String(milestone.title),
      deliverable: String(milestone.deliverable || ''),
      completed: Boolean(milestone.completed),
      completedAt: milestone.completed_at ? String(milestone.completed_at) : null,
    })),
    updates: (updateRows.results || []).map((update) => ({
      id: Number(update.id),
      projectId: String(update.project_id),
      kind: String(update.kind),
      promptText: String(update.prompt_text || ''),
      content: String(update.content),
      createdAt: String(update.created_at),
    })),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

async function handleAiApiRequest(request: Request, env: Env, pathname: string): Promise<Response | null> {
  const routeLimits: Record<string, number> = {
    '/api/ai/interview/start': 20,
    '/api/ai/interview/hint': 30,
    '/api/ai/interview/answer': 40,
    '/api/ai/interview/feedback': 20,
    '/api/ai/portfolio/draft': 20,
  };
  const rateLimit = routeLimits[pathname];
  if (request.method !== 'POST' || rateLimit === undefined) return null;

  const user = await getAuthUser(request, env);
  if (!user) return json({ code: 'UNAUTHORIZED', error: 'Please sign in.' }, 401);
  if (await isAiRateLimited(env, request, pathname.slice('/api/ai/'.length), rateLimit)) {
    return json({ code: 'RATE_LIMITED', error: 'Too many AI requests. Please wait and try again.' }, 429);
  }

  const ai = createGeminiClient(env.GEMINI_API_KEY);
  if (!ai) {
    return json({
      code: 'MISSING_KEY',
      error: 'Gemini API key is not configured in the Cloudflare Worker secrets.',
      entitlements: await getEntitlements(env.DB, Number(user.id)),
    }, 503);
  }

  const body = await readJsonObject(request);
  if (!body) return json({ code: 'VALIDATION_ERROR', error: 'A valid JSON request body is required.' }, 400);
  const userId = Number(user.id);
  const locale = clampString(body.locale, 10) || user.locale || 'en';

  if (pathname === '/api/ai/interview/start') {
    const roleId = clampString(body.roleId, 60) || 'software-dev';
    const roleTitle = clampString(body.roleTitle, 100);
    const roleFamily = clampString(body.roleFamily, 80);
    const industry = clampString(body.industry, 80) || 'General / Campus';
    const experienceLevel = clampString(body.experienceLevel, 40) || 'Fresher (0 yrs)';
    const interviewType = clampString(body.interviewType, 40) || 'Mixed';
    const difficulty = clampString(body.difficulty, 30) || 'Standard';
    const durationMinutes = Math.min(45, Math.max(5, Number(body.durationMinutes) || 20));
    const totalQuestions = Math.min(8, Math.max(3, Number(body.totalQuestions) || 5));
    const contextSummary = clampString(body.contextSummary, 1400);
    if (!roleTitle || !roleFamily) {
      return json({ code: 'VALIDATION_ERROR', error: 'Target role and discipline are required.' }, 400);
    }

    const quota = await consumeWorkerAiQuota(env.DB, userId, 'interview_session');
    if (!quota.allowed) {
      return json({
        code: 'QUOTA_EXCEEDED',
        error: `Monthly AI interview limit reached (${quota.limit} on ${quota.snapshot.plan.name}). Upgrade your plan or use Offline Demo Mode.`,
        entitlements: quota.snapshot,
      }, 402);
    }

    try {
      const parsed = await generateInterviewStart(ai, {
        roleTitle,
        roleFamily,
        industry,
        experienceLevel,
        interviewType,
        difficulty,
        durationMinutes,
        totalQuestions,
        locale,
        contextSummary,
      });
      const sessionId = `int-${Date.now()}-${randomHex(4)}`;
      const now = new Date().toISOString();
      const greeting = String(parsed.greeting || 'Welcome to your practice session.');
      const question = String(parsed.question || '');
      const firstTurn = {
        id: `turn-1-${Date.now()}`,
        speaker: 'interviewer',
        modality: 'text',
        content: `${greeting}\n\n${question}`,
        questionCategory: String(parsed.questionCategory || 'technical'),
        focusArea: String(parsed.focusArea || 'Role readiness'),
        timestamp: now,
      };
      await env.DB.prepare(
        `INSERT INTO interview_sessions
          (id,user_id,role_id,role_title,role_family,industry,experience_level,interview_type,difficulty,duration_minutes,total_questions,locale,mode,status,turns_json,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'live-ai','in-progress',?,?,?)`
      ).bind(
        sessionId,
        userId,
        roleId,
        roleTitle,
        roleFamily,
        industry,
        experienceLevel,
        interviewType,
        difficulty,
        durationMinutes,
        totalQuestions,
        locale,
        JSON.stringify([firstTurn]),
        now,
        now
      ).run();
      return json({
        sessionId,
        greeting,
        question,
        questionCategory: String(parsed.questionCategory || 'technical'),
        focusArea: String(parsed.focusArea || 'Role readiness'),
        entitlements: quota.snapshot,
      });
    } catch {
      console.error('Gemini interview-start request failed.');
      return json({
        code: 'UPSTREAM_ERROR',
        error: 'Unable to generate an interview question right now. Please retry or use Offline Demo Mode.',
        entitlements: quota.snapshot,
      }, 502);
    }
  }

  if (pathname === '/api/ai/interview/hint') {
    const roleTitle = clampString(body.roleTitle, 100);
    const industry = clampString(body.industry, 80) || 'General';
    const question = clampString(body.question, 800);
    if (!question) {
      return json({ code: 'VALIDATION_ERROR', error: 'Current question is required for a hint.' }, 400);
    }
    const quota = await consumeWorkerAiQuota(env.DB, userId, 'interview_hint');
    if (!quota.allowed) {
      return json({
        code: 'QUOTA_EXCEEDED',
        error: `Monthly AI hint limit reached (${quota.limit} on ${quota.snapshot.plan.name}). Upgrade to unlock more hints.`,
        entitlements: quota.snapshot,
      }, 402);
    }
    try {
      const parsed = await generateInterviewHint(ai, { roleTitle, industry, question, locale });
      return json({
        hint: String(parsed.hint || ''),
        keyConceptsToConsider: Array.isArray(parsed.keyConceptsToConsider) ? parsed.keyConceptsToConsider : [],
        entitlements: quota.snapshot,
      });
    } catch {
      console.error('Gemini interview-hint request failed.');
      return json({ code: 'UPSTREAM_ERROR', error: 'Unable to fetch a hint right now.' }, 502);
    }
  }

  if (pathname === '/api/ai/interview/answer') {
    const sessionId = clampString(body.sessionId, 80);
    const roleTitle = clampString(body.roleTitle, 100);
    const industry = clampString(body.industry, 80) || 'General / Campus';
    const experienceLevel = clampString(body.experienceLevel, 40) || 'Fresher (0 yrs)';
    const interviewType = clampString(body.interviewType, 40) || 'Mixed';
    const difficulty = clampString(body.difficulty, 30) || 'Standard';
    const currentIndex = Math.max(1, Number(body.currentIndex) || 1);
    const totalQuestions = Math.min(8, Math.max(3, Number(body.totalQuestions) || 5));
    const latestAnswer = clampString(body.latestAnswer, 2500);
    const transcript = sanitizeInterviewTranscript(body.transcript, 14);
    if (!roleTitle || !latestAnswer) {
      return json({ code: 'VALIDATION_ERROR', error: 'Please write an answer before submitting.' }, 400);
    }
    try {
      const parsed = await generateInterviewAnswerAndNext(ai, {
        roleTitle,
        industry,
        experienceLevel,
        interviewType,
        difficulty,
        locale,
        currentIndex,
        totalQuestions,
        latestAnswer,
        transcript,
      });
      const completed = currentIndex >= totalQuestions;
      if (sessionId) {
        const update = await env.DB.prepare(
          `UPDATE interview_sessions SET turns_json=?,updated_at=? WHERE id=? AND user_id=?`
        ).bind(JSON.stringify(transcript), new Date().toISOString(), sessionId, userId).run();
        if (Number(update.meta.changes || 0) === 0) {
          return json({ code: 'NOT_FOUND', error: 'Interview session was not found.' }, 404);
        }
      }
      return json({
        turnEvaluation: parsed.turnEvaluation || {
          turnScore: 70,
          strengthNote: 'Response recorded.',
          improvementTip: 'Consider grounding your explanation in one concrete tool or step.',
        },
        acknowledgement: String(parsed.acknowledgement || 'Thank you for sharing that response.'),
        nextQuestion: completed ? '' : String(parsed.nextQuestion || ''),
        questionCategory: String(parsed.questionCategory || 'behavioral'),
        focusArea: String(parsed.focusArea || 'Problem-solving'),
        completed,
      });
    } catch {
      console.error('Gemini interview-answer request failed.');
      return json({ code: 'UPSTREAM_ERROR', error: 'Unable to evaluate your answer right now. Please retry.' }, 502);
    }
  }

  if (pathname === '/api/ai/interview/feedback') {
    const sessionId = clampString(body.sessionId, 80);
    const roleTitle = clampString(body.roleTitle, 100);
    const industry = clampString(body.industry, 80) || 'General / Campus';
    const experienceLevel = clampString(body.experienceLevel, 40) || 'Fresher (0 yrs)';
    const interviewType = clampString(body.interviewType, 40) || 'Mixed';
    const difficulty = clampString(body.difficulty, 30) || 'Standard';
    const transcript = sanitizeInterviewTranscript(body.transcript, 24);
    if (!roleTitle || transcript.length === 0) {
      return json({ code: 'VALIDATION_ERROR', error: 'Transcript is required for evaluation.' }, 400);
    }
    try {
      const report = await generateInterviewEvaluationReport(ai, {
        roleTitle,
        industry,
        experienceLevel,
        interviewType,
        difficulty,
        locale,
        transcript,
      });
      const overallScore = Math.min(100, Math.max(0, Number(report.overallScore) || 0));
      if (sessionId) {
        const update = await env.DB.prepare(
          `UPDATE interview_sessions SET status='completed',turns_json=?,feedback_json=?,overall_score=?,updated_at=? WHERE id=? AND user_id=?`
        ).bind(
          JSON.stringify(transcript),
          JSON.stringify(report),
          overallScore,
          new Date().toISOString(),
          sessionId,
          userId
        ).run();
        if (Number(update.meta.changes || 0) === 0) {
          return json({ code: 'NOT_FOUND', error: 'Interview session was not found.' }, 404);
        }
      }
      return json({
        feedback: { ...report, overallScore },
        entitlements: await getEntitlements(env.DB, userId),
      });
    } catch {
      console.error('Gemini interview-feedback request failed.');
      return json({ code: 'UPSTREAM_ERROR', error: 'Unable to compile interview evaluation right now.' }, 502);
    }
  }

  if (pathname === '/api/ai/portfolio/draft') {
    if (body.explicitConsent !== true) {
      return json({ code: 'CONSENT_REQUIRED', error: 'Explicit user approval is required before AI enhancement.' }, 400);
    }
    const facts = body.facts;
    if (!facts || typeof facts !== 'object' || Array.isArray(facts)) {
      return json({ code: 'VALIDATION_ERROR', error: 'User-supplied portfolio facts are required.' }, 400);
    }
    const quota = await consumeWorkerAiQuota(env.DB, userId, 'portfolio_ai');
    if (!quota.allowed) {
      return json({
        code: 'QUOTA_EXCEEDED',
        error: `Monthly AI portfolio enhancement limit reached (${quota.limit} on ${quota.snapshot.plan.name}). Upgrade your plan for more credits.`,
        entitlements: quota.snapshot,
      }, 402);
    }
    try {
      const suggestions = await generatePortfolioSuggestions(ai, {
        locale,
        facts: facts as Record<string, unknown>,
      });
      return json({ suggestions, entitlements: quota.snapshot });
    } catch {
      console.error('Gemini portfolio-draft request failed.');
      return json({
        code: 'UPSTREAM_ERROR',
        error: 'Unable to enhance the portfolio right now.',
        entitlements: quota.snapshot,
      }, 502);
    }
  }

  return null;
}

function workerStringArray(value: unknown, itemLimit: number, itemLength: number): string[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, itemLimit)
    .map((item) => clampString(item, itemLength))
    .filter(Boolean);
}

async function handlePhase3ApiRequest(request: Request, env: Env, pathname: string): Promise<Response | null> {
  const projectPath = pathname.match(/^\/api\/projects\/([^/]+)(\/assistant)?$/);
  const recommendationPath = pathname.match(/^\/api\/recommendations\/([^/]+)$/);
  const isProjectCollection = pathname === '/api/projects';
  const isRecommendationCollection = pathname === '/api/recommendations';
  const isRecommendationGenerate = pathname === '/api/recommendations/generate';
  const isJobMatch = pathname === '/api/jobs/match';
  if (!projectPath && !isProjectCollection && !recommendationPath && !isRecommendationCollection
    && !isRecommendationGenerate && !isJobMatch) return null;

  const user = await getAuthUser(request, env);
  if (!user) return json({ code: 'UNAUTHORIZED', error: 'Please sign in.' }, 401);
  const userId = Number(user.id);
  const now = new Date().toISOString();
  const ai = createGeminiClient(env.GEMINI_API_KEY);

  if (isRecommendationCollection && request.method === 'GET') {
    let rows = await env.DB.prepare(
      `SELECT * FROM career_recommendations WHERE user_id=? AND status!='irrelevant' ORDER BY priority_rank ASC,created_at DESC`
    ).bind(userId).all<Record<string, unknown>>();
    if ((rows.results || []).length === 0) {
      const context = await buildWorkerStudentContext(env.DB, userId);
      await saveWorkerRecommendations(env.DB, userId, buildWorkerDeterministicRecommendations(context), 'deterministic');
      rows = await env.DB.prepare(
        `SELECT * FROM career_recommendations WHERE user_id=? AND status!='irrelevant' ORDER BY priority_rank ASC,created_at DESC`
      ).bind(userId).all<Record<string, unknown>>();
    }
    return json({ recommendations: (rows.results || []).map(mapWorkerRecommendation) });
  }

  if (isRecommendationGenerate && request.method === 'POST') {
    if (await isAiRateLimited(env, request, 'recommendations', 15)) {
      return json({ code: 'RATE_LIMITED', error: 'Too many recommendation requests. Please wait and try again.' }, 429);
    }
    const context = await buildWorkerStudentContext(env.DB, userId);
    let recommendations = buildWorkerDeterministicRecommendations(context);
    let source: 'ai' | 'deterministic' = 'deterministic';
    let entitlements = await getEntitlements(env.DB, userId);
    if (ai) {
      const quota = await consumeWorkerAiQuota(env.DB, userId, 'career_recommendations');
      if (!quota.allowed) {
        return json({
          code: 'QUOTA_EXCEEDED',
          error: `Monthly AI Career Recommendation limit reached (${quota.limit}).`,
          entitlements: quota.snapshot,
        }, 402);
      }
      entitlements = quota.snapshot;
      try {
        const generated = await generateCareerRecommendations(ai, {
          locale: user.locale || 'en',
          contextSummary: context.summary,
        });
        if (Array.isArray(generated?.recommendations) && generated.recommendations.length > 0) {
          const generatedRecommendations = generated.recommendations.slice(0, 8).flatMap((item: unknown, index: number) => {
            if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
            const recommendation = item as Record<string, unknown>;
            const title = clampString(recommendation.title, 160);
            const rationale = clampString(recommendation.rationale, 500);
            if (!title || !rationale) return [];
            return [{
              category: clampString(recommendation.category, 40) || 'career-development',
              title,
              rationale,
              careerGoal: clampString(recommendation.careerGoal, 140),
              nextStep: clampString(recommendation.nextStep, 300),
              priorityRank: Number(recommendation.priorityRank) || index + 1,
              actionRoute: clampString(recommendation.actionRoute, 40) || 'dashboard',
              actionLabel: clampString(recommendation.actionLabel, 60) || 'Open',
            }];
          });
          if (generatedRecommendations.length > 0) {
            recommendations = generatedRecommendations;
            source = 'ai';
          }
        }
      } catch {
        console.error('Gemini recommendation generation failed; using deterministic recommendations.');
      }
    }
    await saveWorkerRecommendations(env.DB, userId, recommendations, source);
    const rows = await env.DB.prepare(
      `SELECT * FROM career_recommendations WHERE user_id=? AND status!='irrelevant' ORDER BY priority_rank ASC,created_at DESC`
    ).bind(userId).all<Record<string, unknown>>();
    return json({
      source,
      entitlements: await getEntitlements(env.DB, userId) || entitlements,
      recommendations: (rows.results || []).map(mapWorkerRecommendation),
    });
  }

  if (recommendationPath && request.method === 'PATCH') {
    const id = clampString(recommendationPath[1], 80);
    const body = await readJsonObject(request);
    const status = clampString(body?.status, 30);
    if (!['active', 'saved', 'completed', 'irrelevant'].includes(status)) {
      return json({ code: 'VALIDATION_ERROR', error: 'Invalid recommendation status.' }, 400);
    }
    await env.DB.prepare(
      `UPDATE career_recommendations SET status=?,updated_at=? WHERE id=? AND user_id=?`
    ).bind(status, now, id, userId).run();
    return json({ ok: true });
  }

  if (isJobMatch && request.method === 'POST') {
    if (await isAiRateLimited(env, request, 'jobs-match', 20)) {
      return json({ code: 'RATE_LIMITED', error: 'Too many job-match requests. Please wait and try again.' }, 429);
    }
    const body = await readJsonObject(request);
    if (!body) return json({ code: 'VALIDATION_ERROR', error: 'A valid JSON request body is required.' }, 400);
    const jobId = clampString(body.jobId, 80);
    const jobTitle = clampString(body.role, 120);
    const company = clampString(body.company, 120);
    const jobSkills = workerStringArray(body.skills, 50, 60);
    const jobDescription = clampString(body.description || body.eligibility, 1500);
    if (!jobTitle || !company) {
      return json({ code: 'VALIDATION_ERROR', error: 'Job details required for match analysis.' }, 400);
    }

    const context = await buildWorkerStudentContext(env.DB, userId);
    const studentSkillLower = new Set(context.matchedSkills.map((skill) => skill.toLowerCase()));
    const matchingSkills = jobSkills.filter((skill) => studentSkillLower.has(skill.toLowerCase()));
    const missingSkills = jobSkills.filter((skill) => !studentSkillLower.has(skill.toLowerCase()));
    const baseScore = jobSkills.length > 0 ? Math.round((matchingSkills.length / jobSkills.length) * 100) : 50;
    let match = {
      matchScore: baseScore,
      summary: `Matched ${matchingSkills.length} of ${jobSkills.length} listed skills based on your recorded profile.`,
      matchingSkills,
      missingSkills,
      resumeSuggestions: missingSkills.length > 0
        ? [`Highlight concrete project or coursework evidence for ${missingSkills.slice(0, 3).join(', ')}.`]
        : ['Tailor your top resume summary bullet to mirror this role’s core deliverables.'],
      interviewPrepTips: [`Prepare 1 STAR story demonstrating ${jobSkills[0] || jobTitle} problem-solving.`],
    };
    if (ai) {
      try {
        const generated = await generateJobMatchAnalysis(ai, {
          locale: user.locale || 'en',
          studentSummary: context.summary,
          jobTitle,
          company,
          jobSkills,
          jobDescription,
        });
        if (typeof generated?.matchScore === 'number') {
          match = {
            matchScore: Math.min(100, Math.max(0, generated.matchScore)),
            summary: clampString(generated.summary, 600) || match.summary,
            matchingSkills: workerStringArray(generated.matchingSkills, 50, 60),
            missingSkills: workerStringArray(generated.missingSkills, 50, 60),
            resumeSuggestions: workerStringArray(generated.resumeSuggestions, 10, 300),
            interviewPrepTips: workerStringArray(generated.interviewPrepTips, 10, 300),
          };
        }
      } catch {
        console.error('Gemini job-match analysis failed; using deterministic analysis.');
      }
    }
    if (jobId) {
      await env.DB.prepare(
        `UPDATE job_applications SET match_score=?,match_analysis_json=?,updated_at=? WHERE user_id=? AND job_id=?`
      ).bind(match.matchScore, JSON.stringify(match), now, userId, jobId).run();
    }
    return json({ match });
  }

  if (isProjectCollection && request.method === 'GET') {
    const rows = await env.DB.prepare(
      `SELECT * FROM student_projects WHERE user_id=? ORDER BY updated_at DESC`
    ).bind(userId).all<Record<string, any>>();
    return json({ projects: await Promise.all((rows.results || []).map((row) => hydrateWorkerProject(env.DB, row))) });
  }

  if (isProjectCollection && request.method === 'POST') {
    const body = await readJsonObject(request);
    if (!body) return json({ code: 'VALIDATION_ERROR', error: 'A valid JSON request body is required.' }, 400);
    const title = clampString(body.title, 140);
    const track = clampString(body.track, 60) || 'Web Development';
    if (!title) return json({ code: 'VALIDATION_ERROR', error: 'Project title is required.' }, 400);

    const id = `proj-${Date.now()}-${randomHex(3)}`;
    const defaultMilestones = [
      { title: 'Scope & Architecture Setup', deliverable: 'Repo + problem statement documented' },
      { title: 'Core Implementation', deliverable: 'Working prototype with core features' },
      { title: 'Testing & Documentation', deliverable: 'README + verification evidence' },
    ];
    const inputMilestones = Array.isArray(body.milestones) && body.milestones.length > 0
      ? body.milestones
      : defaultMilestones;
    const milestones = inputMilestones.slice(0, 30).flatMap((milestone) => {
      if (!milestone || typeof milestone !== 'object' || Array.isArray(milestone)) return [];
      const item = milestone as Record<string, unknown>;
      const milestoneTitle = clampString(item.title, 160);
      return milestoneTitle ? [{ title: milestoneTitle, deliverable: clampString(item.deliverable, 240) }] : [];
    });
    const statements = [
      env.DB.prepare(
        `INSERT INTO student_projects
          (id,user_id,template_id,track,title,difficulty,problem_statement,objective,required_skills_json,recommended_stack_json,expected_output,estimated_hours,testing_requirements_json,portfolio_guidance,status,progress_percent,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,'active',0,?,?)`
      ).bind(
        id,
        userId,
        clampString(body.templateId, 80) || null,
        track,
        title,
        clampString(body.difficulty, 30) || 'Beginner',
        clampString(body.problemStatement, 1000),
        clampString(body.objective, 800),
        JSON.stringify(workerStringArray(body.requiredSkills, 40, 80)),
        JSON.stringify(workerStringArray(body.recommendedStack, 40, 80)),
        clampString(body.expectedOutput, 600),
        Math.min(1000, Math.max(1, Number(body.estimatedHours) || 12)),
        JSON.stringify(workerStringArray(body.testingRequirements, 40, 300)),
        clampString(body.portfolioGuidance, 600),
        now,
        now
      ),
      ...milestones.map((milestone, index) => env.DB.prepare(
        `INSERT INTO project_milestones (project_id,sort_order,title,deliverable,completed) VALUES (?,?,?, ?,0)`
      ).bind(id, index + 1, milestone.title, milestone.deliverable)),
    ];
    await env.DB.batch(statements);
    const row = await env.DB.prepare(`SELECT * FROM student_projects WHERE id=? AND user_id=?`).bind(id, userId).first<Record<string, any>>();
    if (!row) throw new Error('Project creation completed without a project record.');
    return json({ project: await hydrateWorkerProject(env.DB, row) }, 201);
  }

  if (projectPath && projectPath[2] && request.method === 'POST') {
    const projectId = clampString(projectPath[1], 80);
    const body = await readJsonObject(request);
    const assistantModes = ['explain', 'architecture', 'debug', 'readme', 'interview-pitch'] as const;
    const mode = assistantModes.find((candidate) => candidate === body?.mode) || 'explain';
    const prompt = clampString(body?.prompt, 2500);
    if (!prompt) {
      return json({ code: 'VALIDATION_ERROR', error: 'Please enter a question or code snippet for the Project Assistant.' }, 400);
    }
    if (await isAiRateLimited(env, request, 'project-assistant', 25)) {
      return json({ code: 'RATE_LIMITED', error: 'Too many Project Assistant requests. Please wait and try again.' }, 429);
    }
    const row = await env.DB.prepare(
      `SELECT * FROM student_projects WHERE id=? AND user_id=?`
    ).bind(projectId, userId).first<Record<string, any>>();
    if (!row) return json({ code: 'NOT_FOUND', error: 'Project not found.' }, 404);

    let reply = '';
    let actionItems: string[] = [];
    let entitlements = await getEntitlements(env.DB, userId);
    if (ai) {
      const quota = await consumeWorkerAiQuota(env.DB, userId, 'project_ai');
      if (!quota.allowed) {
        return json({
          code: 'QUOTA_EXCEEDED',
          error: `Monthly AI Project Assistant limit reached (${quota.limit}).`,
          entitlements: quota.snapshot,
        }, 402);
      }
      entitlements = quota.snapshot;
      try {
        const result = await generateProjectAssistantResponse(ai, {
          locale: user.locale || 'en',
          projectTitle: String(row.title),
          track: String(row.track),
          objective: String(row.objective || row.problem_statement),
          stack: JSON.parse(String(row.recommended_stack_json || '[]')),
          mode,
          userPrompt: prompt,
        });
        reply = String(result.reply || '');
        actionItems = workerStringArray(result.actionItems, 8, 160);
      } catch {
        console.error('Gemini Project Assistant failed; using offline mentor guidance.');
      }
    }
    if (!reply) {
      reply = `Offline Mentor Guide (${mode}) for "${String(row.title)}": Focus on breaking "${prompt.slice(0, 120)}" into a testable input-process-output step, document your assumptions in your README, and verify edge cases before marking the milestone complete.`;
      actionItems = ['Define expected inputs & outputs', 'Verify one working test case', 'Log progress in your project notes'];
    }
    const formattedContent = actionItems.length > 0 ? `${reply}\n\nNext steps:\n- ${actionItems.join('\n- ')}` : reply;
    await env.DB.prepare(
      `INSERT INTO project_updates (project_id,kind,prompt_text,content,created_at) VALUES (?,'ai-assistant',?,?,?)`
    ).bind(projectId, `[${mode}] ${prompt}`, formattedContent, now).run();
    const updatedRow = await env.DB.prepare(`SELECT * FROM student_projects WHERE id=?`).bind(projectId).first<Record<string, any>>();
    if (!updatedRow) throw new Error('Project disappeared while saving assistant output.');
    return json({
      reply: formattedContent,
      project: await hydrateWorkerProject(env.DB, updatedRow),
      entitlements: await getEntitlements(env.DB, userId) || entitlements,
    });
  }

  if (projectPath && !projectPath[2] && request.method === 'PATCH') {
    const projectId = clampString(projectPath[1], 80);
    const body = await readJsonObject(request);
    if (!body) return json({ code: 'VALIDATION_ERROR', error: 'A valid JSON request body is required.' }, 400);
    const existing = await env.DB.prepare(
      `SELECT * FROM student_projects WHERE id=? AND user_id=?`
    ).bind(projectId, userId).first<Record<string, any>>();
    if (!existing) return json({ code: 'NOT_FOUND', error: 'Project not found.' }, 404);

    if (typeof body.toggleMilestoneId === 'number' && Number.isSafeInteger(body.toggleMilestoneId)) {
      const milestone = await env.DB.prepare(
        `SELECT id,completed FROM project_milestones WHERE id=? AND project_id=?`
      ).bind(body.toggleMilestoneId, projectId).first<{ id: number; completed: number }>();
      if (milestone) {
        const completed = milestone.completed ? 0 : 1;
        await env.DB.prepare(
          `UPDATE project_milestones SET completed=?,completed_at=? WHERE id=?`
        ).bind(completed, completed ? now : null, milestone.id).run();
      }
    }
    const milestoneRows = await env.DB.prepare(
      `SELECT completed FROM project_milestones WHERE project_id=?`
    ).bind(projectId).all<{ completed: number }>();
    const milestones = milestoneRows.results || [];
    const computedProgress = milestones.length > 0
      ? Math.round((milestones.filter((milestone) => Number(milestone.completed) === 1).length / milestones.length) * 100)
      : Math.max(0, Math.min(100, Number(body.progressPercent ?? existing.progress_percent) || 0));
    const requestedStatus = clampString(body.status, 20);
    const nextStatus = ['active', 'completed', 'paused'].includes(requestedStatus)
      ? requestedStatus
      : computedProgress === 100 ? 'completed' : String(existing.status);
    const updated = await env.DB.prepare(
      `UPDATE student_projects
       SET status=?,progress_percent=?,github_or_evidence_url=?,demo_url=?,evidence_notes=?,generated_docs=?,portfolio_description=?,exported_to_portfolio=?,updated_at=?
       WHERE id=? AND user_id=?`
    ).bind(
      nextStatus,
      computedProgress,
      body.githubOrEvidenceUrl !== undefined ? clampString(body.githubOrEvidenceUrl, 300) : String(existing.github_or_evidence_url || ''),
      body.demoUrl !== undefined ? clampString(body.demoUrl, 300) : String(existing.demo_url || ''),
      body.evidenceNotes !== undefined ? clampString(body.evidenceNotes, 2000) : String(existing.evidence_notes || ''),
      body.generatedDocs !== undefined ? clampString(body.generatedDocs, 4000) : String(existing.generated_docs || ''),
      body.portfolioDescription !== undefined ? clampString(body.portfolioDescription, 1200) : String(existing.portfolio_description || ''),
      body.exportedToPortfolio ? 1 : Number(existing.exported_to_portfolio || 0),
      now,
      projectId,
      userId
    ).run();
    if (Number(updated.meta.changes || 0) === 0) return json({ code: 'NOT_FOUND', error: 'Project not found.' }, 404);

    const noteText = clampString(body.noteText, 1200);
    if (noteText) {
      await env.DB.prepare(
        `INSERT INTO project_updates (project_id,kind,prompt_text,content,created_at) VALUES (?,'progress','',?,?)`
      ).bind(projectId, noteText, now).run();
    }
    if (body.exportToPortfolio === true) {
      const portfolio = await env.DB.prepare(
        `SELECT slug,template,data_json FROM portfolios WHERE user_id=?`
      ).bind(userId).first<{ slug: string; template: string; data_json: string }>();
      const baseData = portfolio ? JSON.parse(portfolio.data_json) : {
        slug: `student-${userId}`,
        template: 'minimal-professional',
        published: false,
        displayName: String(user.display_name || ''),
        projects: [],
      };
      const portfolioProjects: Record<string, unknown>[] = Array.isArray(baseData.projects) ? baseData.projects : [];
      if (!portfolioProjects.some((item) => item.id === projectId)) {
        portfolioProjects.push({
          id: projectId,
          title: String(existing.title),
          roleOrContext: String(existing.track),
          tools: JSON.parse(String(existing.recommended_stack_json || '[]')).join(', '),
          summary: String(body.portfolioDescription || existing.portfolio_description || existing.objective),
          outcome: String(existing.expected_output),
          url: String(body.githubOrEvidenceUrl || existing.github_or_evidence_url || ''),
        });
      }
      baseData.projects = portfolioProjects;
      baseData.updatedAt = now;
      await env.DB.prepare(
        `INSERT INTO portfolios (user_id,slug,template,visibility,data_json,updated_at)
         VALUES (?,?,?,'private',?,?)
         ON CONFLICT(user_id) DO UPDATE SET data_json=excluded.data_json,updated_at=excluded.updated_at`
      ).bind(
        userId,
        baseData.slug || `student-${userId}`,
        baseData.template || 'minimal-professional',
        JSON.stringify(baseData),
        now
      ).run();
      await env.DB.prepare(`UPDATE student_projects SET exported_to_portfolio=1 WHERE id=? AND user_id=?`)
        .bind(projectId, userId).run();
    }
    const updatedRow = await env.DB.prepare(
      `SELECT * FROM student_projects WHERE id=? AND user_id=?`
    ).bind(projectId, userId).first<Record<string, any>>();
    if (!updatedRow) throw new Error('Project update completed without a project record.');
    return json({ project: await hydrateWorkerProject(env.DB, updatedRow) });
  }

  if (projectPath && !projectPath[2] && request.method === 'DELETE') {
    await env.DB.prepare(`DELETE FROM student_projects WHERE id=? AND user_id=?`).bind(
      clampString(projectPath[1], 80),
      userId
    ).run();
    return json({ ok: true });
  }

  return null;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname;

    if (pathname.startsWith('/api/')) {
      const response = await handleApi(request, env);
      return response;
    }
    return env.ASSETS.fetch(request);
  },
};

async function handleApi(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname;

  if (
    pathname.startsWith('/api/auth/') &&
    !['GET', 'HEAD', 'OPTIONS'].includes(request.method) &&
    !sameOriginMutation(request)
  ) {
    return json({ code: 'CSRF_REJECTED', error: 'Request origin verification failed.' }, 403);
  }

  if (
    pathname.startsWith('/api/ai/') &&
    !['GET', 'HEAD', 'OPTIONS'].includes(request.method) &&
    !sameOriginMutation(request)
  ) {
    return json({ code: 'CSRF_REJECTED', error: 'Request origin verification failed.' }, 403);
  }

  if (
    (pathname === '/api/projects' || pathname.startsWith('/api/projects/')
      || pathname === '/api/jobs/match' || pathname === '/api/recommendations/generate'
      || /^\/api\/recommendations\/[^/]+$/.test(pathname)) &&
    !['GET', 'HEAD', 'OPTIONS'].includes(request.method) &&
    !sameOriginMutation(request)
  ) {
    return json({ code: 'CSRF_REJECTED', error: 'Request origin verification failed.' }, 403);
  }

  if (pathname === '/api/health') {
    return json({
      ok: true,
      aiConfigured: Boolean(env.GEMINI_API_KEY?.trim() && env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'),
      paymentConfigured: Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET),
      webhookConfigured: Boolean(env.RAZORPAY_WEBHOOK_SECRET),
      authenticated: Boolean(await getAuthUser(request, env)),
    });
  }

  const aiResponse = await handleAiApiRequest(request, env, pathname);
  if (aiResponse) return aiResponse;

  const phase3Response = await handlePhase3ApiRequest(request, env, pathname);
  if (phase3Response) return phase3Response;

  if (pathname === '/api/plans') {
    await seedPlans(env.DB);
    const plans = await env.DB.prepare(`SELECT * FROM subscription_plans WHERE is_active=1 ORDER BY sort_order`).all<any>();
    return json({ plans: (plans.results || []).map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      tagline: r.tagline,
      pricePaise: r.price_paise,
      currency: r.currency,
      billingIntervalDays: r.billing_interval_days,
      quotas: JSON.parse(r.quotas_json),
      features: JSON.parse(r.features_json),
      isActive: Boolean(r.is_active),
      sortOrder: r.sort_order,
    })) });
  }

  if (pathname === '/api/catalog/courses') return json({ courses: INITIAL_COURSES });
  if (pathname === '/api/catalog/certifications') return json({ certifications: INITIAL_CERTIFICATIONS });
  if (pathname === '/api/catalog/jobs') return json({ jobs: INITIAL_JOBS });

  if (pathname === '/api/auth/config' && request.method === 'GET') {
    return json({ googleClientId: env.GOOGLE_CLIENT_ID?.trim() || '' });
  }

  if (pathname === '/api/auth/google' && request.method === 'POST') {
    const origin = request.headers.get('Origin');
    if (origin) {
      try {
        if (new URL(origin).host !== new URL(request.url).host) {
          return json({ code: 'CSRF_REJECTED', error: 'Request origin verification failed.' }, 403);
        }
      } catch {
        return json({ code: 'CSRF_REJECTED', error: 'Request origin verification failed.' }, 403);
      }
    }

    const clientId = env.GOOGLE_CLIENT_ID?.trim();
    if (!clientId) {
      return json({ code: 'GOOGLE_SIGN_IN_NOT_CONFIGURED', error: 'Google sign-in is not configured.' }, 503);
    }
    const sessionSecret = env.SESSION_SECRET?.trim();
    if (!sessionSecret) {
      return json({ code: 'SESSION_NOT_CONFIGURED', error: 'SESSION_SECRET is not configured.' }, 503);
    }

    const ip = request.headers.get('CF-Connecting-IP')
      || request.headers.get('X-Forwarded-For')?.split(',')[0].trim()
      || 'unknown';
    const ipHash = await sha256Hex(ip);
    const rateLimit = rateLimitStmt(`google-auth:${ipHash}`, 60_000, Date.now());
    const rateResult = await env.DB.prepare(rateLimit.sql).bind(...rateLimit.params).first<{ count: number }>();
    if (Number(rateResult?.count || 0) > 20) {
      return json({ code: 'RATE_LIMITED', error: 'Too many sign-in attempts. Please wait a minute and try again.' }, 429);
    }

    const body = await request.json<any>().catch(() => null);
    const credential = clamp(body?.credential, 4096);
    if (!credential) {
      return json({ code: 'INVALID_TOKEN', error: 'A Google ID token is required.' }, 400);
    }

    let identity;
    try {
      identity = await verifyGoogleIdToken(credential, {
        clientId,
        getKeys: googleKeyFetcher,
      });
    } catch (error) {
      console.error('Google ID token verification is unavailable:', error);
      return json({ code: 'GOOGLE_VERIFICATION_UNAVAILABLE', error: 'Google sign-in is temporarily unavailable.' }, 503);
    }
    if (!identity) {
      return json({ code: 'INVALID_GOOGLE_TOKEN', error: 'Google could not verify this sign-in. Please try again.' }, 401);
    }

    const now = new Date().toISOString();
    const referralCode = clamp(body?.referralCode, 32).toUpperCase();
    const discipline = clamp(body?.discipline, 40) || 'software-it';
    const targetRoleId = clamp(body?.targetRoleId, 60) || 'frontend-dev';
    const education = clamp(body?.education, 160);
    const locale = body?.locale === 'kn' || body?.locale === 'hi' ? body.locale : 'en';
    const displayName = identity.name || identity.email.split('@')[0];

    let row = await env.DB.prepare(`SELECT * FROM users WHERE google_sub=?`).bind(identity.sub).first<any>();
    let created = false;
    let referrerUserId: number | null = null;

    if (!row) {
      row = await env.DB.prepare(`SELECT * FROM users WHERE email=?`).bind(identity.email).first<any>();
      if (row?.google_sub && row.google_sub !== identity.sub) {
        return json({ code: 'GOOGLE_ACCOUNT_MISMATCH', error: 'This email is already linked to a different Google account.' }, 409);
      }

      if (row) {
        await env.DB.prepare(
          `UPDATE users
           SET google_sub=?,email_verified_at=COALESCE(email_verified_at,?),picture_url=?,updated_at=?
           WHERE id=? AND google_sub IS NULL`
        ).bind(identity.sub, now, identity.picture, now, row.id).run();
        row = await env.DB.prepare(`SELECT * FROM users WHERE google_sub=?`).bind(identity.sub).first<any>();
        if (!row) {
          return json({ code: 'GOOGLE_ACCOUNT_LINK_FAILED', error: 'Could not link this Google account. Please try again.' }, 409);
        }
      } else {
        let referrer: { id: number; email: string } | null = null;
        if (referralCode) {
          referrer = await env.DB.prepare(
            `SELECT u.id,u.email FROM referral_codes rc JOIN users u ON u.id=rc.user_id
             WHERE rc.code=? AND u.role='student'`
          ).bind(referralCode).first<{ id: number; email: string }>();
          if (!referrer || referrer.email.toLowerCase() === identity.email) {
            return json({ code: 'INVALID_REFERRAL', error: 'This referral link is invalid or cannot be used for this account.' }, 400);
          }
          referrerUserId = referrer.id;
        }

        const uid = `hh_${crypto.randomUUID()}`;
        const insert = await env.DB.prepare(
          `INSERT INTO users
             (uid,google_sub,email,email_verified_at,display_name,picture_url,role,education,discipline,target_role_id,locale,consent_json,created_at,updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,'{}',?,?)
           ON CONFLICT DO NOTHING`
        ).bind(
          uid,
          identity.sub,
          identity.email,
          now,
          displayName,
          identity.picture,
          isAdmin({ email: identity.email }, env) ? 'admin' : 'student',
          education,
          discipline,
          targetRoleId,
          locale,
          now,
          now
        ).run();

        if (Number(insert.meta.changes || 0) === 1) {
          const userId = Number(insert.meta.last_row_id);
          await env.DB.prepare(
            `INSERT INTO workspace_progress (user_id,skill_gap_json,course_progress_json,saved_certs_json,updated_at)
             VALUES (?,'{}','{}','{}',?)`
          ).bind(userId, now).run();
          await ensureReferralCode(env.DB, userId);
          if (referrer) {
            await env.DB.prepare(
              `INSERT INTO referral_attributions
                 (referral_code,referrer_user_id,referred_user_id,status,created_at,verified_at)
               VALUES (?,?,?,'pending_plan',?,?)`
            ).bind(referralCode, referrer.id, userId, now, now).run();
          }
          row = await env.DB.prepare(`SELECT * FROM users WHERE id=?`).bind(userId).first<any>();
          created = true;
        } else {
          row = await env.DB.prepare(`SELECT * FROM users WHERE google_sub=?`).bind(identity.sub).first<any>();
          if (!row) {
            const existingEmail = await env.DB.prepare(`SELECT * FROM users WHERE email=?`).bind(identity.email).first<any>();
            if (!existingEmail || existingEmail.google_sub) {
              return json({ code: 'GOOGLE_ACCOUNT_CONFLICT', error: 'This Google account could not be linked to an existing account.' }, 409);
            }
            await env.DB.prepare(
              `UPDATE users SET google_sub=?,email_verified_at=COALESCE(email_verified_at,?),picture_url=?,updated_at=?
               WHERE id=? AND google_sub IS NULL`
            ).bind(identity.sub, now, identity.picture, now, existingEmail.id).run();
            row = await env.DB.prepare(`SELECT * FROM users WHERE google_sub=?`).bind(identity.sub).first<any>();
          }
          if (!row) {
            return json({ code: 'GOOGLE_ACCOUNT_CONFLICT', error: 'This Google account could not be linked. Please try again.' }, 409);
          }
        }
      }
    }

    if (!row) throw new Error('Google sign-in completed without a user record.');
    await env.DB.prepare(
      `UPDATE users SET email_verified_at=COALESCE(email_verified_at,?),picture_url=?,updated_at=? WHERE id=?`
    ).bind(now, identity.picture, now, row.id).run();
    row = await env.DB.prepare(
      `SELECT users.*, EXISTS (SELECT 1 FROM student_auth WHERE student_auth.user_id=users.id) AS has_mobile_login
       FROM users WHERE users.id=?`
    ).bind(row.id).first<any>();
    await ensureReferralCode(env.DB, Number(row.id));
    if (referrerUserId) await awardPendingReferralCredits(env.DB, referrerUserId);
    await awardPendingReferralCredits(env.DB, Number(row.id));

    const session = await createSessionToken(String(row.uid), sessionSecret);
    const secure = new URL(request.url).protocol === 'https:';
    const cookie = `${COOKIE_NAME}=${encodeURIComponent(session)}; Path=/; Max-Age=${SESSION_TTL_SECONDS}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
    return json({
      user: mapUser(row, env),
      entitlements: await getEntitlements(env.DB, Number(row.id)),
      created,
    }, 200, { 'Set-Cookie': cookie });
  }

  if (pathname === '/api/auth/me') {
    const row = await getAuthUser(request, env);
    if (!row) return json({ user: null, entitlements: null });
    return json({ user: mapUser(row, env), entitlements: await getEntitlements(env.DB, Number(row.id)) });
  }

  if (pathname === '/api/auth/verify-email' && request.method === 'GET') {
    const token = clamp(url.searchParams.get('token'), 128);
    if (!token) return json({ code: 'INVALID_TOKEN', error: 'Email verification token is required.' }, 400);
    const tokenHash = await sha256Hex(token);
    const now = new Date().toISOString();
    const tokenRow = await env.DB.prepare(
      `SELECT user_id FROM email_verification_tokens
       WHERE token_hash=? AND used_at IS NULL AND expires_at>?`
    ).bind(tokenHash, now).first<{ user_id: number }>();
    if (!tokenRow) return json({ code: 'INVALID_TOKEN', error: 'This verification link is invalid or expired. Request a new one.' }, 400);
    const claimed = await env.DB.prepare(
      `UPDATE email_verification_tokens SET used_at=? WHERE token_hash=? AND used_at IS NULL AND expires_at>?`
    ).bind(now, tokenHash, now).run();
    if (!claimed.meta.changes) return json({ code: 'INVALID_TOKEN', error: 'This verification link is invalid or expired. Request a new one.' }, 400);
    await env.DB.prepare(`UPDATE users SET email_verified_at=COALESCE(email_verified_at,?),updated_at=? WHERE id=?`)
      .bind(now, now, tokenRow.user_id).run();
    await env.DB.prepare(
      `UPDATE referral_attributions SET verified_at=?,status='pending_plan'
       WHERE referred_user_id=? AND status='pending_verification'`
    ).bind(now, tokenRow.user_id).run();
    const attribution = await env.DB.prepare(
      `SELECT referrer_user_id FROM referral_attributions WHERE referred_user_id=?`
    ).bind(tokenRow.user_id).first<{ referrer_user_id: number }>();
    await awardPendingReferralCredits(env.DB, tokenRow.user_id);
    if (attribution) await awardPendingReferralCredits(env.DB, attribution.referrer_user_id);
    const redirect = `${secureAppUrl(request, env)}/?email_verified=1#/profile`;
    return Response.redirect(redirect, 302);
  }

  if (pathname === '/api/auth/verification/resend' && request.method === 'POST') {
    const user = await getAuthUser(request, env);
    if (!user) return json({ code: 'UNAUTHORIZED', error: 'Please sign in first.' }, 401);
    const fullUser = await env.DB.prepare(`SELECT id, email, display_name, email_verified_at FROM users WHERE id=?`).bind(user.id).first<any>();
    if (fullUser?.email_verified_at) return json({ code: 'ALREADY_VERIFIED', error: 'This email address is already verified.' }, 409);
    if (fullUser && isInternalEmail(fullUser.email)) {
      return json({ code: 'EMAIL_NOT_AVAILABLE', error: 'Add an email address to your account before requesting email verification.' }, 409);
    }
    const latestToken = await env.DB.prepare(
      `SELECT created_at FROM email_verification_tokens WHERE user_id=? ORDER BY created_at DESC LIMIT 1`
    ).bind(user.id).first<{ created_at: string }>();
    if (latestToken && Date.now() - Date.parse(latestToken.created_at) < 60_000) {
      return json({ code: 'RATE_LIMITED', error: 'Wait one minute before requesting another verification email.' }, 429);
    }
    try {
      await issueEmailVerification(env.DB, fullUser, env, request);
      return json({ sent: true });
    } catch (error) {
      console.error('Could not send verification email:', error);
      return json({ code: 'VERIFICATION_EMAIL_FAILED', error: 'Could not send verification email. Check Resend configuration and try again.' }, 503);
    }
  }

  if (pathname === '/api/auth/email/link' && request.method === 'POST') {
    const user = await getAuthUser(request, env);
    if (!user) return json({ code: 'UNAUTHORIZED', error: 'Please sign in first.' }, 401);
    if (user.role !== 'student') return json({ code: 'FORBIDDEN', error: 'Student accounts only.' }, 403);
    if (await mobileAuthRateLimited(env, request, 'email-link', null)) {
      return json({ code: 'RATE_LIMITED', error: 'Too many email update attempts. Please wait a minute and try again.' }, 429);
    }
    const body = await request.json<any>().catch(() => null);
    const email = normalizeEmail(body?.email);
    if (!email) return json({ code: 'INVALID_EMAIL', error: 'Enter a valid email address.' }, 400);
    const mobileLogin = await env.DB.prepare(`SELECT 1 FROM student_auth WHERE user_id=?`).bind(user.id).first();
    if (!mobileLogin) {
      return json({ code: 'MOBILE_LOGIN_REQUIRED', error: 'Set up mobile login before adding an email address.' }, 409);
    }
    const account = await env.DB.prepare(`SELECT email,display_name,email_verified_at FROM users WHERE id=?`)
      .bind(user.id).first<{ email: string; display_name: string; email_verified_at: string | null }>();
    if (!account) return json({ code: 'USER_NOT_FOUND', error: 'Account was not found.' }, 404);
    if (!isInternalEmail(account.email) || account.email_verified_at) {
      return json({ code: 'EMAIL_ALREADY_SET', error: 'This account already has an email address. Contact support to change it.' }, 409);
    }
    const existing = await env.DB.prepare(`SELECT id FROM users WHERE lower(email)=? AND id<>?`)
      .bind(email, user.id).first();
    if (existing) return json({ code: 'EMAIL_ALREADY_REGISTERED', error: 'This email belongs to another account.' }, 409);
    const now = new Date().toISOString();
    try {
      const updated = await env.DB.prepare(
        `UPDATE users SET email=?,email_verified_at=NULL,updated_at=? WHERE id=? AND email=?`
      ).bind(email, now, user.id, account.email).run();
      if (!updated.meta.changes) {
        return json({ code: 'EMAIL_ALREADY_SET', error: 'This account already has an email address. Contact support to change it.' }, 409);
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes('users.email')) {
        return json({ code: 'EMAIL_ALREADY_REGISTERED', error: 'This email belongs to another account.' }, 409);
      }
      throw error;
    }
    let verificationEmailSent = false;
    try {
      const updatedAccount = { ...account, email, id: user.id };
      await issueEmailVerification(env.DB, updatedAccount, env, request);
      verificationEmailSent = true;
    } catch (error) {
      console.error('Could not send linked-account verification email:', error);
    }
    return json({ linked: true, verificationEmailSent });
  }

  if (pathname === '/api/auth/register' && request.method === 'POST') {
    const sessionSecret = env.SESSION_SECRET?.trim();
    if (!sessionSecret) {
      return json({ code: 'SESSION_NOT_CONFIGURED', error: 'Secure sessions are not configured.' }, 503);
    }
    const body = await request.json<any>().catch(() => null);
    const parsed = parseStudentRegistration(body);
    const mobileNumber = parsed.ok ? parsed.value.mobileNumber : normalizeMobileNumber(body?.mobileNumber);
    if (await mobileAuthRateLimited(env, request, 'register', mobileNumber)) {
      return json({ code: 'RATE_LIMITED', error: 'Too many registration attempts. Please wait a minute and try again.' }, 429);
    }
    if (!parsed.ok) {
      return json({ code: 'INVALID_REGISTRATION', error: parsed.error }, 400);
    }
    const input = parsed.value;
    const email = input.email || internalEmailForMobile(input.mobileNumber);
    const existingMobile = await env.DB.prepare(`SELECT user_id FROM student_auth WHERE mobile_e164=?`)
      .bind(input.mobileNumber).first<{ user_id: number }>();
    if (existingMobile) {
      return json({ code: 'MOBILE_ALREADY_REGISTERED', error: 'An account already uses this mobile number. Please log in instead.' }, 409);
    }
    if (input.email) {
      const existingEmail = await env.DB.prepare(`SELECT id FROM users WHERE lower(email)=?`)
        .bind(input.email).first<{ id: number }>();
      if (existingEmail) {
        return json({ code: 'EMAIL_ALREADY_REGISTERED', error: 'This email belongs to an existing account. Sign in to that account and add mobile login from your profile.' }, 409);
      }
    }

    let referrer: { id: number; email: string } | null = null;
    if (input.referralCode) {
      referrer = await env.DB.prepare(
        `SELECT u.id,u.email FROM referral_codes rc JOIN users u ON u.id=rc.user_id
         WHERE rc.code=? AND u.role='student'`
      ).bind(input.referralCode).first<{ id: number; email: string }>();
      if (!referrer || String(referrer.email).toLowerCase() === email.toLowerCase()) {
        return json({ code: 'INVALID_REFERRAL', error: 'This referral link is invalid or cannot be used for this account.' }, 400);
      }
    }

    const now = new Date().toISOString();
    const uid = `hh_${crypto.randomUUID()}`;
    const passwordHash = await hashPassword(input.password);
    const referralCode = randomHex(8).toUpperCase();
    const statements = [
      env.DB.prepare(
        `INSERT INTO users
           (uid,email,google_sub,display_name,role,education,discipline,target_role_id,locale,consent_json,email_verified_at,created_at,updated_at)
         VALUES (?, ?, NULL, ?, 'student', ?, 'software-it', 'frontend-dev', 'en', '{}', NULL, ?, ?)`
      ).bind(uid, email, input.fullName, `${input.degreeCourse} / Year ${input.currentYear}`, now, now),
      env.DB.prepare(
        `INSERT INTO student_auth (user_id,mobile_e164,password_hash,created_at,updated_at)
         SELECT id,?,?,?,? FROM users WHERE uid=?`
      ).bind(input.mobileNumber, passwordHash, now, now, uid),
      env.DB.prepare(
        `INSERT INTO student_registration_profiles
           (user_id,college_name,degree_course,department,current_year,graduation_year,city,updated_at)
         SELECT id,?,?,?,?,?,?,? FROM users WHERE uid=?`
      ).bind(input.collegeName, input.degreeCourse, input.department, input.currentYear, input.graduationYear, input.city, now, uid),
      env.DB.prepare(
        `INSERT INTO workspace_progress (user_id,skill_gap_json,course_progress_json,saved_certs_json,updated_at)
         SELECT id,'{}','{}','{}',? FROM users WHERE uid=?`
      ).bind(now, uid),
      env.DB.prepare(
        `INSERT INTO referral_codes (user_id,code,created_at)
         SELECT id,?,? FROM users WHERE uid=?`
      ).bind(referralCode, now, uid),
    ];
    if (referrer) {
      statements.push(
        env.DB.prepare(
          `INSERT INTO referral_attributions
             (referral_code,referrer_user_id,referred_user_id,status,created_at)
           SELECT ?,?,id,'pending_verification',? FROM users WHERE uid=?`
        ).bind(input.referralCode, referrer.id, now, uid)
      );
    }
    try {
      await env.DB.batch(statements);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message.includes('student_auth.mobile_e164')) {
        return json({ code: 'MOBILE_ALREADY_REGISTERED', error: 'An account already uses this mobile number. Please log in instead.' }, 409);
      }
      if (message.includes('users.email')) {
        return json({ code: 'EMAIL_ALREADY_REGISTERED', error: 'This email belongs to an existing account. Sign in to that account and add mobile login from your profile.' }, 409);
      }
      console.error('Student registration failed:', error);
      return json({ code: 'REGISTRATION_FAILED', error: 'Could not create your account. Please try again.' }, 500);
    }

    let row = await env.DB.prepare(
      `SELECT users.*, EXISTS (SELECT 1 FROM student_auth WHERE student_auth.user_id=users.id) AS has_mobile_login
       FROM users WHERE users.uid=?`
    ).bind(uid).first<any>();
    if (!row) throw new Error('Student registration completed without a user record.');
    let verificationEmailSent = false;
    if (input.email) {
      try {
        await issueEmailVerification(env.DB, row, env, request);
        verificationEmailSent = true;
      } catch (error) {
        console.error('Could not send optional student verification email:', error);
      }
    }
    const userId = Number(row.id);
    await ensureReferralCode(env.DB, userId);
    await awardPendingReferralCredits(env.DB, userId);
    row = await env.DB.prepare(
      `SELECT users.*, EXISTS (SELECT 1 FROM student_auth WHERE student_auth.user_id=users.id) AS has_mobile_login
       FROM users WHERE users.id=?`
    ).bind(userId).first<any>();
    const session = await createSessionToken(uid, sessionSecret);
    const secure = new URL(request.url).protocol === 'https:';
    const cookie = `${COOKIE_NAME}=${encodeURIComponent(session)}; Path=/; Max-Age=${SESSION_TTL_SECONDS}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
    return json({
      user: mapUser(row, env),
      entitlements: await getEntitlements(env.DB, userId),
      created: true,
      verificationEmailSent,
    }, 201, { 'Set-Cookie': cookie });
  }

  if (pathname === '/api/auth/login' && request.method === 'POST') {
    const sessionSecret = env.SESSION_SECRET?.trim();
    if (!sessionSecret) {
      return json({ code: 'SESSION_NOT_CONFIGURED', error: 'Secure sessions are not configured.' }, 503);
    }
    const body = await request.json<any>().catch(() => null);
    const mobileNumber = normalizeMobileNumber(body?.mobileNumber);
    if (await mobileAuthRateLimited(env, request, 'login', mobileNumber)) {
      return json({ code: 'RATE_LIMITED', error: 'Too many sign-in attempts. Please wait a minute and try again.' }, 429);
    }
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!mobileNumber || !password || password.length > 128) {
      return json({ code: 'INVALID_CREDENTIALS', error: 'Enter a valid mobile number and password.' }, 400);
    }
    const account = await env.DB.prepare(
      `SELECT u.id,u.uid,sa.password_hash
       FROM student_auth sa JOIN users u ON u.id=sa.user_id
       WHERE sa.mobile_e164=? AND u.role='student'`
    ).bind(mobileNumber).first<{ id: number; uid: string; password_hash: string }>();
    const valid = await verifyPassword(password, account?.password_hash);
    if (!account || !valid) {
      return json({ code: 'INVALID_CREDENTIALS', error: 'Mobile number or password is incorrect.' }, 401);
    }
    const row = await env.DB.prepare(
      `SELECT users.*, EXISTS (SELECT 1 FROM student_auth WHERE student_auth.user_id=users.id) AS has_mobile_login
       FROM users WHERE users.id=?`
    ).bind(account.id).first<any>();
    if (!row) throw new Error('Student login completed without a user record.');
    const session = await createSessionToken(String(row.uid), sessionSecret);
    const secure = new URL(request.url).protocol === 'https:';
    const cookie = `${COOKIE_NAME}=${encodeURIComponent(session)}; Path=/; Max-Age=${SESSION_TTL_SECONDS}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
    return json({
      user: mapUser(row, env),
      entitlements: await getEntitlements(env.DB, Number(row.id)),
    }, 200, { 'Set-Cookie': cookie });
  }

  if (pathname === '/api/auth/mobile/link' && request.method === 'POST') {
    const user = await getAuthUser(request, env);
    if (!user) return json({ code: 'UNAUTHORIZED', error: 'Please sign in first.' }, 401);
    if (user.role !== 'student') return json({ code: 'FORBIDDEN', error: 'Student accounts only.' }, 403);
    const body = await request.json<any>().catch(() => null);
    const mobileNumber = normalizeMobileNumber(body?.mobileNumber);
    const password = typeof body?.password === 'string' ? body.password : '';
    const passwordError = validatePassword(password);
    if (!mobileNumber || passwordError || body?.passwordConfirmation !== password) {
      return json({ code: 'INVALID_CREDENTIALS', error: passwordError || 'Enter a valid mobile number and matching password confirmation.' }, 400);
    }
    if (await mobileAuthRateLimited(env, request, 'link', mobileNumber)) {
      return json({ code: 'RATE_LIMITED', error: 'Too many mobile login setup attempts. Please wait and try again.' }, 429);
    }
    const existing = await env.DB.prepare(`SELECT user_id FROM student_auth WHERE user_id=? OR mobile_e164=?`)
      .bind(user.id, mobileNumber).first<{ user_id: number }>();
    if (existing) {
      return json({ code: 'MOBILE_ALREADY_REGISTERED', error: 'This account already has mobile login or the number is linked to another account.' }, 409);
    }
    const now = new Date().toISOString();
    const passwordHash = await hashPassword(password);
    try {
      await env.DB.prepare(
        `INSERT INTO student_auth (user_id,mobile_e164,password_hash,created_at,updated_at) VALUES (?,?,?,?,?)`
      ).bind(user.id, mobileNumber, passwordHash, now, now).run();
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message.includes('UNIQUE constraint failed')) {
        return json({ code: 'MOBILE_ALREADY_REGISTERED', error: 'This mobile number is already linked to an account.' }, 409);
      }
      console.error('Could not link mobile login:', error);
      return json({ code: 'MOBILE_LINK_FAILED', error: 'Could not set up mobile login. Please try again.' }, 500);
    }
    return json({ ok: true });
  }

  if (pathname === '/api/auth/forgot-password' && request.method === 'POST') {
    const body = await request.json<any>().catch(() => null);
    const mobileNumber = normalizeMobileNumber(body?.mobileNumber);
    if (await mobileAuthRateLimited(env, request, 'reset', mobileNumber)) {
      return json({ code: 'RATE_LIMITED', error: 'Too many recovery attempts. Please wait and try again.' }, 429);
    }
    if (!mobileNumber) return json({ code: 'INVALID_MOBILE', error: 'Enter a valid mobile number.' }, 400);
    if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
      return json({ code: 'PASSWORD_RESET_NOT_CONFIGURED', error: 'Password recovery is not configured. SMS recovery is not available; contact HireHive support.' }, 503);
    }
    const account = await env.DB.prepare(
      `SELECT u.id,u.email,u.display_name
       FROM student_auth sa JOIN users u ON u.id=sa.user_id
       WHERE sa.mobile_e164=? AND u.email_verified_at IS NOT NULL`
    ).bind(mobileNumber).first<{ id: number; email: string; display_name: string }>();
    if (account && !isInternalEmail(account.email)) {
      const token = await issuePasswordResetToken(env.DB, Number(account.id));
      try {
        await sendPasswordResetEmail(env, account.email, account.display_name, token, request);
      } catch (error) {
        console.error('Could not send password reset email:', error);
        return json({ code: 'PASSWORD_RESET_EMAIL_FAILED', error: 'Could not send a password reset email. Please try again later.' }, 503);
      }
    }
    return json({ sent: true });
  }

  if (pathname === '/api/auth/reset-password' && request.method === 'POST') {
    if (await mobileAuthRateLimited(env, request, 'reset-complete', null)) {
      return json({ code: 'RATE_LIMITED', error: 'Too many password reset attempts. Please wait and try again.' }, 429);
    }
    const body = await request.json<any>().catch(() => null);
    const token = clamp(body?.token, 128);
    const password = typeof body?.password === 'string' ? body.password : '';
    const passwordError = validatePassword(password);
    if (!/^[a-f0-9]{64}$/i.test(token) || passwordError || body?.passwordConfirmation !== password) {
      return json({ code: 'INVALID_RESET', error: passwordError || 'The reset link or password is invalid.' }, 400);
    }
    const now = new Date().toISOString();
    const tokenHash = await sha256Hex(token);
    const tokenRow = await env.DB.prepare(
      `SELECT user_id FROM password_reset_tokens WHERE token_hash=? AND used_at IS NULL AND expires_at>?`
    ).bind(tokenHash, now).first<{ user_id: number }>();
    if (!tokenRow) {
      return json({ code: 'INVALID_RESET', error: 'This reset link is invalid or expired. Request a new one.' }, 400);
    }
    const passwordHash = await hashPassword(password);
    const results = await env.DB.batch([
      env.DB.prepare(
        `UPDATE password_reset_tokens SET used_at=? WHERE token_hash=? AND used_at IS NULL AND expires_at>?`
      ).bind(now, tokenHash, now),
      env.DB.prepare(
        `UPDATE student_auth SET password_hash=?,updated_at=?
         WHERE user_id=(SELECT user_id FROM password_reset_tokens WHERE token_hash=? AND used_at=?)`
      ).bind(passwordHash, now, tokenHash, now),
    ]);
    if (!Number(results[0]?.meta.changes || 0)) {
      return json({ code: 'INVALID_RESET', error: 'This reset link is invalid or expired. Request a new one.' }, 400);
    }
    if (!Number(results[1]?.meta.changes || 0)) {
      throw new Error('Password reset token has no mobile login.');
    }
    return json({ ok: true });
  }

  if (pathname === '/api/auth/logout' && request.method === 'POST') {
    return json({ ok: true }, 200, { 'Set-Cookie': `${COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax` });
  }

  if (pathname === '/api/referrals/summary' && request.method === 'GET') {
    const user = await getAuthUser(request, env);
    if (!user || user.role !== 'student') return json({ code: 'UNAUTHORIZED', error: 'Student sign-in is required.' }, 401);
    return json({ referral: await getReferralSummary(env.DB, Number(user.id), request, env) });
  }

  if (pathname === '/api/admin/referrals' && request.method === 'GET') {
    const admin = await getAuthUser(request, env);
    if (!admin || !isAdmin(admin, env)) return json({ code: 'FORBIDDEN', error: 'Admin access is required.' }, 403);
    const rows = await env.DB.prepare(
      `SELECT a.id,a.status,a.reward_plan_code,a.reward_amount_paise,a.created_at,a.verified_at,a.rewarded_at,
         referrer.email AS referrer_email,referrer.display_name AS referrer_name,
         referred.email AS referred_email,referred.display_name AS referred_name,
         COALESCE(SUM(CASE WHEN l.entry_type='award' THEN l.amount_delta_paise ELSE 0 END),0) AS awarded_paise,
         COALESCE(SUM(CASE WHEN l.entry_type='reversal' THEN l.amount_delta_paise ELSE 0 END),0) AS reversed_paise,
         (SELECT reason FROM referral_admin_audit WHERE attribution_id=a.id AND action='reverse_reward' LIMIT 1) AS reversal_reason,
         (SELECT email FROM users WHERE id=(SELECT actor_user_id FROM referral_admin_audit WHERE attribution_id=a.id AND action='reverse_reward' LIMIT 1)) AS reversal_actor_email,
         (SELECT created_at FROM referral_admin_audit WHERE attribution_id=a.id AND action='reverse_reward' LIMIT 1) AS reversed_at
       FROM referral_attributions a
       JOIN users referrer ON referrer.id=a.referrer_user_id
       JOIN users referred ON referred.id=a.referred_user_id
       LEFT JOIN referral_credit_ledger l ON l.attribution_id=a.id
       GROUP BY a.id ORDER BY a.created_at DESC LIMIT 500`
    ).all<any>();
    return json({ referrals: rows.results || [] });
  }

  const reverseReferralMatch = pathname.match(/^\/api\/admin\/referrals\/(\d+)\/reverse$/);
  if (reverseReferralMatch && request.method === 'POST') {
    const admin = await getAuthUser(request, env);
    if (!admin || !isAdmin(admin, env)) return json({ code: 'FORBIDDEN', error: 'Admin access is required.' }, 403);
    const attributionId = Number(reverseReferralMatch[1]);
    const body = await request.json<any>();
    const reason = clamp(body.reason, 500);
    if (reason.trim().length < 5) return json({ code: 'VALIDATION_ERROR', error: 'Provide a reason of at least five characters.' }, 400);
    const attribution = await env.DB.prepare(
      `SELECT referrer_user_id,reward_amount_paise FROM referral_attributions
       WHERE id=? AND status='rewarded'`
    ).bind(attributionId).first<any>();
    if (!attribution) return json({ code: 'NOT_REVERSIBLE', error: 'This referral reward is not currently reversible.' }, 409);
    const now = new Date().toISOString();
    await env.DB.batch([
      env.DB.prepare(`UPDATE referral_attributions SET status='reversed' WHERE id=? AND status='rewarded'`).bind(attributionId),
      env.DB.prepare(
        `INSERT OR IGNORE INTO referral_credit_ledger
         (user_id,attribution_id,entry_type,amount_delta_paise,idempotency_key,actor_uid,reason,created_at)
         SELECT referrer_user_id,id,'reversal',?,'referral-reversal:' || id,?,?,?
         FROM referral_attributions WHERE id=? AND status='reversed'
           AND NOT EXISTS (SELECT 1 FROM referral_credit_ledger WHERE idempotency_key='referral-reversal:' || id)`
      ).bind(-Number(attribution.reward_amount_paise), String(admin.uid), reason, now, attributionId),
      env.DB.prepare(
        `INSERT INTO referral_admin_audit (actor_user_id,attribution_id,action,reason,created_at)
         SELECT ?,?, 'reverse_reward',?,?
         WHERE EXISTS (SELECT 1 FROM referral_credit_ledger WHERE idempotency_key=?)
           AND NOT EXISTS (SELECT 1 FROM referral_admin_audit WHERE attribution_id=? AND action='reverse_reward')`
      ).bind(admin.id, attributionId, reason, now, `referral-reversal:${attributionId}`, attributionId),
    ]);
    return json({ ok: true });
  }

  if (pathname === '/api/workspace' && request.method === 'GET') {
    const row = await getAuthUser(request, env);
    if (!row) return json({ code: 'UNAUTHORIZED', error: 'Please sign in.' }, 401);
    const prog = await env.DB.prepare(`SELECT * FROM workspace_progress WHERE user_id=?`).bind(row.id).first<any>();
    const interviews = await env.DB.prepare(`SELECT * FROM interview_sessions WHERE user_id=? ORDER BY created_at DESC LIMIT 40`).bind(row.id).all<any>();
    const portfolio = await env.DB.prepare(`SELECT * FROM portfolios WHERE user_id=?`).bind(row.id).first<any>();
    let portfolioData = null;
    if (portfolio) {
      portfolioData = { ...JSON.parse(portfolio.data_json || '{}'), slug: portfolio.slug, template: portfolio.template, published: portfolio.visibility === 'public', updatedAt: portfolio.updated_at };
    }
    return json({
      user: mapUser(row, env),
      entitlements: await getEntitlements(env.DB, Number(row.id)),
      lastRoastSummary: prog?.last_roast_json ? JSON.parse(prog.last_roast_json) : null,
      skillGapProgress: prog?.skill_gap_json ? JSON.parse(prog.skill_gap_json) : {},
      courseProgress: prog?.course_progress_json ? JSON.parse(prog.course_progress_json) : {},
      savedCerts: prog?.saved_certs_json ? JSON.parse(prog.saved_certs_json) : {},
      savedInterviews: (interviews.results || []).map((r) => ({
        id: r.id,
        roleId: r.role_id,
        roleTitle: r.role_title,
        roleFamily: r.role_family,
        industry: r.industry,
        seniority: r.experience_level,
        interviewType: r.interview_type,
        difficulty: r.difficulty,
        durationMinutes: r.duration_minutes,
        totalQuestions: r.total_questions,
        locale: r.locale,
        mode: r.mode,
        status: r.status,
        turns: JSON.parse(r.turns_json || '[]'),
        feedback: r.feedback_json ? JSON.parse(r.feedback_json) : undefined,
        saved: true,
        createdAt: r.created_at,
      })),
      portfolio: portfolioData,
    });
  }

  if (pathname === '/api/workspace/profile' && request.method === 'PUT') {
    const row = await getAuthUser(request, env);
    if (!row) return json({ code: 'UNAUTHORIZED', error: 'Please sign in.' }, 401);
    const body = await request.json<any>();
    const displayName = clamp(body.displayName, 80) || row.display_name;
    const education = clamp(body.education, 160);
    const discipline = clamp(body.discipline, 40) || row.discipline;
    const targetRoleId = clamp(body.targetRoleId, 60) || row.target_role_id;
    const locale = ['kn', 'hi'].includes(body.locale) ? body.locale : 'en';
    const consent = body.consent || {};
    const now = new Date().toISOString();
    await env.DB.prepare(
      `UPDATE users SET display_name=?, education=?, discipline=?, target_role_id=?, locale=?, consent_json=?, updated_at=? WHERE id=?`
    ).bind(displayName, education, discipline, targetRoleId, locale, JSON.stringify(consent), now, row.id).run();
    const updated = await env.DB.prepare(`SELECT * FROM users WHERE id=?`).bind(row.id).first();
    return json({ user: mapUser(updated) });
  }

  if (pathname === '/api/workspace/progress' && request.method === 'PUT') {
    const row = await getAuthUser(request, env);
    if (!row) return json({ code: 'UNAUTHORIZED', error: 'Please sign in.' }, 401);
    const body = await request.json<any>();
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO workspace_progress (user_id,last_roast_json,skill_gap_json,course_progress_json,saved_certs_json,updated_at)
       VALUES (?,?,?,?,?,?)
       ON CONFLICT(user_id) DO UPDATE SET
         last_roast_json=COALESCE(excluded.last_roast_json,workspace_progress.last_roast_json),
         skill_gap_json=excluded.skill_gap_json,
         course_progress_json=excluded.course_progress_json,
         saved_certs_json=excluded.saved_certs_json,
         updated_at=excluded.updated_at`
    ).bind(row.id, body.lastRoastSummary ? JSON.stringify(body.lastRoastSummary) : null, JSON.stringify(body.skillGapProgress || {}), JSON.stringify(body.courseProgress || {}), JSON.stringify(body.savedCerts || {}), now).run();
    return json({ ok: true });
  }

  if (pathname === '/api/billing/overview' && request.method === 'GET') {
    const row = await getAuthUser(request, env);
    if (!row) return json({ code: 'UNAUTHORIZED', error: 'Please sign in.' }, 401);
    await seedPlans(env.DB);
    const plans = await env.DB.prepare(`SELECT * FROM subscription_plans WHERE is_active=1 ORDER BY sort_order`).all<any>();
    const orders = await env.DB.prepare(
      `SELECT po.*, sp.name AS plan_name, sp.code AS plan_code FROM payment_orders po JOIN subscription_plans sp ON sp.id=po.plan_id WHERE po.user_id=? ORDER BY po.created_at DESC LIMIT 25`
    ).bind(row.id).all();
    const transactions = await env.DB.prepare(
      `SELECT pt.*, sp.name AS plan_name FROM payment_transactions pt JOIN payment_orders po ON po.id=pt.order_id JOIN subscription_plans sp ON sp.id=po.plan_id WHERE pt.user_id=? ORDER BY pt.created_at DESC LIMIT 25`
    ).bind(row.id).all();
    return json({
      entitlements: await getEntitlements(env.DB, Number(row.id)),
      plans: (plans.results || []).map((r) => ({
        id: r.id, code: r.code, name: r.name, tagline: r.tagline, pricePaise: r.price_paise,
        currency: r.currency, billingIntervalDays: r.billing_interval_days,
        quotas: JSON.parse(r.quotas_json), features: JSON.parse(r.features_json),
        isActive: Boolean(r.is_active), sortOrder: r.sort_order,
      })),
      orders: orders.results || [],
      transactions: transactions.results || [],
      paymentConfigured: Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET),
      webhookConfigured: Boolean(env.RAZORPAY_WEBHOOK_SECRET),
    });
  }

  if ((pathname === '/api/payments/orders' || pathname === '/api/payments/create-order') && request.method === 'POST') {
    const row = await getAuthUser(request, env);
    if (!row) return json({ code: 'UNAUTHORIZED', error: 'Please sign in.' }, 401);
    const body = await request.json<any>();
    const planCode = clamp(body.planCode, 40);
    const plan = await env.DB.prepare(`SELECT * FROM subscription_plans WHERE code=? AND is_active=1`).bind(planCode).first<any>();
    if (!plan || plan.price_paise <= 0) return json({ code: 'INVALID_PLAN', error: 'Selected paid plan is unavailable.' }, 400);
    const idempotencyKey = clamp(body.idempotencyKey, 80) || `${row.uid}:${planCode}:${Math.floor(Date.now() / 15000)}`;
    const existing = await env.DB.prepare(`SELECT * FROM payment_orders WHERE idempotency_key=? AND user_id=?`).bind(idempotencyKey, row.id).first<any>();
    if (existing?.status === 'created' && existing.provider_order_id) {
      return json({ orderId: existing.id, providerOrderId: existing.provider_order_id, amountPaise: existing.amount_paise, grossAmountPaise: existing.gross_amount_paise, creditAmountPaise: existing.credit_amount_paise, currency: existing.currency, publicKeyId: env.RAZORPAY_KEY_ID, planName: plan.name, user: { name: row.display_name, email: row.email } });
    }
    if (existing) return json({ code: 'ORDER_ALREADY_PROCESSED', error: 'This checkout request was already processed. Start a new checkout.' }, 409);

    const grossAmountPaise = Number(plan.price_paise);
    const availablePaise = body.applyCredits === false
      ? 0
      : await getAvailableReferralCreditPaise(env.DB, Number(row.id));
    const creditAmountPaise = calculateReferralDiscountPaise(grossAmountPaise, availablePaise);
    const amountPaise = grossAmountPaise - creditAmountPaise;
    const now = new Date().toISOString();

    if (creditAmountPaise > 0) {
      const reserved = await reserveReferralCredit(env.DB, Number(row.id), idempotencyKey, creditAmountPaise, now);
      if (!reserved) return json({ code: 'CREDIT_BALANCE_CHANGED', error: 'Referral credit balance changed. Refresh billing and try again.' }, 409);
    }

    if (amountPaise === 0) {
      const orderResult = await env.DB.prepare(
        `INSERT INTO payment_orders
         (user_id,plan_id,provider,provider_order_id,amount_paise,gross_amount_paise,credit_amount_paise,currency,status,idempotency_key,created_at,updated_at)
         VALUES (?,?, 'referral_credit',NULL,0,?,?,'INR','paid',?,?,?)`
      ).bind(row.id, plan.id, grossAmountPaise, creditAmountPaise, idempotencyKey, now, now).run();
      const orderId = Number(orderResult.meta.last_row_id);
      await env.DB.batch([
        env.DB.prepare(
          `UPDATE referral_credit_reservations SET order_id=?,status='consumed',updated_at=? WHERE idempotency_key=? AND status='reserved'`
        ).bind(orderId, now, idempotencyKey),
        env.DB.prepare(
          `INSERT OR IGNORE INTO referral_credit_ledger
           (user_id,order_id,entry_type,amount_delta_paise,idempotency_key,reason,created_at)
           VALUES (?,?,'spend',?,?, 'Premium purchase using referral credits',?)`
        ).bind(row.id, orderId, -creditAmountPaise, `referral-spend:${orderId}`, now),
        env.DB.prepare(
          `UPDATE user_subscriptions SET status='expired',updated_at=? WHERE user_id=? AND status IN ('active','cancelled')`
        ).bind(now, row.id),
        env.DB.prepare(
          `INSERT INTO user_subscriptions
             (user_id,plan_id,source_order_id,status,starts_at,expires_at,auto_renew,created_at,updated_at)
           VALUES (?,?,?,'active',?,?,0,?,?)`
        ).bind(row.id, plan.id, orderId, now, new Date(Date.now() + Number(plan.billing_interval_days) * 86400000).toISOString(), now, now),
      ]);
      await awardPendingReferralCredits(env.DB, Number(row.id));
      return json({
        orderId,
        creditOnly: true,
        amountPaise: 0,
        grossAmountPaise,
        creditAmountPaise,
        planName: plan.name,
        entitlements: await getEntitlements(env.DB, Number(row.id)),
      });
    }

    if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
      if (creditAmountPaise > 0) {
        await env.DB.prepare(`UPDATE referral_credit_reservations SET status='released',updated_at=? WHERE idempotency_key=? AND status='reserved'`)
          .bind(now, idempotencyKey).run();
      }
      return json({ code: 'PAYMENT_NOT_CONFIGURED', error: 'Razorpay test credentials are not configured.' }, 503);
    }

    const receipt = `hh_${row.id}_${plan.code}_${Date.now()}`.slice(0, 40);
    const auth = btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`);
    let providerResponse: Response;
    try {
      providerResponse = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: amountPaise, currency: plan.currency, receipt, notes: { userId: String(row.id), planCode: plan.code, creditAmountPaise: String(creditAmountPaise) } }),
      });
    } catch (error) {
      if (creditAmountPaise > 0) await env.DB.prepare(`UPDATE referral_credit_reservations SET status='released',updated_at=? WHERE idempotency_key=? AND status='reserved'`).bind(now, idempotencyKey).run();
      console.error('Razorpay order request failed:', error);
      return json({ code: 'PAYMENT_ORDER_FAILED', error: 'Could not connect to Razorpay to create the order.' }, 502);
    }
    if (!providerResponse.ok) {
      if (creditAmountPaise > 0) await env.DB.prepare(`UPDATE referral_credit_reservations SET status='released',updated_at=? WHERE idempotency_key=? AND status='reserved'`).bind(now, idempotencyKey).run();
      console.error('Razorpay order creation failed with status:', providerResponse.status);
      return json({ code: 'PAYMENT_ORDER_FAILED', error: 'Could not create the Razorpay order.' }, 502);
    }
    let providerOrder: any;
    try {
      providerOrder = await providerResponse.json<any>();
    } catch (error) {
      if (creditAmountPaise > 0) await env.DB.prepare(`UPDATE referral_credit_reservations SET status='released',updated_at=? WHERE idempotency_key=? AND status='reserved'`).bind(now, idempotencyKey).run();
      console.error('Razorpay returned an invalid order response:', error);
      return json({ code: 'PAYMENT_ORDER_FAILED', error: 'Razorpay returned an invalid order response.' }, 502);
    }
    if (Number(providerOrder.amount) !== amountPaise || !providerOrder.id) {
      if (creditAmountPaise > 0) await env.DB.prepare(`UPDATE referral_credit_reservations SET status='released',updated_at=? WHERE idempotency_key=? AND status='reserved'`).bind(now, idempotencyKey).run();
      return json({ code: 'PAYMENT_ORDER_MISMATCH', error: 'Razorpay returned an order with an unexpected amount.' }, 502);
    }
    let orderId: number;
    try {
      const result = await env.DB.prepare(
        `INSERT INTO payment_orders
         (user_id,plan_id,provider,provider_order_id,amount_paise,gross_amount_paise,credit_amount_paise,currency,status,idempotency_key,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?,?,'created',?,?,?)`
      ).bind(row.id, plan.id, 'razorpay', providerOrder.id, providerOrder.amount, grossAmountPaise, creditAmountPaise, providerOrder.currency || 'INR', idempotencyKey, now, now).run();
      orderId = Number(result.meta.last_row_id);
      if (creditAmountPaise > 0) {
        const linked = await env.DB.prepare(
          `UPDATE referral_credit_reservations SET order_id=?,updated_at=? WHERE idempotency_key=? AND status='reserved'`
        ).bind(orderId, now, idempotencyKey).run();
        if (!linked.meta.changes) throw new Error('Referral credit reservation could not be linked to the payment order.');
      }
    } catch (error) {
      if (creditAmountPaise > 0) {
        await env.DB.prepare(`UPDATE referral_credit_reservations SET status='released',updated_at=? WHERE idempotency_key=? AND status='reserved'`)
          .bind(now, idempotencyKey).run();
      }
      await env.DB.prepare(`UPDATE payment_orders SET status='failed',updated_at=? WHERE provider_order_id=? AND status='created'`)
        .bind(now, providerOrder.id).run();
      console.error('Could not persist Razorpay order:', error);
      return json({ code: 'PAYMENT_ORDER_PERSIST_FAILED', error: 'Could not save the Razorpay order for checkout.' }, 500);
    }
    return json({ orderId, providerOrderId: providerOrder.id, amountPaise: providerOrder.amount, grossAmountPaise, creditAmountPaise, currency: providerOrder.currency || 'INR', publicKeyId: env.RAZORPAY_KEY_ID, planName: plan.name, user: { name: row.display_name, email: row.email } });
  }

  if ((pathname === '/api/payments/verify' || pathname === '/api/payments/verify-payment') && request.method === 'POST') {
    const row = await getAuthUser(request, env);
    if (!row) return json({ code: 'UNAUTHORIZED', error: 'Please sign in.' }, 401);
    if (!env.RAZORPAY_KEY_SECRET) return json({ code: 'PAYMENT_NOT_CONFIGURED', error: 'Razorpay secret is not configured.' }, 503);
    const body = await request.json<any>();
    const orderId = clamp(body.razorpay_order_id, 120);
    const paymentId = clamp(body.razorpay_payment_id, 120);
    const signature = clamp(body.razorpay_signature, 256);
    const expected = await hmacSha256(env.RAZORPAY_KEY_SECRET, `${orderId}|${paymentId}`);
    if (!timingSafeEqualHex(signature, expected)) return json({ code: 'INVALID_SIGNATURE', error: 'Payment signature verification failed.' }, 400);
    const order = await env.DB.prepare(`SELECT * FROM payment_orders WHERE provider_order_id=? AND user_id=?`).bind(orderId, row.id).first<any>();
    if (!order) return json({ code: 'ORDER_NOT_FOUND', error: 'Payment order was not found.' }, 404);
    if (order.status === 'refunded') {
      return json({ code: 'ORDER_NOT_PAYABLE', error: 'This payment order has already been refunded.' }, 409);
    }
    const now = new Date().toISOString();
    let alreadyProcessed = order.status === 'paid';
    if (!alreadyProcessed) {
      const plan = await env.DB.prepare(`SELECT * FROM subscription_plans WHERE id=?`).bind(order.plan_id).first<any>();
      if (!plan) return json({ code: 'PLAN_NOT_FOUND', error: 'The purchased plan is no longer available.' }, 409);
      const statements = activationBatch({
        orderId: Number(order.id),
        userId: Number(row.id),
        planId: Number(order.plan_id),
        intervalDays: Number(plan.billing_interval_days),
        paymentId,
        amountPaise: Number(order.amount_paise),
        currency: String(order.currency || 'INR'),
        method: 'checkout',
        source: 'checkout_verify',
        nowIso: now,
      }).map((statement) => bindSqlStatement(env.DB, statement));
      if (Number(order.credit_amount_paise || 0) > 0) {
        statements.push(...referralCreditSettlementStatements(
          env.DB,
          Number(order.id),
          Number(row.id),
          now
        ));
      }
      await env.DB.batch(statements);
      const latest = await env.DB.prepare(`SELECT status FROM payment_orders WHERE id=?`).bind(order.id).first<{ status: string }>();
      if (latest?.status !== 'paid') {
        return json({ code: 'ORDER_NOT_PAYABLE', error: 'This payment order is no longer payable or the payment ID was already used.' }, 409);
      }
      alreadyProcessed = order.status === 'paid';
    }
    if (!alreadyProcessed) {
      await awardPendingReferralCredits(env.DB, Number(row.id));
    }
    return json({ verified: true, alreadyProcessed, entitlements: await getEntitlements(env.DB, Number(row.id)) });
  }

  if (pathname === '/api/billing/cancel' && request.method === 'POST') {
    const row = await getAuthUser(request, env);
    if (!row) return json({ code: 'UNAUTHORIZED', error: 'Please sign in.' }, 401);
    const body = await request.json<any>();
    const now = new Date().toISOString();
    if (body.immediate) {
      await env.DB.prepare(`UPDATE user_subscriptions SET status='cancelled', cancelled_at=?, expires_at=?, updated_at=? WHERE user_id=? AND status='active'`).bind(now, now, now, row.id).run();
    } else {
      await env.DB.prepare(`UPDATE user_subscriptions SET status='cancelled', cancelled_at=?, auto_renew=0, updated_at=? WHERE user_id=? AND status='active'`).bind(now, now, row.id).run();
    }
    return json({ entitlements: await getEntitlements(env.DB, Number(row.id)) });
  }

  const webhookPaths = ['/api/razorpay/webhook', '/api/payments/webhooks/razorpay', '/api/webhooks/razorpay'];
  if (webhookPaths.includes(pathname) && request.method === 'POST') {
    if (!env.RAZORPAY_WEBHOOK_SECRET) return json({ code: 'WEBHOOK_NOT_CONFIGURED', error: 'Razorpay webhook secret is not configured.' }, 503);
    const signature = request.headers.get('x-razorpay-signature') || '';
    if (!signature) return json({ code: 'MISSING_SIGNATURE', error: 'X-Razorpay-Signature header is required.' }, 400);
    const raw = await request.text();
    const expected = await hmacSha256(env.RAZORPAY_WEBHOOK_SECRET, raw);
    if (!timingSafeEqualHex(signature, expected)) return json({ code: 'INVALID_SIGNATURE', error: 'Webhook signature verification failed.' }, 400);
    let event: any;
    try { event = JSON.parse(raw); } catch { return json({ code: 'INVALID_PAYLOAD', error: 'Invalid JSON webhook payload.' }, 400); }
    const eventId = clamp(event.id, 120);
    const eventType = clamp(event.event, 80);
    if (!eventId) return json({ code: 'INVALID_PAYLOAD', error: 'Razorpay event ID is required.' }, 400);
    const existing = await env.DB.prepare(`SELECT id FROM payment_webhook_events WHERE event_id=?`).bind(eventId).first();
    if (existing) return json({ ok: true, deduplicated: true });
    const payment = event.payload?.payment?.entity;
    const orderEntity = event.payload?.order?.entity;
    const refund = event.payload?.refund?.entity;
    const providerOrderId = payment?.order_id || orderEntity?.id;
    const providerPaymentId = clamp(payment?.id || refund?.payment_id, 120);
    const now = new Date().toISOString();
    const payloadHash = await hmacSha256('hirehive-webhook-payload', raw);
    let activatedUserId: number | null = null;
    let activatedOrderId: number | null = null;
    const statements: D1PreparedStatement[] = [
      bindSqlStatement(env.DB, insertWebhookEvent(eventId, eventType || 'unknown', payloadHash, 'processed', now)),
    ];

    if ((eventType === 'payment.captured' || eventType === 'order.paid') && providerOrderId) {
      const order = await env.DB.prepare(`SELECT * FROM payment_orders WHERE provider_order_id=?`).bind(String(providerOrderId)).first<any>();
      if (order && (order.status === 'created' || order.status === 'failed')) {
        const amountPaise = Number(payment?.amount ?? order.amount_paise);
        const currency = String(payment?.currency || order.currency || 'INR');
        if (amountPaise !== Number(order.amount_paise) || currency !== String(order.currency || 'INR')) {
          return json({ code: 'PAYMENT_MISMATCH', error: 'Webhook payment amount or currency does not match the order.' }, 400);
        }
        const plan = await env.DB.prepare(`SELECT * FROM subscription_plans WHERE id=?`).bind(order.plan_id).first<any>();
        if (!plan) return json({ code: 'PLAN_NOT_FOUND', error: 'The purchased plan is no longer available.' }, 409);

        statements.push(...activationBatch({
          orderId: Number(order.id),
          userId: Number(order.user_id),
          planId: Number(order.plan_id),
          intervalDays: Number(plan.billing_interval_days),
          paymentId: providerPaymentId || null,
          amountPaise,
          currency,
          method: 'webhook',
          source: 'webhook',
          nowIso: now,
        }).map((statement) => bindSqlStatement(env.DB, statement)));
        if (Number(order.credit_amount_paise || 0) > 0) {
          statements.push(...referralCreditSettlementStatements(
            env.DB,
            Number(order.id),
            Number(order.user_id),
            now
          ));
        }
        activatedUserId = Number(order.user_id);
        activatedOrderId = Number(order.id);
      }
    } else if (eventType === 'payment.failed' && providerOrderId) {
      const order = await env.DB.prepare(`SELECT * FROM payment_orders WHERE provider_order_id=?`).bind(String(providerOrderId)).first<any>();
      if (order && (
        Number(payment?.amount ?? order.amount_paise) !== Number(order.amount_paise)
        || String(payment?.currency || order.currency || 'INR') !== String(order.currency || 'INR')
      )) {
        return json({ code: 'PAYMENT_MISMATCH', error: 'Webhook payment amount or currency does not match the order.' }, 400);
      }
      if (order && order.status === 'created') {
        statements.push(env.DB.prepare(
          `UPDATE payment_orders SET status='failed',updated_at=? WHERE id=? AND status='created'`
        ).bind(now, order.id));
        if (providerPaymentId) {
          statements.push(env.DB.prepare(
            `INSERT OR IGNORE INTO payment_transactions (order_id,user_id,provider,provider_payment_id,signature_verified,status,amount_paise,currency,method,metadata_json,created_at)
             VALUES (?, ?, 'razorpay', ?, 1, 'failed', ?, ?, 'webhook', '{}', ?)`
          ).bind(order.id, order.user_id, String(providerPaymentId), Number(payment?.amount ?? order.amount_paise), order.currency, now));
        }
      }
    } else if ((eventType === 'payment.refunded' || eventType === 'refund.processed') && providerPaymentId) {
      const transaction = await env.DB.prepare(
        `SELECT user_id,amount_paise FROM payment_transactions
         WHERE provider_payment_id=? AND status='captured'`
      ).bind(String(providerPaymentId)).first<{ user_id: number; amount_paise: number }>();
      const refundAmount = Number(refund?.amount ?? payment?.amount_refunded ?? transaction?.amount_paise ?? 0);
      if (transaction && refundAmount >= Number(transaction.amount_paise)) {
        statements.push(...refundBatch(String(providerPaymentId), Number(transaction.user_id), now)
          .map((statement) => bindSqlStatement(env.DB, statement)));
      }
    }

    try {
      const results = await env.DB.batch(statements);
      if (Number(results[0]?.meta.changes || 0) === 0) return json({ ok: true, deduplicated: true });
      if (activatedUserId && activatedOrderId) {
        const order = await env.DB.prepare(
          `SELECT id FROM payment_orders WHERE id=? AND status='paid'`
        ).bind(activatedOrderId).first();
        if (order) await awardPendingReferralCredits(env.DB, activatedUserId);
      }
    } catch (err) {
      const raced = await env.DB.prepare(`SELECT id FROM payment_webhook_events WHERE event_id=?`).bind(eventId).first();
      if (raced) return json({ ok: true, deduplicated: true });
      console.error('Razorpay webhook processing failed:', err);
      return json({ code: 'WEBHOOK_PROCESSING_FAILED', error: 'Unable to process Razorpay webhook.' }, 500);
    }
    return json({ ok: true, deduplicated: false });
  }

  if (pathname === '/api/subscriptions/status' && request.method === 'GET') {
    const row = await getAuthUser(request, env);
    if (!row) return json({ code: 'UNAUTHORIZED', error: 'Please sign in.' }, 401);
    return json({ entitlements: await getEntitlements(env.DB, Number(row.id)) });
  }

  if (pathname === '/api/subscriptions/cancel' && request.method === 'POST') {
    const row = await getAuthUser(request, env);
    if (!row) return json({ code: 'UNAUTHORIZED', error: 'Please sign in.' }, 401);
    const body = await request.json<any>();
    const now = new Date().toISOString();
    if (body.immediate) {
      await env.DB.prepare(`UPDATE user_subscriptions SET status='cancelled', cancelled_at=?, expires_at=?, updated_at=? WHERE user_id=? AND status='active'`).bind(now, now, now, row.id).run();
    } else {
      await env.DB.prepare(`UPDATE user_subscriptions SET status='cancelled', cancelled_at=?, auto_renew=0, updated_at=? WHERE user_id=? AND status='active'`).bind(now, now, row.id).run();
    }
    return json({ entitlements: await getEntitlements(env.DB, Number(row.id)) });
  }

  if (pathname === '/api/job-applications' && request.method === 'GET') {
    const row = await getAuthUser(request, env);
    if (!row) return json({ code: 'UNAUTHORIZED', error: 'Please sign in.' }, 401);
    const apps = await env.DB.prepare(`SELECT * FROM job_applications WHERE user_id=? ORDER BY updated_at DESC`).bind(row.id).all();
    return json({ applications: apps.results || [] });
  }

  if (pathname === '/api/job-applications' && request.method === 'POST') {
    const row = await getAuthUser(request, env);
    if (!row) return json({ code: 'UNAUTHORIZED', error: 'Please sign in.' }, 401);
    const body = await request.json<any>();
    const jobId = clamp(body.jobId, 80);
    if (!jobId) return json({ code: 'VALIDATION_ERROR', error: 'jobId is required.' }, 400);
    const status = clamp(body.status, 30) || 'saved';
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO job_applications (user_id,job_id,status,notes,applied_at,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?)
       ON CONFLICT(user_id,job_id) DO UPDATE SET status=excluded.status,notes=excluded.notes,applied_at=COALESCE(job_applications.applied_at,excluded.applied_at),updated_at=excluded.updated_at`
    ).bind(row.id, jobId, status, clamp(body.notes, 1500), status === 'applied' ? now : null, now, now).run();
    const application = await env.DB.prepare(`SELECT * FROM job_applications WHERE user_id=? AND job_id=?`).bind(row.id, jobId).first();
    return json({ application });
  }

  return json({
    code: 'NOT_IMPLEMENTED_ON_CLOUDFLARE',
    error: 'This endpoint has not been ported to the Cloudflare Worker in this deployment pass.',
  }, 501);
}
