import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  attachAuthUser,
  claimOrVerifyAdminPasscode,
  clearSessionCookie,
  createSessionToken,
  getUserByUid,
  isAllowlistedAdminEmail,
  rateLimit,
  requireAdmin,
  requireAuth,
  setSessionCookie,
  verifyCsrfForMutations,
  type AuthRequest,
} from './src/server/auth.ts';
import { getDb, withTransaction, writeAuditLog } from './src/server/db.ts';
import { makeGoogleKeyFetcher, verifyGoogleIdToken } from './src/server/googleIdToken.ts';
import {
  hashPassword,
  internalEmailForMobile,
  isInternalEmail,
  normalizeEmail,
  normalizeMobileNumber,
  parseStudentRegistration,
  validatePassword,
  verifyPassword,
} from './src/server/mobileAuth.ts';
import { createPhase3Router } from './src/server/phase3Routes.ts';
import {
  consumeUserQuota,
  getPlanByCodeOrId,
  listAllPlans,
  reconcileAndGetUserEntitlements,
} from './src/server/entitlements.ts';
import { activePaymentProvider } from './src/server/payments/razorpay.ts';
import { recordReadinessSnapshot } from './src/server/analytics.ts';
import { calculateReferralDiscountPaise, calculateReferralRewardPaise } from './src/lib/referrals.ts';
import {
  clampString,
  generateInterviewAnswerAndNext,
  generateInterviewEvaluationReport,
  generateInterviewHint,
  generateInterviewStart,
  generatePortfolioSuggestions,
  getGeminiClient,
} from './src/server/ai.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const googleKeyFetcher = makeGoogleKeyFetcher();

function sanitizeSlug(input: string, fallback: string): string {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
}

function getReferralCode(db: ReturnType<typeof getDb>, userId: number): string {
  const existing = db.prepare(`SELECT code FROM referral_codes WHERE user_id=?`).get(userId) as { code: string } | undefined;
  if (existing?.code) return existing.code;
  const code = crypto.randomBytes(8).toString('hex').toUpperCase();
  db.prepare(`INSERT OR IGNORE INTO referral_codes (user_id,code,created_at) VALUES (?,?,?)`)
    .run(userId, code, new Date().toISOString());
  const saved = db.prepare(`SELECT code FROM referral_codes WHERE user_id=?`).get(userId) as { code: string } | undefined;
  if (!saved?.code) throw new Error('Could not create a unique referral code.');
  return saved.code;
}

function createEmailVerificationToken(userId: number): string {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const db = getDb();
  withTransaction((tx) => {
    tx.prepare(`UPDATE email_verification_tokens SET used_at=? WHERE user_id=? AND used_at IS NULL`)
      .run(now.toISOString(), userId);
    tx.prepare(`INSERT INTO email_verification_tokens (token_hash,user_id,expires_at,created_at) VALUES (?,?,?,?)`)
      .run(crypto.createHash('sha256').update(token).digest('hex'), userId, new Date(now.getTime() + 86400000).toISOString(), now.toISOString());
  });
  return token;
}

function getAppOrigin(): string {
  const configured = process.env.APP_URL?.trim();
  const parsed = new URL(configured || `http://localhost:${PORT}`);
  if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
    throw new Error('APP_URL must use HTTPS.');
  }
  return parsed.origin;
}

async function sendVerificationEmail(email: string, displayName: string, token: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!apiKey || !from) throw new Error('Resend API key and verified sender address are not configured.');
  const safeName = displayName.replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char] || char);
  const verificationUrl = `${getAppOrigin()}/api/auth/verify-email?token=${encodeURIComponent(token)}`;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from,
      to: [email],
      subject: 'Verify your HireHive email',
      html: `<p>Hi ${safeName},</p><p>Verify your HireHive email to complete account verification and qualify referral rewards.</p><p><a href="${verificationUrl}">Verify email address</a></p><p>This link expires in 24 hours.</p>`,
    }),
  });
  if (!response.ok) {
    console.error('Resend verification email failed with status:', response.status);
    throw new Error('Email provider rejected the verification message.');
  }
}

function createPasswordResetToken(userId: number): string {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const db = getDb();
  withTransaction((tx) => {
    tx.prepare(`UPDATE password_reset_tokens SET used_at=? WHERE user_id=? AND used_at IS NULL`)
      .run(now.toISOString(), userId);
    tx.prepare(`INSERT INTO password_reset_tokens (token_hash,user_id,expires_at,created_at) VALUES (?,?,?,?)`)
      .run(
        crypto.createHash('sha256').update(token).digest('hex'),
        userId,
        new Date(now.getTime() + 60 * 60 * 1000).toISOString(),
        now.toISOString()
      );
  });
  return token;
}

async function sendPasswordResetEmail(email: string, displayName: string, token: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!apiKey || !from) throw new Error('Resend API key and verified sender address are not configured.');
  const safeName = displayName.replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char] || char);
  const resetUrl = `${getAppOrigin()}/?reset_token=${encodeURIComponent(token)}#/profile`;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from,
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

function availableReferralCredit(db: ReturnType<typeof getDb>, userId: number): number {
  const row = db.prepare(
    `SELECT MAX(0,
       COALESCE((SELECT SUM(amount_delta_paise) FROM referral_credit_ledger WHERE user_id=?),0)
       - COALESCE((SELECT SUM(amount_paise) FROM referral_credit_reservations WHERE user_id=? AND status='reserved'),0)
     ) AS available_paise`
  ).get(userId, userId) as { available_paise: number } | undefined;
  return Number(row?.available_paise || 0);
}

function awardPendingReferralCredits(referrerUserId: number): void {
  const db = getDb();
  const now = new Date().toISOString();
  const plan = db.prepare(
    `SELECT sp.code,sp.price_paise FROM user_subscriptions us
     JOIN subscription_plans sp ON sp.id=us.plan_id
     JOIN users u ON u.id=us.user_id
     WHERE us.user_id=? AND us.status IN ('active','cancelled')
       AND (us.expires_at IS NULL OR us.expires_at>?) AND sp.price_paise>0 AND u.email_verified_at IS NOT NULL
     ORDER BY us.id DESC LIMIT 1`
  ).get(referrerUserId, now) as { code: string; price_paise: number } | undefined;
  if (!plan) return;
  const pending = db.prepare(
    `SELECT id FROM referral_attributions WHERE referrer_user_id=? AND status='pending_plan' ORDER BY id`
  ).all(referrerUserId) as Array<{ id: number }>;
  for (const attribution of pending) {
    const rewardPaise = calculateReferralRewardPaise(Number(plan.price_paise));
    withTransaction((tx) => {
      const updated = tx.prepare(
        `UPDATE referral_attributions SET status='rewarded',reward_plan_code=?,reward_amount_paise=?,rewarded_at=?
         WHERE id=? AND status='pending_plan'`
      ).run(plan.code, rewardPaise, now, attribution.id);
      if (!updated.changes) return;
      tx.prepare(
        `INSERT OR IGNORE INTO referral_credit_ledger
         (user_id,attribution_id,entry_type,amount_delta_paise,idempotency_key,reason,created_at)
         VALUES (?,?,'award',?,?,'Verified referred student',?)`
      ).run(referrerUserId, attribution.id, rewardPaise, `referral-award:${attribution.id}`, now);
    });
  }
}

function activateSubscriptionTx(
  db: ReturnType<typeof getDb>,
  userId: number,
  planId: number,
  billingIntervalDays: number,
  sourceOrderId: number | null = null
): void {
  const now = new Date();
  const nowIso = now.toISOString();
  const expiresAt =
    billingIntervalDays > 0
      ? new Date(now.getTime() + billingIntervalDays * 24 * 60 * 60 * 1000).toISOString()
      : null;

  // Mark any previously active subscriptions expired/replaced
  db.prepare(
    `UPDATE user_subscriptions SET status = 'expired', updated_at = ? WHERE user_id = ? AND status IN ('active', 'cancelled')`
  ).run(nowIso, userId);

  db.prepare(
    `INSERT INTO user_subscriptions
       (user_id, plan_id, source_order_id, status, starts_at, expires_at, auto_renew, created_at, updated_at)
     VALUES (?, ?, ?, 'active', ?, ?, 0, ?, ?)`
  ).run(userId, planId, sourceOrderId, nowIso, expiresAt, nowIso, nowIso);
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers (preserve iframe embedding in AI Studio preview)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Initialize DB schema & seeded plans eagerly without blocking HTTP boot
  getDb();

  // ---------------------------------------------------------------------------
  // 1. Razorpay Raw-Body Webhook Route (MUST come BEFORE express.json)
  // ---------------------------------------------------------------------------
  app.post(
    ['/api/payments/webhooks/razorpay', '/api/webhooks/razorpay'],
    express.raw({ type: 'application/json', limit: '256kb' }),
    (req: Request, res: Response) => {
      if (!activePaymentProvider.isWebhookConfigured()) {
        res.status(503).json({ code: 'WEBHOOK_NOT_CONFIGURED', error: 'Razorpay webhook secret is not configured.' });
        return;
      }

      const signature = String(req.headers['x-razorpay-signature'] || '');
      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
      const event = activePaymentProvider.verifyAndParseWebhook(rawBody, signature);

      if (!event) {
        res.status(400).json({ code: 'INVALID_SIGNATURE', error: 'Webhook signature verification failed.' });
        return;
      }

      const payloadHash = crypto.createHash('sha256').update(rawBody).digest('hex');
      let eventActivatedUserId = 0;

      try {
        const result = withTransaction((db) => {
          const existing = db
            .prepare(`SELECT id FROM payment_webhook_events WHERE event_id = ?`)
            .get(event.eventId) as { id: number } | undefined;
          if (existing) {
            return { deduplicated: true };
          }

          const nowIso = new Date().toISOString();
          db.prepare(
            `INSERT INTO payment_webhook_events (provider, event_id, event_type, payload_hash, status, processed_at)
             VALUES (?, ?, ?, ?, 'processed', ?)`
          ).run(activePaymentProvider.name, event.eventId, event.eventType, payloadHash, nowIso);

          if (!event.providerOrderId && !event.providerPaymentId) {
            return { deduplicated: false, ignored: true };
          }

          const orderRow = event.providerOrderId
            ? (db
                .prepare(`SELECT * FROM payment_orders WHERE provider_order_id = ?`)
                .get(event.providerOrderId) as Record<string, unknown> | undefined)
            : undefined;

          if (event.eventType === 'payment.captured' || event.eventType === 'order.paid') {
            if (orderRow && (orderRow.status === 'created' || orderRow.status === 'failed')) {
              const plan = getPlanByCodeOrId(Number(orderRow.plan_id));
              db.prepare(`UPDATE payment_orders SET status = 'paid', updated_at = ? WHERE id = ?`).run(
                nowIso,
                Number(orderRow.id)
              );
              const creditAmountPaise = Number(orderRow.credit_amount_paise || 0);
              if (creditAmountPaise > 0) {
                db.prepare(
                  `UPDATE referral_credit_reservations SET status='consumed',updated_at=? WHERE order_id=? AND status='reserved'`
                ).run(nowIso, Number(orderRow.id));
                db.prepare(
                  `INSERT OR IGNORE INTO referral_credit_ledger
                   (user_id,order_id,entry_type,amount_delta_paise,idempotency_key,reason,created_at)
                   VALUES (?,?,'spend',?,?, 'Premium purchase using referral credits',?)`
                ).run(
                  Number(orderRow.user_id),
                  Number(orderRow.id),
                  -creditAmountPaise,
                  `referral-spend:${orderRow.id}`,
                  nowIso
                );
              }

              if (event.providerPaymentId) {
                db.prepare(
                  `INSERT INTO payment_transactions
                    (order_id, user_id, provider, provider_payment_id, signature_verified, status, amount_paise, currency, method, metadata_json, created_at)
                   VALUES (?, ?, 'razorpay', ?, 1, 'captured', ?, ?, ?, ?, ?)
                   ON CONFLICT(provider_payment_id) DO NOTHING`
                ).run(
                  Number(orderRow.id),
                  Number(orderRow.user_id),
                  event.providerPaymentId,
                  event.amountPaise ?? Number(orderRow.amount_paise),
                  String(orderRow.currency || 'INR'),
                  event.method || '',
                  JSON.stringify({ source: 'webhook', eventType: event.eventType }),
                  nowIso
                );
              }

              if (plan) {
                activateSubscriptionTx(db, Number(orderRow.user_id), plan.id, plan.billingIntervalDays, Number(orderRow.id));
              }
              writeAuditLog('Razorpay Webhook', `Activated subscription via ${event.eventType}`, String(orderRow.id));
              eventActivatedUserId = Number(orderRow.user_id);
            }
          } else if (event.eventType === 'payment.failed') {
            if (orderRow && orderRow.status === 'created') {
              db.prepare(`UPDATE payment_orders SET status = 'failed', updated_at = ? WHERE id = ?`).run(
                nowIso,
                Number(orderRow.id)
              );
              if (event.providerPaymentId) {
                db.prepare(
                  `INSERT INTO payment_transactions
                    (order_id, user_id, provider, provider_payment_id, signature_verified, status, amount_paise, currency, method, metadata_json, created_at)
                   VALUES (?, ?, 'razorpay', ?, 1, 'failed', ?, ?, ?, ?, ?)
                   ON CONFLICT(provider_payment_id) DO NOTHING`
                ).run(
                  Number(orderRow.id),
                  Number(orderRow.user_id),
                  event.providerPaymentId,
                  event.amountPaise ?? Number(orderRow.amount_paise),
                  String(orderRow.currency || 'INR'),
                  event.method || '',
                  JSON.stringify({ source: 'webhook', eventType: event.eventType }),
                  nowIso
                );
              }
            }
          } else if (event.eventType === 'refund.processed') {
            if (event.providerPaymentId) {
              const txRow = db
                .prepare(`SELECT * FROM payment_transactions WHERE provider_payment_id = ?`)
                .get(event.providerPaymentId) as Record<string, unknown> | undefined;
              if (txRow && Number(event.amountPaise || 0) >= Number(txRow.amount_paise)) {
                db.prepare(`UPDATE payment_transactions SET status = 'refunded' WHERE id = ?`).run(Number(txRow.id));
                db.prepare(`UPDATE payment_orders SET status = 'refunded', updated_at = ? WHERE id = ?`).run(
                  nowIso,
                  Number(txRow.order_id)
                );
                db.prepare(
                  `UPDATE user_subscriptions SET status = 'cancelled', cancelled_at = ?, expires_at = ?, updated_at = ?
                   WHERE source_order_id = ? AND status = 'active'`
                ).run(nowIso, nowIso, nowIso, Number(txRow.order_id));
                writeAuditLog('Razorpay Webhook', 'Revoked subscription after refund processed', String(txRow.order_id));
              }
            }
          }

          return { deduplicated: false };
        });

        if (eventActivatedUserId) awardPendingReferralCredits(eventActivatedUserId);
        res.json({ ok: true, ...result });
      } catch (err) {
        console.error('Webhook processing error:', err);
        res.status(500).json({ code: 'WEBHOOK_PROCESSING_FAILED', error: 'Unable to process webhook.' });
      }
    }
  );

  // ---------------------------------------------------------------------------
  // 2. JSON Parser, Auth Session Attachment & CSRF Verification
  // ---------------------------------------------------------------------------
  app.use(express.json({ limit: '256kb' }));
  app.use(attachAuthUser);
  app.use('/api', verifyCsrfForMutations);

  // ---------------------------------------------------------------------------
  // 3. Health & Public Catalog Routes
  // ---------------------------------------------------------------------------
  app.get('/api/health', (req: AuthRequest, res: Response) => {
    const entitlements = req.authUser ? reconcileAndGetUserEntitlements(req.authUser.id) : null;
    res.json({
      ok: true,
      aiConfigured: Boolean(getGeminiClient()),
      paymentConfigured: activePaymentProvider.isConfigured(),
      webhookConfigured: activePaymentProvider.isWebhookConfigured(),
      authenticated: Boolean(req.authUser),
      entitlements,
    });
  });

  app.get('/api/plans', (_req: Request, res: Response) => {
    res.json({ plans: listAllPlans(false) });
  });

  // Public portfolio lookup (strictly enforces visibility === 'public' and field consent)
  app.get('/api/portfolios/public/:slug', rateLimit(60, 60_000), (req: Request, res: Response) => {
    const slug = sanitizeSlug(String(req.params.slug || ''), '');
    if (!slug) {
      res.status(404).json({ code: 'NOT_FOUND', error: 'Portfolio not found.' });
      return;
    }

    const db = getDb();
    const row = db
      .prepare(`SELECT slug, template, visibility, data_json, published_at, updated_at FROM portfolios WHERE slug = ?`)
      .get(slug) as Record<string, unknown> | undefined;

    if (!row || row.visibility !== 'public') {
      res.status(404).json({ code: 'PRIVATE_OR_MISSING', error: 'This portfolio is private or has not been published.' });
      return;
    }

    try {
      const data = JSON.parse(String(row.data_json || '{}'));
      const vis = data.visibility || {};
      // Defense-in-depth: strip hidden personal contact fields before sending over public API
      const publicPortfolio = {
        ...data,
        slug: String(row.slug),
        template: String(row.template),
        published: true,
        publishedAt: row.published_at ? String(row.published_at) : undefined,
        updatedAt: String(row.updated_at),
        contactEmail: vis.contactEmail ? data.contactEmail || '' : '',
        contactPhone: vis.contactPhone ? data.contactPhone || '' : '',
        contactLocation: vis.contactLocation ? data.contactLocation || '' : '',
      };
      res.json({ portfolio: publicPortfolio });
    } catch {
      res.status(500).json({ code: 'CORRUPT_PORTFOLIO', error: 'Unable to load public portfolio.' });
    }
  });

  // ---------------------------------------------------------------------------
  // 4. Authentication Routes (Google ID token + HMAC Cookie Session)
  // ---------------------------------------------------------------------------
  app.get('/api/auth/config', (_req: Request, res: Response) => {
    res.json({ googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || '' });
  });

  app.get('/api/auth/me', (req: AuthRequest, res: Response) => {
    if (!req.authUser) {
      res.json({ user: null, entitlements: null });
      return;
    }
    const entitlements = reconcileAndGetUserEntitlements(req.authUser.id);
    res.json({ user: req.authUser, entitlements });
  });

  app.get('/api/auth/verify-email', (req: Request, res: Response) => {
    const token = clampString(req.query.token, 128);
    if (!token) {
      res.status(400).json({ code: 'INVALID_TOKEN', error: 'Email verification token is required.' });
      return;
    }
    const db = getDb();
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const now = new Date().toISOString();
    const outcome = withTransaction((tx) => {
      const tokenRow = tx.prepare(
        `SELECT user_id FROM email_verification_tokens WHERE token_hash=? AND used_at IS NULL AND expires_at>?`
      ).get(tokenHash, now) as { user_id: number } | undefined;
      if (!tokenRow) return null;
      const claimed = tx.prepare(
        `UPDATE email_verification_tokens SET used_at=? WHERE token_hash=? AND used_at IS NULL AND expires_at>?`
      ).run(now, tokenHash, now);
      if (!claimed.changes) return null;
      tx.prepare(`UPDATE users SET email_verified_at=COALESCE(email_verified_at,?),updated_at=? WHERE id=?`)
        .run(now, now, tokenRow.user_id);
      tx.prepare(
        `UPDATE referral_attributions SET verified_at=?,status='pending_plan'
         WHERE referred_user_id=? AND status='pending_verification'`
      ).run(now, tokenRow.user_id);
      const attribution = tx.prepare(
        `SELECT referrer_user_id FROM referral_attributions WHERE referred_user_id=?`
      ).get(tokenRow.user_id) as { referrer_user_id: number } | undefined;
      return { userId: tokenRow.user_id, referrerUserId: attribution?.referrer_user_id };
    });
    if (!outcome) {
      res.status(400).json({ code: 'INVALID_TOKEN', error: 'This verification link is invalid or expired. Request a new one.' });
      return;
    }
    awardPendingReferralCredits(outcome.userId);
    if (outcome.referrerUserId) awardPendingReferralCredits(outcome.referrerUserId);
    res.redirect(302, `${getAppOrigin()}/?email_verified=1#/profile`);
  });

  app.post('/api/auth/verification/resend', requireAuth, rateLimit(5, 60_000), async (req: AuthRequest, res: Response) => {
    const db = getDb();
    const row = db.prepare(`SELECT id,email,display_name,email_verified_at FROM users WHERE id=?`)
      .get(req.authUser!.id) as { id: number; email: string; display_name: string; email_verified_at: string | null } | undefined;
    if (row?.email_verified_at) {
      res.status(409).json({ code: 'ALREADY_VERIFIED', error: 'This email address is already verified.' });
      return;
    }
    if (!row) {
      res.status(404).json({ code: 'USER_NOT_FOUND', error: 'Account was not found.' });
      return;
    }
    if (isInternalEmail(row.email)) {
      res.status(409).json({ code: 'EMAIL_NOT_AVAILABLE', error: 'Add an email address to your account before requesting email verification.' });
      return;
    }
    try {
      const token = createEmailVerificationToken(row.id);
      await sendVerificationEmail(row.email, row.display_name, token);
      res.json({ sent: true });
    } catch (error) {
      console.error('Could not send verification email:', error);
      res.status(503).json({ code: 'VERIFICATION_EMAIL_FAILED', error: 'Could not send verification email. Check Resend configuration and try again.' });
    }
  });

  app.post('/api/auth/email/link', requireAuth, rateLimit(5, 60_000), async (req: AuthRequest, res: Response) => {
    if (req.authUser!.role !== 'student') {
      res.status(403).json({ code: 'FORBIDDEN', error: 'Student accounts only.' });
      return;
    }
    const email = normalizeEmail(req.body?.email);
    if (!email) {
      res.status(400).json({ code: 'INVALID_EMAIL', error: 'Enter a valid email address.' });
      return;
    }
    const db = getDb();
    const mobileLogin = db.prepare(`SELECT 1 FROM student_auth WHERE user_id=?`).get(req.authUser!.id);
    if (!mobileLogin) {
      res.status(409).json({ code: 'MOBILE_LOGIN_REQUIRED', error: 'Set up mobile login before adding an email address.' });
      return;
    }
    const account = db.prepare(`SELECT email,display_name,email_verified_at FROM users WHERE id=?`)
      .get(req.authUser!.id) as { email: string; display_name: string; email_verified_at: string | null } | undefined;
    if (!account) {
      res.status(404).json({ code: 'USER_NOT_FOUND', error: 'Account was not found.' });
      return;
    }
    if (!isInternalEmail(account.email) || account.email_verified_at) {
      res.status(409).json({ code: 'EMAIL_ALREADY_SET', error: 'This account already has an email address. Contact support to change it.' });
      return;
    }
    if (db.prepare(`SELECT id FROM users WHERE lower(email)=? AND id<>?`).get(email, req.authUser!.id)) {
      res.status(409).json({ code: 'EMAIL_ALREADY_REGISTERED', error: 'This email belongs to another account.' });
      return;
    }
    try {
      const updated = db.prepare(
        `UPDATE users SET email=?,email_verified_at=NULL,updated_at=? WHERE id=? AND email=?`
      ).run(email, new Date().toISOString(), req.authUser!.id, account.email);
      if (!updated.changes) {
        res.status(409).json({ code: 'EMAIL_ALREADY_SET', error: 'This account already has an email address. Contact support to change it.' });
        return;
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes('users.email')) {
        res.status(409).json({ code: 'EMAIL_ALREADY_REGISTERED', error: 'This email belongs to another account.' });
        return;
      }
      throw error;
    }
    let verificationEmailSent = false;
    try {
      const token = createEmailVerificationToken(req.authUser!.id);
      await sendVerificationEmail(email, account.display_name, token);
      verificationEmailSent = true;
    } catch (error) {
      console.error('Could not send linked-account verification email:', error);
    }
    res.json({ linked: true, verificationEmailSent });
  });

  app.get('/api/referrals/summary', requireAuth, (req: AuthRequest, res: Response) => {
    if (req.authUser!.role !== 'student') {
      res.status(403).json({ code: 'FORBIDDEN', error: 'Student accounts only.' });
      return;
    }
    const db = getDb();
    const code = getReferralCode(db, req.authUser!.id);
    const counts = db.prepare(
      `SELECT COUNT(*) AS total_referrals,
         SUM(CASE WHEN verified_at IS NOT NULL THEN 1 ELSE 0 END) AS successful_registrations,
         SUM(CASE WHEN status='pending_verification' THEN 1 ELSE 0 END) AS pending_verifications
       FROM referral_attributions WHERE referrer_user_id=?`
    ).get(req.authUser!.id) as Record<string, number>;
    const balance = db.prepare(
      `SELECT COALESCE(SUM(CASE WHEN entry_type='award' THEN amount_delta_paise ELSE 0 END),0) AS earned_paise,
         COALESCE(SUM(amount_delta_paise),0) AS balance_paise
       FROM referral_credit_ledger WHERE user_id=?`
    ).get(req.authUser!.id) as { earned_paise: number; balance_paise: number };
    const reservations = db.prepare(
      `SELECT COALESCE(SUM(amount_paise),0) AS reserved_paise
       FROM referral_credit_reservations WHERE user_id=? AND status='reserved'`
    ).get(req.authUser!.id) as { reserved_paise: number };
    const base = getAppOrigin();
    res.json({
      referral: {
        code,
        link: `${base}/?ref=${encodeURIComponent(code)}#/profile`,
        totalReferrals: Number(counts.total_referrals || 0),
        successfulRegistrations: Number(counts.successful_registrations || 0),
        pendingVerifications: Number(counts.pending_verifications || 0),
        earnedPaise: Number(balance.earned_paise || 0),
        availablePaise: Math.max(0, Number(balance.balance_paise || 0) - Number(reservations.reserved_paise || 0)),
        reservedPaise: Number(reservations.reserved_paise || 0),
      },
    });
  });

  app.post('/api/auth/google', rateLimit(20, 60_000), async (req: Request, res: Response) => {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    if (!clientId) {
      res.status(503).json({ code: 'GOOGLE_SIGN_IN_NOT_CONFIGURED', error: 'Google sign-in is not configured.' });
      return;
    }
    if (!process.env.SESSION_SECRET?.trim() && process.env.NODE_ENV === 'production') {
      res.status(503).json({ code: 'SESSION_NOT_CONFIGURED', error: 'SESSION_SECRET is not configured.' });
      return;
    }

    const credential = clampString(req.body?.credential, 4096);
    if (!credential) {
      res.status(400).json({ code: 'INVALID_TOKEN', error: 'A Google ID token is required.' });
      return;
    }

    let identity;
    try {
      identity = await verifyGoogleIdToken(credential, { clientId, getKeys: googleKeyFetcher });
    } catch (error) {
      console.error('Google ID token verification is unavailable:', error);
      res.status(503).json({ code: 'GOOGLE_VERIFICATION_UNAVAILABLE', error: 'Google sign-in is temporarily unavailable.' });
      return;
    }
    if (!identity) {
      res.status(401).json({ code: 'INVALID_GOOGLE_TOKEN', error: 'Google could not verify this sign-in. Please try again.' });
      return;
    }

    const db = getDb();
    const now = new Date().toISOString();
    const referralCode = clampString(req.body?.referralCode, 32).toUpperCase();
    const discipline = clampString(req.body?.discipline, 40) || 'software-it';
    const targetRoleId = clampString(req.body?.targetRoleId, 60) || 'frontend-dev';
    const education = clampString(req.body?.education, 160);
    const locale = req.body?.locale === 'kn' || req.body?.locale === 'hi' ? req.body.locale : 'en';
    const displayName = identity.name || identity.email.split('@')[0];

    let account = db.prepare(`SELECT id,uid,email,google_sub FROM users WHERE google_sub=?`).get(identity.sub) as
      { id: number; uid: string; email: string; google_sub: string | null } | undefined;
    if (!account) {
      account = db.prepare(`SELECT id,uid,email,google_sub FROM users WHERE email=?`).get(identity.email) as
        { id: number; uid: string; email: string; google_sub: string | null } | undefined;
    }
    if (account?.google_sub && account.google_sub !== identity.sub) {
      res.status(409).json({ code: 'GOOGLE_ACCOUNT_MISMATCH', error: 'This email is already linked to a different Google account.' });
      return;
    }

    let referrer: { id: number; email: string } | undefined;
    if (!account && referralCode) {
      referrer = db.prepare(
        `SELECT u.id,u.email FROM referral_codes rc JOIN users u ON u.id=rc.user_id
         WHERE rc.code=? AND u.role='student'`
      ).get(referralCode) as { id: number; email: string } | undefined;
      if (!referrer || referrer.email.toLowerCase() === identity.email) {
        res.status(400).json({ code: 'INVALID_REFERRAL', error: 'This referral link is invalid or cannot be used for this account.' });
        return;
      }
    }

    let userId: number;
    let created = false;
    try {
      if (account) {
        const conflictingEmail = db.prepare(`SELECT id FROM users WHERE email=? AND id!=?`).get(identity.email, account.id) as
          { id: number } | undefined;
        if (conflictingEmail) {
          res.status(409).json({ code: 'GOOGLE_EMAIL_CONFLICT', error: 'This Google email is already assigned to another HireHive account.' });
          return;
        }
        const linked = db.prepare(
          `UPDATE users
           SET email=?,google_sub=?,email_verified_at=COALESCE(email_verified_at,?),picture_url=?,
               display_name=CASE WHEN trim(display_name)='' THEN ? ELSE display_name END,updated_at=?
           WHERE id=? AND (google_sub IS NULL OR google_sub=?)`
        ).run(identity.email, identity.sub, now, identity.picture, displayName, now, account.id, identity.sub);
        const linkedAccount = db.prepare(`SELECT google_sub FROM users WHERE id=?`)
          .get(account.id) as { google_sub: string | null } | undefined;
        if (!linked.changes && linkedAccount?.google_sub !== identity.sub) {
          res.status(409).json({ code: 'GOOGLE_ACCOUNT_LINK_FAILED', error: 'Could not link this Google account. Please try again.' });
          return;
        }
        userId = account.id;
      } else {
        let referrerUserId: number | null = referrer?.id || null;
        const result = withTransaction((txDb) => {
          const uid = `hh_${crypto.randomUUID()}`;
          const insert = txDb.prepare(
            `INSERT INTO users
               (uid,google_sub,email,email_verified_at,display_name,picture_url,role,education,discipline,target_role_id,locale,consent_json,created_at,updated_at)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,'{}',?,?)
             ON CONFLICT DO NOTHING`
          ).run(
            uid,
            identity.sub,
            identity.email,
            now,
            displayName,
            identity.picture,
            isAllowlistedAdminEmail(identity.email) ? 'admin' : 'student',
            education,
            discipline,
            targetRoleId,
            locale,
            now,
            now
          );
          if (!insert.changes) {
            const concurrent = txDb.prepare(`SELECT id,google_sub FROM users WHERE google_sub=? OR email=? LIMIT 1`)
              .get(identity.sub, identity.email) as { id: number; google_sub: string | null } | undefined;
            if (!concurrent || concurrent.google_sub && concurrent.google_sub !== identity.sub) {
              return { userId: 0, created: false, conflict: true };
            }
            if (!concurrent.google_sub) {
              txDb.prepare(
                `UPDATE users SET google_sub=?,email_verified_at=COALESCE(email_verified_at,?),picture_url=?,updated_at=?
                 WHERE id=? AND google_sub IS NULL`
              ).run(identity.sub, now, identity.picture, now, concurrent.id);
            }
            return { userId: concurrent.id, created: false, conflict: false };
          }

          const newId = Number(insert.lastInsertRowid);
          txDb.prepare(
            `INSERT INTO workspace_progress (user_id,skill_gap_json,course_progress_json,saved_certs_json,updated_at)
             VALUES (?,'{}','{}','{}',?)`
          ).run(newId, now);
          const newReferralCode = crypto.randomBytes(8).toString('hex').toUpperCase();
          txDb.prepare(`INSERT INTO referral_codes (user_id,code,created_at) VALUES (?,?,?)`)
            .run(newId, newReferralCode, now);
          if (referrer) {
            txDb.prepare(
              `INSERT INTO referral_attributions
                 (referral_code,referrer_user_id,referred_user_id,status,created_at,verified_at)
               VALUES (?,?,?,'pending_plan',?,?)`
            ).run(referralCode, referrer.id, newId, now, now);
          }
          return { userId: newId, created: true, conflict: false };
        });
        if (result.conflict || !result.userId) {
          res.status(409).json({ code: 'GOOGLE_ACCOUNT_CONFLICT', error: 'This Google account could not be linked. Please try again.' });
          return;
        }
        userId = result.userId;
        created = result.created;
        if (referrerUserId) awardPendingReferralCredits(referrerUserId);
      }
    } catch (error) {
      console.error('Google sign-in account update failed:', error);
      res.status(500).json({ code: 'GOOGLE_ACCOUNT_FAILED', error: 'Could not create or update your HireHive account.' });
      return;
    }

    const userRow = db.prepare(`SELECT uid FROM users WHERE id=?`).get(userId) as { uid: string } | undefined;
    if (!userRow) throw new Error('Google sign-in completed without a user record.');
    const user = getUserByUid(userRow.uid);
    if (!user) throw new Error('Google sign-in user record could not be loaded.');
    getReferralCode(db, userId);
    awardPendingReferralCredits(userId);
    setSessionCookie(res, createSessionToken(userRow.uid));
    res.json({ user, entitlements: reconcileAndGetUserEntitlements(userId), created });
  });

  app.post('/api/auth/register', rateLimit(10, 60_000), async (req: Request, res: Response) => {
    if (process.env.NODE_ENV === 'production' && !process.env.SESSION_SECRET?.trim()) {
      res.status(503).json({ code: 'SESSION_NOT_CONFIGURED', error: 'Secure sessions are not configured.' });
      return;
    }

    const parsed = parseStudentRegistration(req.body);
    if (!parsed.ok) {
      res.status(400).json({ code: 'INVALID_REGISTRATION', error: parsed.error });
      return;
    }
    const input = parsed.value;
    const email = input.email || internalEmailForMobile(input.mobileNumber);
    const db = getDb();

    if (db.prepare(`SELECT user_id FROM student_auth WHERE mobile_e164=?`).get(input.mobileNumber)) {
      res.status(409).json({ code: 'MOBILE_ALREADY_REGISTERED', error: 'An account already uses this mobile number. Please log in instead.' });
      return;
    }
    if (input.email && db.prepare(`SELECT id FROM users WHERE lower(email)=?`).get(input.email)) {
      res.status(409).json({ code: 'EMAIL_ALREADY_REGISTERED', error: 'This email belongs to an existing account. Sign in to that account and add mobile login from your profile.' });
      return;
    }

    const referralCode = input.referralCode;
    const referrer = referralCode
      ? db.prepare(
          `SELECT u.id,u.email FROM referral_codes rc JOIN users u ON u.id=rc.user_id
           WHERE rc.code=? AND u.role='student'`
        ).get(referralCode) as { id: number; email: string } | undefined
      : undefined;
    if (referralCode && (!referrer || referrer.email.toLowerCase() === email.toLowerCase())) {
      res.status(400).json({ code: 'INVALID_REFERRAL', error: 'This referral link is invalid or cannot be used for this account.' });
      return;
    }

    const now = new Date().toISOString();
    const uid = `hh_${crypto.randomUUID()}`;
    const passwordHash = await hashPassword(input.password);
    try {
      withTransaction((tx) => {
        const inserted = tx.prepare(
          `INSERT INTO users
             (uid,email,google_sub,display_name,role,education,discipline,target_role_id,locale,consent_json,email_verified_at,created_at,updated_at)
           VALUES (?, ?, NULL, ?, 'student', ?, 'software-it', 'frontend-dev', 'en', '{}', NULL, ?, ?)`
        ).run(uid, email, input.fullName, `${input.degreeCourse} / Year ${input.currentYear}`, now, now);
        const userId = Number(inserted.lastInsertRowid);
        tx.prepare(
          `INSERT INTO student_auth (user_id,mobile_e164,password_hash,created_at,updated_at) VALUES (?,?,?,?,?)`
        ).run(userId, input.mobileNumber, passwordHash, now, now);
        tx.prepare(
          `INSERT INTO student_registration_profiles
             (user_id,college_name,degree_course,department,current_year,graduation_year,city,updated_at)
           VALUES (?,?,?,?,?,?,?,?)`
        ).run(
          userId,
          input.collegeName,
          input.degreeCourse,
          input.department,
          input.currentYear,
          input.graduationYear,
          input.city,
          now
        );
        tx.prepare(
          `INSERT INTO workspace_progress (user_id,skill_gap_json,course_progress_json,saved_certs_json,updated_at)
           VALUES (?,'{}','{}','{}',?)`
        ).run(userId, now);
        tx.prepare(`INSERT INTO referral_codes (user_id,code,created_at) VALUES (?,?,?)`)
          .run(userId, crypto.randomBytes(8).toString('hex').toUpperCase(), now);
        if (referrer) {
          tx.prepare(
            `INSERT INTO referral_attributions
               (referral_code,referrer_user_id,referred_user_id,status,created_at)
             VALUES (?,?,?,'pending_verification',?)`
          ).run(referralCode, referrer.id, userId, now);
        }
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message.includes('student_auth.mobile_e164')) {
        res.status(409).json({ code: 'MOBILE_ALREADY_REGISTERED', error: 'An account already uses this mobile number. Please log in instead.' });
        return;
      }
      if (message.includes('users.email')) {
        res.status(409).json({ code: 'EMAIL_ALREADY_REGISTERED', error: 'This email belongs to an existing account. Sign in to that account and add mobile login from your profile.' });
        return;
      }
      console.error('Student registration failed:', error);
      res.status(500).json({ code: 'REGISTRATION_FAILED', error: 'Could not create your account. Please try again.' });
      return;
    }

    const user = getUserByUid(uid);
    if (!user) throw new Error('Student registration completed without a user record.');
    const userId = user.id;
    let verificationEmailSent = false;
    if (input.email) {
      try {
        const token = createEmailVerificationToken(userId);
        await sendVerificationEmail(input.email, input.fullName, token);
        verificationEmailSent = true;
      } catch (error) {
        console.error('Could not send optional student verification email:', error);
      }
    }
    getReferralCode(db, userId);
    setSessionCookie(res, createSessionToken(uid));
    res.status(201).json({
      user,
      entitlements: reconcileAndGetUserEntitlements(userId),
      created: true,
      verificationEmailSent,
    });
  });

  app.post('/api/auth/login', rateLimit(10, 60_000), async (req: Request, res: Response) => {
    if (process.env.NODE_ENV === 'production' && !process.env.SESSION_SECRET?.trim()) {
      res.status(503).json({ code: 'SESSION_NOT_CONFIGURED', error: 'Secure sessions are not configured.' });
      return;
    }
    const mobileNumber = normalizeMobileNumber(req.body?.mobileNumber);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!mobileNumber || !password || password.length > 128) {
      res.status(400).json({ code: 'INVALID_CREDENTIALS', error: 'Enter a valid mobile number and password.' });
      return;
    }
    const db = getDb();
    const account = db.prepare(
      `SELECT u.uid,u.id,sa.password_hash
       FROM student_auth sa JOIN users u ON u.id=sa.user_id
       WHERE sa.mobile_e164=? AND u.role='student'`
    ).get(mobileNumber) as { uid: string; id: number; password_hash: string } | undefined;
    const valid = await verifyPassword(password, account?.password_hash);
    if (!account || !valid) {
      res.status(401).json({ code: 'INVALID_CREDENTIALS', error: 'Mobile number or password is incorrect.' });
      return;
    }
    const user = getUserByUid(account.uid);
    if (!user) throw new Error('Student login completed without a user record.');
    setSessionCookie(res, createSessionToken(account.uid));
    res.json({ user, entitlements: reconcileAndGetUserEntitlements(account.id) });
  });

  app.post('/api/auth/mobile/link', requireAuth, rateLimit(5, 60_000), async (req: AuthRequest, res: Response) => {
    if (req.authUser!.role !== 'student') {
      res.status(403).json({ code: 'FORBIDDEN', error: 'Student accounts only.' });
      return;
    }
    const mobileNumber = normalizeMobileNumber(req.body?.mobileNumber);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const passwordError = validatePassword(password);
    if (!mobileNumber || passwordError || req.body?.passwordConfirmation !== password) {
      res.status(400).json({ code: 'INVALID_CREDENTIALS', error: passwordError || 'Enter a valid mobile number and matching password confirmation.' });
      return;
    }
    const now = new Date().toISOString();
    const passwordHash = await hashPassword(password);
    try {
      getDb().prepare(
        `INSERT INTO student_auth (user_id,mobile_e164,password_hash,created_at,updated_at) VALUES (?,?,?,?,?)`
      ).run(req.authUser!.id, mobileNumber, passwordHash, now, now);
    } catch (error) {
      if (error instanceof Error && error.message.includes('UNIQUE constraint failed')) {
        res.status(409).json({ code: 'MOBILE_ALREADY_REGISTERED', error: 'This mobile number is already linked to an account.' });
        return;
      }
      console.error('Could not link mobile login:', error);
      res.status(500).json({ code: 'MOBILE_LINK_FAILED', error: 'Could not set up mobile login. Please try again.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/auth/forgot-password', rateLimit(5, 60_000), async (req: Request, res: Response) => {
    const mobileNumber = normalizeMobileNumber(req.body?.mobileNumber);
    if (!mobileNumber) {
      res.status(400).json({ code: 'INVALID_MOBILE', error: 'Enter a valid mobile number.' });
      return;
    }
    if (!process.env.RESEND_API_KEY?.trim() || !process.env.EMAIL_FROM?.trim()) {
      res.status(503).json({ code: 'PASSWORD_RESET_NOT_CONFIGURED', error: 'Password recovery is not configured. SMS recovery is not available; contact HireHive support.' });
      return;
    }
    const account = getDb().prepare(
      `SELECT u.id,u.email,u.display_name
       FROM student_auth sa JOIN users u ON u.id=sa.user_id
       WHERE sa.mobile_e164=? AND u.email_verified_at IS NOT NULL`
    ).get(mobileNumber) as { id: number; email: string; display_name: string } | undefined;
    if (account && !isInternalEmail(account.email)) {
      const token = createPasswordResetToken(account.id);
      try {
        await sendPasswordResetEmail(account.email, account.display_name, token);
      } catch (error) {
        console.error('Could not send password reset email:', error);
        res.status(503).json({ code: 'PASSWORD_RESET_EMAIL_FAILED', error: 'Could not send a password reset email. Please try again later.' });
        return;
      }
    }
    res.json({ sent: true });
  });

  app.post('/api/auth/reset-password', rateLimit(10, 60_000), async (req: Request, res: Response) => {
    const token = clampString(req.body?.token, 128);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const passwordError = validatePassword(password);
    if (!/^[a-f0-9]{64}$/i.test(token) || passwordError || req.body?.passwordConfirmation !== password) {
      res.status(400).json({ code: 'INVALID_RESET', error: passwordError || 'The reset link or password is invalid.' });
      return;
    }
    const now = new Date().toISOString();
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const tokenRow = getDb().prepare(
      `SELECT user_id FROM password_reset_tokens WHERE token_hash=? AND used_at IS NULL AND expires_at>?`
    ).get(tokenHash, now) as { user_id: number } | undefined;
    if (!tokenRow) {
      res.status(400).json({ code: 'INVALID_RESET', error: 'This reset link is invalid or expired. Request a new one.' });
      return;
    }
    const passwordHash = await hashPassword(password);
    const updated = withTransaction((tx) => {
      const claimed = tx.prepare(
        `UPDATE password_reset_tokens SET used_at=? WHERE token_hash=? AND used_at IS NULL AND expires_at>?`
      ).run(now, tokenHash, now);
      if (!claimed.changes) return false;
      const changed = tx.prepare(
        `UPDATE student_auth SET password_hash=?,updated_at=?
         WHERE user_id=(SELECT user_id FROM password_reset_tokens WHERE token_hash=?)`
      ).run(passwordHash, now, tokenHash);
      if (!changed.changes) throw new Error('Password reset token has no mobile login.');
      return true;
    });
    if (!updated) {
      res.status(400).json({ code: 'INVALID_RESET', error: 'This reset link is invalid or expired. Request a new one.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/auth/logout', (_req: Request, res: Response) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // 5. Authenticated Student Workspace, Progress & Account Routes
  // ---------------------------------------------------------------------------
  app.get('/api/workspace', requireAuth, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const db = getDb();

    const progRow = db
      .prepare(`SELECT last_roast_json, skill_gap_json, course_progress_json, saved_certs_json FROM workspace_progress WHERE user_id = ?`)
      .get(user.id) as Record<string, string | null> | undefined;

    const interviewRows = db
      .prepare(`SELECT * FROM interview_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 40`)
      .all(user.id) as Record<string, unknown>[];

    const portfolioRow = db
      .prepare(`SELECT slug, template, visibility, data_json, published_at, updated_at FROM portfolios WHERE user_id = ?`)
      .get(user.id) as Record<string, unknown> | undefined;

    const interviews = interviewRows.map((r) => ({
      id: String(r.id),
      roleId: String(r.role_id),
      roleTitle: String(r.role_title),
      roleFamily: String(r.role_family),
      industry: String(r.industry),
      seniority: String(r.experience_level),
      interviewType: String(r.interview_type),
      difficulty: String(r.difficulty),
      durationMinutes: Number(r.duration_minutes || 20),
      totalQuestions: Number(r.total_questions || 5),
      locale: String(r.locale || 'en'),
      mode: String(r.mode || 'live-ai'),
      status: String(r.status),
      turns: JSON.parse(String(r.turns_json || '[]')),
      feedback: r.feedback_json ? JSON.parse(String(r.feedback_json)) : undefined,
      overallScore: r.overall_score !== null && r.overall_score !== undefined ? Number(r.overall_score) : undefined,
      saved: true,
      createdAt: String(r.created_at),
    }));

    let portfolio = null;
    if (portfolioRow) {
      const parsed = JSON.parse(String(portfolioRow.data_json || '{}'));
      portfolio = {
        ...parsed,
        slug: String(portfolioRow.slug),
        template: String(portfolioRow.template),
        published: portfolioRow.visibility === 'public',
        publishedAt: portfolioRow.published_at ? String(portfolioRow.published_at) : undefined,
        updatedAt: String(portfolioRow.updated_at),
      };
    }

    res.json({
      user,
      entitlements: reconcileAndGetUserEntitlements(user.id),
      lastRoastSummary: progRow?.last_roast_json ? JSON.parse(progRow.last_roast_json) : null,
      skillGapProgress: progRow?.skill_gap_json ? JSON.parse(progRow.skill_gap_json) : {},
      courseProgress: progRow?.course_progress_json ? JSON.parse(progRow.course_progress_json) : {},
      savedCerts: progRow?.saved_certs_json ? JSON.parse(progRow.saved_certs_json) : {},
      savedInterviews: interviews,
      portfolio,
    });
  });

  app.put('/api/workspace/profile', requireAuth, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const displayName = clampString(req.body?.displayName, 80) || user.displayName;
    const education = clampString(req.body?.education, 160);
    const discipline = clampString(req.body?.discipline, 40) || user.discipline;
    const targetRoleId = clampString(req.body?.targetRoleId, 60) || user.targetRoleId;
    const locale = req.body?.locale === 'kn' || req.body?.locale === 'hi' ? req.body.locale : 'en';
    const consent = req.body?.consent && typeof req.body.consent === 'object' ? req.body.consent : user.consent;

    const db = getDb();
    db.prepare(
      `UPDATE users SET display_name = ?, education = ?, discipline = ?, target_role_id = ?, locale = ?, consent_json = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      displayName,
      education,
      discipline,
      targetRoleId,
      locale,
      JSON.stringify({
        aiInterviewContext: Boolean(consent.aiInterviewContext),
        aiPortfolioDrafting: Boolean(consent.aiPortfolioDrafting),
        publicCertificateName: Boolean(consent.publicCertificateName),
      }),
      new Date().toISOString(),
      user.id
    );

    res.json({ user: getUserByUid(user.uid) });
  });

  app.put('/api/workspace/progress', requireAuth, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const db = getDb();
    const nowIso = new Date().toISOString();

    const lastRoast = req.body?.lastRoastSummary ? JSON.stringify(req.body.lastRoastSummary) : null;
    const skillGap = JSON.stringify(req.body?.skillGapProgress || {});
    const courseProgress = JSON.stringify(req.body?.courseProgress || {});
    const savedCerts = JSON.stringify(req.body?.savedCerts || {});

    db.prepare(
      `INSERT INTO workspace_progress (user_id, last_roast_json, skill_gap_json, course_progress_json, saved_certs_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         last_roast_json = COALESCE(excluded.last_roast_json, workspace_progress.last_roast_json),
         skill_gap_json = excluded.skill_gap_json,
         course_progress_json = excluded.course_progress_json,
         saved_certs_json = excluded.saved_certs_json,
         updated_at = excluded.updated_at`
    ).run(user.id, lastRoast, skillGap, courseProgress, savedCerts, nowIso);

    // Sync normalized Phase 3 tables
    try {
      const sg = req.body?.skillGapProgress || {};
      const skillStmt = db.prepare(
        `INSERT INTO user_skills (user_id, skill_id, skill_name, status, self_assessed, proof_note, source, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'job-gap', ?)
         ON CONFLICT(user_id, skill_id) DO UPDATE SET
           status = excluded.status, self_assessed = excluded.self_assessed, proof_note = excluded.proof_note, updated_at = excluded.updated_at`
      );
      for (const [skillId, val] of Object.entries(sg) as [string, any][]) {
        const st = val?.status === 'completed' || val?.status === 'started' ? val.status : 'not-started';
        skillStmt.run(user.id, skillId, skillId, st, val?.selfAssessed ? 1 : 0, String(val?.proofNote || ''), nowIso);
      }

      const cp = req.body?.courseProgress || {};
      const courseStmt = db.prepare(
        `INSERT INTO course_progress_records (user_id, course_id, completed_lessons_json, quiz_scores_json, task_notes_json, certificate_id, certificate_issued_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id, course_id) DO UPDATE SET
           completed_lessons_json = excluded.completed_lessons_json, quiz_scores_json = excluded.quiz_scores_json, task_notes_json = excluded.task_notes_json, certificate_id = COALESCE(excluded.certificate_id, course_progress_records.certificate_id), certificate_issued_at = COALESCE(excluded.certificate_issued_at, course_progress_records.certificate_issued_at), updated_at = excluded.updated_at`
      );
      for (const [courseId, val] of Object.entries(cp) as [string, any][]) {
        courseStmt.run(
          user.id,
          courseId,
          JSON.stringify(Array.isArray(val?.completedLessonIds) ? val.completedLessonIds : []),
          JSON.stringify(val?.quizScores || {}),
          JSON.stringify(val?.taskNotes || {}),
          val?.certificateId || null,
          val?.certificateIssuedAt || null,
          nowIso
        );
      }

      const sc = req.body?.savedCerts || {};
      const certStmt = db.prepare(
        `INSERT INTO saved_certifications_records (user_id, cert_id, status, saved_at, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(user_id, cert_id) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at`
      );
      for (const [certId, val] of Object.entries(sc) as [string, any][]) {
        const st = val?.status === 'completed' || val?.status === 'in-progress' ? val.status : 'planned';
        certStmt.run(user.id, certId, st, String(val?.savedAt || nowIso), nowIso);
      }
    } catch {
      // keep non-fatal
    }

    res.json({ ok: true });
  });

  app.delete('/api/workspace/account', requireAuth, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const db = getDb();
    db.prepare(`DELETE FROM users WHERE id = ?`).run(user.id);
    clearSessionCookie(res);
    writeAuditLog('Self-service User', 'Deleted account and personal records', `user:${user.uid}`);
    res.json({ ok: true });
  });

  app.post('/api/reports', requireAuth, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const targetType = clampString(req.body?.targetType, 40) || 'ai-feedback';
    const targetId = clampString(req.body?.targetId, 80);
    const targetTitle = clampString(req.body?.targetTitle, 140);
    const reason = clampString(req.body?.reason, 800);

    if (!reason) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Report reason is required.' });
      return;
    }

    const db = getDb();
    const id = `rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    db.prepare(
      `INSERT INTO moderation_reports (id, user_id, target_type, target_id, target_title, reason, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'open', ?)`
    ).run(id, user.id, targetType, targetId, targetTitle, reason, nowIso);

    writeAuditLog(user.displayName, `Submitted report (${targetType})`, targetTitle);
    res.status(201).json({ id, createdAt: nowIso, status: 'open' });
  });

  // ---------------------------------------------------------------------------
  // 6. AI One-on-One Interview Studio Routes (Backend Quota Enforced)
  // ---------------------------------------------------------------------------
  app.post('/api/ai/interview/start', requireAuth, rateLimit(20, 60_000), async (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'MISSING_KEY',
        error: 'Gemini API key is not configured in Settings -> Secrets.',
        entitlements: reconcileAndGetUserEntitlements(user.id),
      });
      return;
    }

    const roleId = clampString(req.body?.roleId, 60) || 'software-dev';
    const roleTitle = clampString(req.body?.roleTitle, 100);
    const roleFamily = clampString(req.body?.roleFamily, 80);
    const industry = clampString(req.body?.industry, 80) || 'General / Campus';
    const experienceLevel = clampString(req.body?.experienceLevel, 40) || 'Fresher (0 yrs)';
    const interviewType = clampString(req.body?.interviewType, 40) || 'Mixed';
    const difficulty = clampString(req.body?.difficulty, 30) || 'Standard';
    const durationMinutes = Math.min(45, Math.max(5, Number(req.body?.durationMinutes) || 20));
    const totalQuestions = Math.min(8, Math.max(3, Number(req.body?.totalQuestions) || 5));
    const locale = clampString(req.body?.locale, 10) || user.locale;
    const contextSummary = clampString(req.body?.contextSummary, 1400);

    if (!roleTitle || !roleFamily) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Target role and discipline are required.' });
      return;
    }

    const quotaCheck = consumeUserQuota(user.id, 'interview_session');
    if (!quotaCheck.allowed) {
      res.status(402).json({
        code: 'QUOTA_EXCEEDED',
        error: `Monthly AI interview limit reached (${quotaCheck.limit} on ${quotaCheck.snapshot.plan.name}). Upgrade your plan or use Offline Demo Mode.`,
        entitlements: quotaCheck.snapshot,
      });
      return;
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

      const sessionId = `int-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const nowIso = new Date().toISOString();
      const firstTurn = {
        id: `turn-1-${Date.now()}`,
        speaker: 'interviewer',
        modality: 'text',
        content: `${parsed.greeting || 'Welcome to your practice session.'}\n\n${parsed.question || ''}`,
        questionCategory: String(parsed.questionCategory || 'technical'),
        focusArea: String(parsed.focusArea || 'Role readiness'),
        timestamp: nowIso,
      };

      const db = getDb();
      db.prepare(
        `INSERT INTO interview_sessions
          (id, user_id, role_id, role_title, role_family, industry, experience_level, interview_type, difficulty, duration_minutes, total_questions, locale, mode, status, turns_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'live-ai', 'in-progress', ?, ?, ?)`
      ).run(
        sessionId,
        user.id,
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
        nowIso,
        nowIso
      );

      res.json({
        sessionId,
        greeting: String(parsed.greeting || 'Welcome to your practice session.'),
        question: String(parsed.question || ''),
        questionCategory: String(parsed.questionCategory || 'technical'),
        focusArea: String(parsed.focusArea || 'Role readiness'),
        entitlements: quotaCheck.snapshot,
      });
    } catch (err) {
      console.error('Interview start error:', err);
      res.status(502).json({
        code: 'UPSTREAM_ERROR',
        error: 'Unable to generate interview question right now. Please retry or use Offline Demo Mode.',
        entitlements: quotaCheck.snapshot,
      });
    }
  });

  app.post('/api/ai/interview/hint', requireAuth, rateLimit(30, 60_000), async (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ code: 'MISSING_KEY', error: 'Gemini API key is not configured.' });
      return;
    }

    const roleTitle = clampString(req.body?.roleTitle, 100);
    const industry = clampString(req.body?.industry, 80) || 'General';
    const question = clampString(req.body?.question, 800);
    const locale = clampString(req.body?.locale, 10) || user.locale;

    if (!question) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Current question is required for a hint.' });
      return;
    }

    const quotaCheck = consumeUserQuota(user.id, 'interview_hint');
    if (!quotaCheck.allowed) {
      res.status(402).json({
        code: 'QUOTA_EXCEEDED',
        error: `Monthly AI hint limit reached (${quotaCheck.limit} on ${quotaCheck.snapshot.plan.name}). Upgrade to unlock more hints.`,
        entitlements: quotaCheck.snapshot,
      });
      return;
    }

    try {
      const parsed = await generateInterviewHint(ai, { roleTitle, industry, question, locale });
      res.json({
        hint: String(parsed.hint || ''),
        keyConceptsToConsider: Array.isArray(parsed.keyConceptsToConsider) ? parsed.keyConceptsToConsider : [],
        entitlements: quotaCheck.snapshot,
      });
    } catch (err) {
      console.error('Interview hint error:', err);
      res.status(502).json({ code: 'UPSTREAM_ERROR', error: 'Unable to fetch a hint right now.' });
    }
  });

  app.post('/api/ai/interview/answer', requireAuth, rateLimit(40, 60_000), async (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ code: 'MISSING_KEY', error: 'Gemini API key is not configured.' });
      return;
    }

    const sessionId = clampString(req.body?.sessionId, 80);
    const roleTitle = clampString(req.body?.roleTitle, 100);
    const industry = clampString(req.body?.industry, 80) || 'General / Campus';
    const experienceLevel = clampString(req.body?.experienceLevel, 40) || 'Fresher (0 yrs)';
    const interviewType = clampString(req.body?.interviewType, 40) || 'Mixed';
    const difficulty = clampString(req.body?.difficulty, 30) || 'Standard';
    const locale = clampString(req.body?.locale, 10) || user.locale;
    const currentIndex = Math.max(1, Number(req.body?.currentIndex) || 1);
    const totalQuestions = Math.min(8, Math.max(3, Number(req.body?.totalQuestions) || 5));
    const latestAnswer = clampString(req.body?.latestAnswer, 2500);
    const transcript = Array.isArray(req.body?.transcript) ? req.body.transcript.slice(-14) : [];

    if (!roleTitle || !latestAnswer) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Please write an answer before submitting.' });
      return;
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

      const isLast = currentIndex >= totalQuestions;
      if (sessionId) {
        const db = getDb();
        db.prepare(`UPDATE interview_sessions SET turns_json = ?, updated_at = ? WHERE id = ? AND user_id = ?`).run(
          JSON.stringify(transcript),
          new Date().toISOString(),
          sessionId,
          user.id
        );
      }

      res.json({
        turnEvaluation: parsed.turnEvaluation || {
          turnScore: 70,
          strengthNote: 'Response recorded.',
          improvementTip: 'Consider grounding your explanation in one concrete tool or step.',
        },
        acknowledgement: String(parsed.acknowledgement || 'Thank you for sharing that response.'),
        nextQuestion: isLast ? '' : String(parsed.nextQuestion || ''),
        questionCategory: String(parsed.questionCategory || 'behavioral'),
        focusArea: String(parsed.focusArea || 'Problem-solving'),
        completed: isLast,
      });
    } catch (err) {
      console.error('Interview answer error:', err);
      res.status(502).json({ code: 'UPSTREAM_ERROR', error: 'Unable to evaluate answer right now. Please retry.' });
    }
  });

  app.post('/api/ai/interview/feedback', requireAuth, rateLimit(20, 60_000), async (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ code: 'MISSING_KEY', error: 'Gemini API key is not configured.' });
      return;
    }

    const sessionId = clampString(req.body?.sessionId, 80);
    const roleTitle = clampString(req.body?.roleTitle, 100);
    const industry = clampString(req.body?.industry, 80) || 'General / Campus';
    const experienceLevel = clampString(req.body?.experienceLevel, 40) || 'Fresher (0 yrs)';
    const interviewType = clampString(req.body?.interviewType, 40) || 'Mixed';
    const difficulty = clampString(req.body?.difficulty, 30) || 'Standard';
    const locale = clampString(req.body?.locale, 10) || user.locale;
    const transcript = Array.isArray(req.body?.transcript) ? req.body.transcript.slice(0, 24) : [];

    if (!roleTitle || transcript.length === 0) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Transcript is required for evaluation.' });
      return;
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
        const db = getDb();
        db.prepare(
          `UPDATE interview_sessions
           SET status = 'completed', turns_json = ?, feedback_json = ?, overall_score = ?, updated_at = ?
           WHERE id = ? AND user_id = ?`
        ).run(JSON.stringify(transcript), JSON.stringify(report), overallScore, new Date().toISOString(), sessionId, user.id);
        recordReadinessSnapshot(user.id);
      }

      res.json({
        feedback: { ...report, overallScore },
        entitlements: reconcileAndGetUserEntitlements(user.id),
      });
    } catch (err) {
      console.error('Interview feedback error:', err);
      res.status(502).json({ code: 'UPSTREAM_ERROR', error: 'Unable to compile interview evaluation right now.' });
    }
  });

  app.post('/api/interviews', requireAuth, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const s = req.body?.session;
    if (!s || typeof s !== 'object' || !s.id) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Valid interview session object required.' });
      return;
    }

    const db = getDb();
    const nowIso = new Date().toISOString();
    const overallScore =
      typeof s.feedback?.overallScore === 'number' ? Math.min(100, Math.max(0, s.feedback.overallScore)) : null;
    const sessionId = clampString(s.id, 80);
    const existingSession = db
      .prepare(`SELECT user_id FROM interview_sessions WHERE id = ?`)
      .get(sessionId) as { user_id: number } | undefined;
    if (existingSession && existingSession.user_id !== user.id) {
      res.status(403).json({ code: 'FORBIDDEN', error: 'You cannot modify another user interview session.' });
      return;
    }

    db.prepare(
      `INSERT INTO interview_sessions
        (id, user_id, role_id, role_title, role_family, industry, experience_level, interview_type, difficulty, duration_minutes, total_questions, locale, mode, status, turns_json, feedback_json, overall_score, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         status = excluded.status,
         turns_json = excluded.turns_json,
         feedback_json = excluded.feedback_json,
         overall_score = excluded.overall_score,
         updated_at = excluded.updated_at`
    ).run(
      sessionId,
      user.id,
      clampString(s.roleId, 60),
      clampString(s.roleTitle, 120),
      clampString(s.roleFamily, 80),
      clampString(s.industry, 80) || 'General / Campus',
      clampString(s.seniority, 40) || 'Fresher',
      clampString(s.interviewType, 40) || 'Mixed',
      clampString(s.difficulty, 30) || 'Standard',
      Number(s.durationMinutes || 20),
      Number(s.totalQuestions || 5),
      clampString(s.locale, 10) || 'en',
      clampString(s.mode, 20) || 'offline-demo',
      s.status === 'cancelled' ? 'cancelled' : 'completed',
      JSON.stringify(s.turns || []),
      s.feedback ? JSON.stringify(s.feedback) : null,
      overallScore,
      String(s.createdAt || nowIso),
      nowIso
    );
    recordReadinessSnapshot(user.id);

    res.json({ ok: true });
  });

  app.delete('/api/interviews/:id', requireAuth, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const id = clampString(String(req.params.id || ''), 80);
    const db = getDb();
    db.prepare(`DELETE FROM interview_sessions WHERE id = ? AND user_id = ?`).run(id, user.id);
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // 7. AI Portfolio Builder Routes (Backend Visibility & Template Enforcement)
  // ---------------------------------------------------------------------------
  app.put('/api/portfolios/me', requireAuth, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const portfolio = req.body?.portfolio;
    if (!portfolio || typeof portfolio !== 'object') {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Portfolio payload required.' });
      return;
    }

    const entitlements = reconcileAndGetUserEntitlements(user.id);
    const requestedTemplate = clampString(portfolio.template, 50) || 'minimal-professional';
    if (!entitlements.plan.quotas.allowedTemplates.includes(requestedTemplate)) {
      res.status(403).json({
        code: 'TEMPLATE_UPGRADE_REQUIRED',
        error: `Template "${requestedTemplate}" requires Starter Monthly or higher. Please upgrade your plan or select an available template.`,
      });
      return;
    }

    const desiredSlug = sanitizeSlug(String(portfolio.slug || ''), `student-${user.id}`);
    const db = getDb();
    const conflict = db
      .prepare(`SELECT user_id FROM portfolios WHERE slug = ? AND user_id != ?`)
      .get(desiredSlug, user.id) as { user_id: number } | undefined;

    if (conflict) {
      res.status(409).json({
        code: 'SLUG_TAKEN',
        error: `The portfolio URL "${desiredSlug}" is already taken. Try adding a number or rotating your slug.`,
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const visibility = portfolio.published ? 'public' : 'private';
    const publishedAt = portfolio.published ? portfolio.publishedAt || nowIso : null;

    const cleanData = {
      ...portfolio,
      slug: desiredSlug,
      template: requestedTemplate,
      published: Boolean(portfolio.published),
      publishedAt,
      updatedAt: nowIso,
    };

    db.prepare(
      `INSERT INTO portfolios (user_id, slug, template, visibility, data_json, published_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         slug = excluded.slug,
         template = excluded.template,
         visibility = excluded.visibility,
         data_json = excluded.data_json,
         published_at = excluded.published_at,
         updated_at = excluded.updated_at`
    ).run(user.id, desiredSlug, requestedTemplate, visibility, JSON.stringify(cleanData), publishedAt, nowIso);

    res.json({ portfolio: cleanData });
  });

  app.post('/api/ai/portfolio/draft', requireAuth, rateLimit(20, 60_000), async (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'MISSING_KEY',
        error: 'Gemini API key is not configured in Settings -> Secrets.',
        entitlements: reconcileAndGetUserEntitlements(user.id),
      });
      return;
    }

    if (!req.body?.explicitConsent) {
      res.status(400).json({ code: 'CONSENT_REQUIRED', error: 'Explicit user approval is required before AI enhancement.' });
      return;
    }

    const facts = req.body?.facts;
    if (!facts || typeof facts !== 'object') {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'User-supplied portfolio facts are required.' });
      return;
    }

    const quotaCheck = consumeUserQuota(user.id, 'portfolio_ai');
    if (!quotaCheck.allowed) {
      res.status(402).json({
        code: 'QUOTA_EXCEEDED',
        error: `Monthly AI portfolio enhancement limit reached (${quotaCheck.limit} on ${quotaCheck.snapshot.plan.name}). Upgrade your plan for more credits.`,
        entitlements: quotaCheck.snapshot,
      });
      return;
    }

    try {
      const locale = clampString(req.body?.locale, 10) || user.locale;
      const suggestions = await generatePortfolioSuggestions(ai, { locale, facts });
      res.json({
        suggestions,
        entitlements: quotaCheck.snapshot,
      });
    } catch (err) {
      console.error('Portfolio AI enhancement error:', err);
      res.status(502).json({
        code: 'UPSTREAM_ERROR',
        error: 'Unable to generate portfolio suggestions right now. Please retry.',
        entitlements: quotaCheck.snapshot,
      });
    }
  });

  // ---------------------------------------------------------------------------
  // 8. Billing, Razorpay Checkout & Subscription Management Routes
  // ---------------------------------------------------------------------------
  app.get('/api/billing/overview', requireAuth, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const db = getDb();

    const orders = db
      .prepare(
        `SELECT po.id, po.provider, po.provider_order_id, po.amount_paise, po.currency, po.status, po.created_at, sp.name as plan_name, sp.code as plan_code
         FROM payment_orders po
         INNER JOIN subscription_plans sp ON sp.id = po.plan_id
         WHERE po.user_id = ?
         ORDER BY po.created_at DESC
         LIMIT 25`
      )
      .all(user.id);

    const transactions = db
      .prepare(
        `SELECT pt.id, pt.provider, pt.provider_payment_id, pt.signature_verified, pt.status, pt.amount_paise, pt.currency, pt.method, pt.created_at, sp.name as plan_name
         FROM payment_transactions pt
         INNER JOIN payment_orders po ON po.id = pt.order_id
         INNER JOIN subscription_plans sp ON sp.id = po.plan_id
         WHERE pt.user_id = ?
         ORDER BY pt.created_at DESC
         LIMIT 25`
      )
      .all(user.id);

    res.json({
      entitlements: reconcileAndGetUserEntitlements(user.id),
      plans: listAllPlans(false),
      orders,
      transactions,
      paymentConfigured: activePaymentProvider.isConfigured(),
      webhookConfigured: activePaymentProvider.isWebhookConfigured(),
    });
  });

  app.post(['/api/payments/orders', '/api/payments/create-order'], requireAuth, rateLimit(15, 60_000), async (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const planCode = clampString(req.body?.planCode, 40);
    const idempotencyKey = clampString(req.body?.idempotencyKey, 80) || `${user.uid}:${planCode}:${Math.floor(Date.now() / 15000)}`;
    const plan = getPlanByCodeOrId(planCode);

    if (!plan || !plan.isActive || plan.pricePaise <= 0) {
      res.status(400).json({ code: 'INVALID_PLAN', error: 'Selected paid subscription plan is unavailable.' });
      return;
    }

    const db = getDb();
    // Return existing pending order for duplicate click idempotency
    const existingOrder = db
      .prepare(`SELECT * FROM payment_orders WHERE idempotency_key = ? AND user_id = ?`)
      .get(idempotencyKey, user.id) as Record<string, unknown> | undefined;

    if (existingOrder && existingOrder.status === 'created' && existingOrder.provider_order_id) {
      res.json({
        orderId: Number(existingOrder.id),
        providerOrderId: String(existingOrder.provider_order_id),
        amountPaise: Number(existingOrder.amount_paise),
        grossAmountPaise: Number(existingOrder.gross_amount_paise),
        creditAmountPaise: Number(existingOrder.credit_amount_paise),
        currency: String(existingOrder.currency),
        publicKeyId: activePaymentProvider.getPublicKeyId(),
        planName: plan.name,
        user: { name: user.displayName, email: user.email },
      });
      return;
    }
    if (existingOrder) {
      res.status(409).json({ code: 'ORDER_ALREADY_PROCESSED', error: 'This checkout request was already processed. Start a new checkout.' });
      return;
    }

    const grossAmountPaise = plan.pricePaise;
    const creditAmountPaise = req.body?.applyCredits === false
      ? 0
      : calculateReferralDiscountPaise(grossAmountPaise, availableReferralCredit(db, user.id));
    const amountPaise = grossAmountPaise - creditAmountPaise;
    const nowIso = new Date().toISOString();
    if (amountPaise > 0 && !activePaymentProvider.isConfigured()) {
      res.status(503).json({
        code: 'PAYMENT_NOT_CONFIGURED',
        error: 'Razorpay credentials are not configured. Full-credit purchases remain available when credits cover the plan.',
      });
      return;
    }
    if (creditAmountPaise > 0) {
      const reserved = withTransaction((tx) => {
        if (creditAmountPaise > availableReferralCredit(tx, user.id)) return false;
        tx.prepare(
          `INSERT INTO referral_credit_reservations
           (user_id,idempotency_key,amount_paise,status,created_at,updated_at)
           VALUES (?, ?, ?, 'reserved', ?, ?)`
        ).run(user.id, idempotencyKey, creditAmountPaise, nowIso, nowIso);
        return true;
      });
      if (!reserved) {
        res.status(409).json({ code: 'CREDIT_BALANCE_CHANGED', error: 'Referral credit balance changed. Refresh billing and try again.' });
        return;
      }
    }

    if (amountPaise === 0) {
      try {
        const orderId = withTransaction((tx) => {
          const result = tx.prepare(
            `INSERT INTO payment_orders
             (user_id,plan_id,provider,provider_order_id,amount_paise,gross_amount_paise,credit_amount_paise,currency,status,idempotency_key,created_at,updated_at)
             VALUES (?, ?, 'referral_credit', NULL, 0, ?, ?, 'INR', 'paid', ?, ?, ?)`
          ).run(user.id, plan.id, grossAmountPaise, creditAmountPaise, idempotencyKey, nowIso, nowIso);
          const id = Number(result.lastInsertRowid);
          tx.prepare(
            `UPDATE referral_credit_reservations SET order_id=?,status='consumed',updated_at=? WHERE idempotency_key=? AND status='reserved'`
          ).run(id, nowIso, idempotencyKey);
          tx.prepare(
            `INSERT INTO referral_credit_ledger
             (user_id,order_id,entry_type,amount_delta_paise,idempotency_key,reason,created_at)
             VALUES (?,?,'spend',?,?, 'Premium purchase using referral credits',?)`
          ).run(user.id, id, -creditAmountPaise, `referral-spend:${id}`, nowIso);
          activateSubscriptionTx(tx, user.id, plan.id, plan.billingIntervalDays, id);
          return id;
        });
        awardPendingReferralCredits(user.id);
        res.json({
          orderId,
          creditOnly: true,
          amountPaise: 0,
          grossAmountPaise,
          creditAmountPaise,
          planName: plan.name,
          entitlements: reconcileAndGetUserEntitlements(user.id),
        });
      } catch (error) {
        console.error('Referral-credit subscription activation failed:', error);
        res.status(500).json({ code: 'CREDIT_PURCHASE_FAILED', error: 'Could not activate this Premium plan using referral credits.' });
      }
      return;
    }

    let orderPersisted = false;
    try {
      const receipt = `hh_${user.id}_${plan.code}_${Date.now()}`.slice(0, 40);
      const providerOrder = await activePaymentProvider.createOrder({
        amountPaise,
        currency: plan.currency,
        receipt,
        notes: {
          userId: String(user.id),
          userUid: user.uid,
          planCode: plan.code,
          creditAmountPaise: String(creditAmountPaise),
        },
      });
      if (providerOrder.amountPaise !== amountPaise) {
        throw new Error('Razorpay order amount did not match the requested checkout amount.');
      }

      const orderId = withTransaction((tx) => {
        const insertInfo = tx.prepare(
          `INSERT INTO payment_orders
           (user_id,plan_id,provider,provider_order_id,amount_paise,gross_amount_paise,credit_amount_paise,currency,status,idempotency_key,created_at,updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'created', ?, ?, ?)`
        ).run(
          user.id,
          plan.id,
          providerOrder.provider,
          providerOrder.providerOrderId,
          providerOrder.amountPaise,
          grossAmountPaise,
          creditAmountPaise,
          providerOrder.currency,
          idempotencyKey,
          nowIso,
          nowIso
        );
        const createdOrderId = Number(insertInfo.lastInsertRowid);
        if (creditAmountPaise > 0) {
          const linked = tx.prepare(
            `UPDATE referral_credit_reservations SET order_id=?,updated_at=? WHERE idempotency_key=? AND status='reserved'`
          ).run(createdOrderId, nowIso, idempotencyKey);
          if (!linked.changes) throw new Error('Referral credit reservation could not be linked to the payment order.');
        }
        return createdOrderId;
      });
      orderPersisted = true;

      writeAuditLog(user.email, `Created Razorpay order for ${plan.name}`, providerOrder.providerOrderId);

      res.json({
        orderId,
        providerOrderId: providerOrder.providerOrderId,
        amountPaise: providerOrder.amountPaise,
        grossAmountPaise,
        creditAmountPaise,
        currency: providerOrder.currency,
        publicKeyId: providerOrder.publicKeyId,
        planName: plan.name,
        user: { name: user.displayName, email: user.email },
      });
    } catch (err) {
      console.error('Order creation error:', err);
      if (!orderPersisted && creditAmountPaise > 0) {
        db.prepare(`UPDATE referral_credit_reservations SET status='released',updated_at=? WHERE idempotency_key=? AND status='reserved'`)
          .run(new Date().toISOString(), idempotencyKey);
      }
      res.status(502).json({
        code: 'PAYMENT_ORDER_FAILED',
        error: 'Could not initialize Razorpay checkout order. Verify test credentials in Secrets.',
      });
    }
  });

  app.post(['/api/payments/verify', '/api/payments/verify-payment'], requireAuth, rateLimit(20, 60_000), (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const razorpayOrderId = clampString(req.body?.razorpay_order_id, 120);
    const razorpayPaymentId = clampString(req.body?.razorpay_payment_id, 120);
    const razorpaySignature = clampString(req.body?.razorpay_signature, 256);

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Incomplete payment verification fields.' });
      return;
    }

    const verified = activePaymentProvider.verifyCheckoutSignature({
      orderId: razorpayOrderId,
      paymentId: razorpayPaymentId,
      signature: razorpaySignature,
    });

    if (!verified) {
      res.status(400).json({ code: 'INVALID_SIGNATURE', error: 'Payment signature verification failed.' });
      return;
    }

    try {
      const outcome = withTransaction((db) => {
        const orderRow = db
          .prepare(`SELECT * FROM payment_orders WHERE provider_order_id = ? AND user_id = ?`)
          .get(razorpayOrderId, user.id) as Record<string, unknown> | undefined;

        if (!orderRow) {
          return { notFound: true };
        }

        const nowIso = new Date().toISOString();
        const alreadyPaid = orderRow.status === 'paid';
        if (orderRow.status !== 'created' && orderRow.status !== 'failed' && orderRow.status !== 'paid') {
          return { notFound: false, alreadyProcessed: false, failed: true };
        }
        const plan = getPlanByCodeOrId(Number(orderRow.plan_id));

        if (!alreadyPaid) {
          db.prepare(`UPDATE payment_orders SET status = 'paid', updated_at = ? WHERE id = ?`).run(
            nowIso,
            Number(orderRow.id)
          );
          db.prepare(
            `INSERT INTO payment_transactions
              (order_id, user_id, provider, provider_payment_id, signature_verified, status, amount_paise, currency, method, metadata_json, created_at)
             VALUES (?, ?, 'razorpay', ?, 1, 'captured', ?, ?, 'checkout', ?, ?)
             ON CONFLICT(provider_payment_id) DO NOTHING`
          ).run(
            Number(orderRow.id),
            user.id,
            razorpayPaymentId,
            Number(orderRow.amount_paise),
            String(orderRow.currency || 'INR'),
            JSON.stringify({ source: 'checkout_verify' }),
            nowIso
          );
          const creditAmountPaise = Number(orderRow.credit_amount_paise || 0);
          if (creditAmountPaise > 0) {
            db.prepare(
              `UPDATE referral_credit_reservations SET status='consumed',updated_at=? WHERE order_id=? AND status='reserved'`
            ).run(nowIso, Number(orderRow.id));
            db.prepare(
              `INSERT OR IGNORE INTO referral_credit_ledger
               (user_id,order_id,entry_type,amount_delta_paise,idempotency_key,reason,created_at)
               VALUES (?,?,'spend',?,?, 'Premium purchase using referral credits',?)`
            ).run(user.id, Number(orderRow.id), -creditAmountPaise, `referral-spend:${orderRow.id}`, nowIso);
          }

          if (plan) {
            activateSubscriptionTx(db, user.id, plan.id, plan.billingIntervalDays, Number(orderRow.id));
          }
          writeAuditLog(user.email, `Verified Razorpay checkout for ${plan?.name || 'plan'}`, razorpayPaymentId);
        }

        return { notFound: false, alreadyProcessed: alreadyPaid, failed: false };
      });

      if (outcome.notFound) {
        res.status(404).json({ code: 'ORDER_NOT_FOUND', error: 'Matching payment order was not found for your account.' });
        return;
      }
      if (outcome.failed) {
        res.status(409).json({ code: 'ORDER_FAILED', error: 'This payment order failed. Start a new checkout.' });
        return;
      }
      if (!outcome.alreadyProcessed) awardPendingReferralCredits(user.id);

      res.json({
        verified: true,
        alreadyProcessed: outcome.alreadyProcessed,
        entitlements: reconcileAndGetUserEntitlements(user.id),
      });
    } catch (err) {
      console.error('Payment verification transaction error:', err);
      res.status(500).json({ code: 'VERIFICATION_ERROR', error: 'Could not finalize payment confirmation.' });
    }
  });

  app.post('/api/billing/cancel', requireAuth, (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const immediate = Boolean(req.body?.immediate);
    const db = getDb();
    const nowIso = new Date().toISOString();

    if (immediate) {
      db.prepare(
        `UPDATE user_subscriptions SET status = 'cancelled', cancelled_at = ?, expires_at = ?, updated_at = ?
         WHERE user_id = ? AND status = 'active'`
      ).run(nowIso, nowIso, nowIso, user.id);
      writeAuditLog(user.email, 'Cancelled paid subscription immediately', `user:${user.uid}`);
    } else {
      db.prepare(
        `UPDATE user_subscriptions SET status = 'cancelled', cancelled_at = ?, auto_renew = 0, updated_at = ?
         WHERE user_id = ? AND status = 'active'`
      ).run(nowIso, nowIso, user.id);
      writeAuditLog(user.email, 'Cancelled subscription auto-renewal (retaining validity until expiry)', `user:${user.uid}`);
    }

    res.json({ entitlements: reconcileAndGetUserEntitlements(user.id) });
  });

  // ---------------------------------------------------------------------------
  // 9. Admin RBAC Routes (Plan Config, Transactions, Webhooks, Moderation)
  // ---------------------------------------------------------------------------
  app.post('/api/admin/claim', requireAuth, rateLimit(10, 60_000), (req: AuthRequest, res: Response) => {
    const user = req.authUser!;
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    const result = claimOrVerifyAdminPasscode(user, passcode);
    if (!result.ok) {
      res.status(403).json({ code: 'ADMIN_CLAIM_DENIED', error: result.message });
      return;
    }
    res.json({ ok: true, message: result.message, user: getUserByUid(user.uid) });
  });

  app.get('/api/admin/referrals', requireAdmin, (_req: AuthRequest, res: Response) => {
    const rows = getDb().prepare(
      `SELECT a.id,a.status,a.reward_plan_code,a.reward_amount_paise,a.created_at,a.verified_at,a.rewarded_at,
         referrer.email AS referrer_email,referrer.display_name AS referrer_name,
         referred.email AS referred_email,referred.display_name AS referred_name,
         ra.reason AS reversal_reason,actor.email AS reversal_actor_email,ra.created_at AS reversed_at
       FROM referral_attributions a
       JOIN users referrer ON referrer.id=a.referrer_user_id
       JOIN users referred ON referred.id=a.referred_user_id
       LEFT JOIN referral_admin_audit ra ON ra.attribution_id=a.id AND ra.action='reverse_reward'
       LEFT JOIN users actor ON actor.id=ra.actor_user_id
       ORDER BY a.created_at DESC LIMIT 500`
    ).all();
    res.json({ referrals: rows });
  });

  app.post('/api/admin/referrals/:id/reverse', requireAdmin, (req: AuthRequest, res: Response) => {
    const attributionId = Number(req.params.id);
    const reason = clampString(req.body?.reason, 500);
    if (!Number.isInteger(attributionId) || attributionId <= 0 || reason.trim().length < 5) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'A valid referral ID and audit reason of at least five characters are required.' });
      return;
    }
    const now = new Date().toISOString();
    const outcome = withTransaction((db) => {
      const attribution = db.prepare(
        `SELECT referrer_user_id,reward_amount_paise FROM referral_attributions WHERE id=? AND status='rewarded'`
      ).get(attributionId) as { referrer_user_id: number; reward_amount_paise: number } | undefined;
      if (!attribution) return false;
      const updated = db.prepare(
        `UPDATE referral_attributions SET status='reversed' WHERE id=? AND status='rewarded'`
      ).run(attributionId);
      if (!updated.changes) return false;
      db.prepare(
        `INSERT INTO referral_credit_ledger
         (user_id,attribution_id,entry_type,amount_delta_paise,idempotency_key,actor_uid,reason,created_at)
         VALUES (?,?,'reversal',?,?,?,?,?)`
      ).run(
        attribution.referrer_user_id,
        attributionId,
        -Number(attribution.reward_amount_paise),
        `referral-reversal:${attributionId}`,
        req.authUser!.uid,
        reason,
        now
      );
      db.prepare(
        `INSERT INTO referral_admin_audit (actor_user_id,attribution_id,action,reason,created_at)
         VALUES (?,?,'reverse_reward',?,?)`
      ).run(req.authUser!.id, attributionId, reason, now);
      return true;
    });
    if (!outcome) {
      res.status(409).json({ code: 'NOT_REVERSIBLE', error: 'This referral reward is not currently reversible.' });
      return;
    }
    writeAuditLog(req.authUser!.email, 'Reversed referral reward', `referral:${attributionId}`);
    res.json({ ok: true });
  });

  app.get('/api/admin/overview', requireAdmin, (_req: AuthRequest, res: Response) => {
    const db = getDb();
    const plans = listAllPlans(true);
    const reports = db.prepare(`SELECT * FROM moderation_reports ORDER BY created_at DESC LIMIT 50`).all();
    const transactions = db
      .prepare(
        `SELECT pt.id, pt.provider_payment_id, pt.status, pt.amount_paise, pt.currency, pt.signature_verified, pt.created_at,
                u.email as user_email, sp.name as plan_name
         FROM payment_transactions pt
         INNER JOIN users u ON u.id = pt.user_id
         INNER JOIN payment_orders po ON po.id = pt.order_id
         INNER JOIN subscription_plans sp ON sp.id = po.plan_id
         ORDER BY pt.created_at DESC
         LIMIT 50`
      )
      .all();
    const webhookEvents = db
      .prepare(`SELECT id, provider, event_id, event_type, status, processed_at FROM payment_webhook_events ORDER BY id DESC LIMIT 40`)
      .all();
    const auditLogs = db.prepare(`SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 60`).all();

    const stats = db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM users) as totalUsers,
           (SELECT COUNT(*) FROM user_subscriptions WHERE status = 'active') as activePaidSubs,
           (SELECT COALESCE(SUM(amount_paise), 0) FROM payment_transactions WHERE status = 'captured') as totalCapturedPaise`
      )
      .get();

    res.json({ plans, reports, transactions, webhookEvents, auditLogs, stats });
  });

  app.put('/api/admin/plans/:id', requireAdmin, (req: AuthRequest, res: Response) => {
    const admin = req.authUser!;
    const planId = Number(req.params.id);
    if (!Number.isInteger(planId) || planId <= 0) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Invalid plan ID.' });
      return;
    }

    const existing = getPlanByCodeOrId(planId);
    if (!existing) {
      res.status(404).json({ code: 'NOT_FOUND', error: 'Plan not found.' });
      return;
    }

    const name = clampString(req.body?.name, 80) || existing.name;
    const tagline = clampString(req.body?.tagline, 160) || existing.tagline;
    const pricePaise = Math.max(0, Math.round(Number(req.body?.pricePaise ?? existing.pricePaise)));
    const billingIntervalDays = Math.max(0, Math.round(Number(req.body?.billingIntervalDays ?? existing.billingIntervalDays)));
    const isActive = req.body?.isActive === undefined ? existing.isActive : Boolean(req.body.isActive);
    const quotas = req.body?.quotas && typeof req.body.quotas === 'object' ? { ...existing.quotas, ...req.body.quotas } : existing.quotas;
    const features = Array.isArray(req.body?.features) ? req.body.features.map((f: unknown) => clampString(f, 160)).filter(Boolean) : existing.features;

    const db = getDb();
    db.prepare(
      `UPDATE subscription_plans
       SET name = ?, tagline = ?, price_paise = ?, billing_interval_days = ?, quotas_json = ?, features_json = ?, is_active = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      name,
      tagline,
      pricePaise,
      billingIntervalDays,
      JSON.stringify(quotas),
      JSON.stringify(features),
      isActive ? 1 : 0,
      new Date().toISOString(),
      planId
    );

    writeAuditLog(admin.email, `Updated plan ${existing.code} (₹${pricePaise / 100})`, `plan:${planId}`);
    res.json({ plan: getPlanByCodeOrId(planId) });
  });

  app.post('/api/admin/reports/:id/resolve', requireAdmin, (req: AuthRequest, res: Response) => {
    const admin = req.authUser!;
    const reportId = clampString(String(req.params.id || ''), 80);
    const db = getDb();
    db.prepare(`UPDATE moderation_reports SET status = 'resolved' WHERE id = ?`).run(reportId);
    writeAuditLog(admin.email, 'Resolved moderation report', reportId);
    res.json({ ok: true });
  });

  // Mount Phase 3 API Router
  app.use(createPhase3Router());

  // ---------------------------------------------------------------------------
  // 10. Vite Dev Middleware / Production Static Bundle
  // ---------------------------------------------------------------------------
  const distPath = path.resolve(__dirname, 'dist');
  let servedViaVite = false;
  if (process.env.NODE_ENV !== 'production') {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true, allowedHosts: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
      servedViaVite = true;
    } catch {
      // Fall back to dist/
    }
  }
  if (!servedViaVite && fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HireHive server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start HireHive server:', err);
  process.exit(1);
});
