export type SqlValue = string | number | null;

export interface Stmt {
  sql: string;
  params: SqlValue[];
}

export interface ActivationInput {
  orderId: number;
  userId: number;
  planId: number;
  intervalDays: number;
  paymentId: string | null;
  amountPaise: number;
  currency: string;
  method: string;
  source: string;
  nowIso: string;
}

function eligibleOrder(input: ActivationInput): string {
  return `EXISTS (
    SELECT 1 FROM payment_orders
    WHERE id = ? AND user_id = ? AND plan_id = ? AND amount_paise = ? AND currency = ?
      AND status IN ('created', 'failed')
      AND (? IS NULL OR NOT EXISTS (
        SELECT 1 FROM payment_transactions
        WHERE provider_payment_id = ? AND order_id != ?
      ))
  )`;
}

function eligibleParams(input: ActivationInput): SqlValue[] {
  return [
    input.orderId,
    input.userId,
    input.planId,
    input.amountPaise,
    input.currency,
    input.paymentId,
    input.paymentId,
    input.orderId,
  ];
}

export function activationBatch(input: ActivationInput): Stmt[] {
  const expiry = input.intervalDays > 0
    ? new Date(Date.parse(input.nowIso) + input.intervalDays * 86_400_000).toISOString()
    : null;
  const eligible = eligibleOrder(input);
  const eligibleValues = eligibleParams(input);
  const statements: Stmt[] = [];

  if (input.paymentId) {
    statements.push({
      sql: `INSERT INTO payment_transactions
              (order_id, user_id, provider, provider_payment_id, signature_verified, status, amount_paise, currency, method, metadata_json, created_at)
            SELECT ?, ?, 'razorpay', ?, 1, 'captured', ?, ?, ?, ?, ?
            WHERE ${eligible}
            ON CONFLICT(provider_payment_id) DO NOTHING`,
      params: [
        input.orderId,
        input.userId,
        input.paymentId,
        input.amountPaise,
        input.currency,
        input.method,
        JSON.stringify({ source: input.source }),
        input.nowIso,
        ...eligibleValues,
      ],
    });
  }

  statements.push({
    sql: `UPDATE user_subscriptions SET status = 'expired', updated_at = ?
          WHERE user_id = ? AND status IN ('active', 'cancelled') AND ${eligible}`,
    params: [input.nowIso, input.userId, ...eligibleValues],
  });
  statements.push({
    sql: `INSERT INTO user_subscriptions
            (user_id, plan_id, source_order_id, status, starts_at, expires_at, auto_renew, created_at, updated_at)
          SELECT ?, ?, ?, 'active', ?, ?, 0, ?, ? WHERE ${eligible}`,
    params: [
      input.userId,
      input.planId,
      input.orderId,
      input.nowIso,
      expiry,
      input.nowIso,
      input.nowIso,
      ...eligibleValues,
    ],
  });
  statements.push({
    sql: `UPDATE payment_orders SET status = 'paid', updated_at = ?
          WHERE id = ? AND ${eligible}`,
    params: [input.nowIso, input.orderId, ...eligibleValues],
  });
  return statements;
}

export function refundBatch(paymentId: string, userId: number, nowIso: string): Stmt[] {
  const matchingCapturedPayment = `EXISTS (
    SELECT 1 FROM payment_transactions
    WHERE provider_payment_id = ? AND user_id = ? AND status = 'captured'
  )`;
  const matchingPaymentParams: SqlValue[] = [paymentId, userId];

  return [
    {
      sql: `UPDATE user_subscriptions SET status = 'cancelled', cancelled_at = ?, expires_at = ?, updated_at = ?
            WHERE source_order_id = (
              SELECT order_id FROM payment_transactions
              WHERE provider_payment_id = ? AND user_id = ? AND status = 'captured'
            ) AND status = 'active'`,
      params: [nowIso, nowIso, nowIso, paymentId, userId],
    },
    {
      sql: `UPDATE payment_orders SET status = 'refunded', updated_at = ?
            WHERE status = 'paid' AND ${matchingCapturedPayment}
              AND id = (SELECT order_id FROM payment_transactions WHERE provider_payment_id = ? AND user_id = ? AND status = 'captured')`,
      params: [nowIso, ...matchingPaymentParams, paymentId, userId],
    },
    {
      sql: `UPDATE payment_transactions SET status = 'refunded'
            WHERE provider_payment_id = ? AND user_id = ? AND status = 'captured'`,
      params: matchingPaymentParams,
    },
  ];
}

export function insertWebhookEvent(eventId: string, type: string, hash: string, status: string, nowIso: string): Stmt {
  return {
    sql: `INSERT OR IGNORE INTO payment_webhook_events
            (provider, event_id, event_type, payload_hash, status, processed_at)
          VALUES ('razorpay', ?, ?, ?, ?, ?)`,
    params: [eventId, type, hash, status, nowIso],
  };
}

export function consumeQuotaStmt(
  userId: number,
  feature: string,
  period: string,
  limit: number,
  nowIso: string
): Stmt {
  return {
    sql: `INSERT INTO ai_usage_records (user_id, feature_type, period_key, usage_count, updated_at)
          VALUES (?, ?, ?, 1, ?)
          ON CONFLICT(user_id, feature_type, period_key)
          DO UPDATE SET usage_count = usage_count + 1, updated_at = excluded.updated_at
          WHERE usage_count < ?
          RETURNING usage_count`,
    params: [userId, feature, period, nowIso, limit],
  };
}

export function rateLimitStmt(bucket: string, windowMs: number, nowMs: number): Stmt {
  if (!Number.isSafeInteger(windowMs) || windowMs <= 0) throw new Error('Rate-limit window must be a positive integer.');
  if (!Number.isSafeInteger(nowMs) || nowMs < 0) throw new Error('Rate-limit timestamp must be a non-negative integer.');
  const start = nowMs - (nowMs % windowMs);
  return {
    sql: `INSERT INTO rate_limits (bucket, window_start, count) VALUES (?, ?, 1)
          ON CONFLICT(bucket) DO UPDATE SET
            count = CASE WHEN window_start < excluded.window_start THEN 1 ELSE count + 1 END,
            window_start = MAX(window_start, excluded.window_start)
          RETURNING count`,
    params: [bucket, start],
  };
}
