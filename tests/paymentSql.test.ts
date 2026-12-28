import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import {
  activationBatch,
  consumeQuotaStmt,
  insertWebhookEvent,
  rateLimitStmt,
  refundBatch,
  type Stmt,
} from '../src/server/payments/paymentSql.ts';

const MIGRATIONS = new URL('../migrations/', import.meta.url);

function fresh() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const file of [
    '0001_init.sql',
    '0002_referrals_and_email_verification.sql',
    '0003_google_auth_and_rate_limits.sql',
    '0004_seed_plans.sql',
    '0005_mobile_auth.sql',
  ]) {
    db.exec(fs.readFileSync(new URL(file, MIGRATIONS), 'utf8'));
  }
  db.exec(
    `INSERT INTO users (uid, google_sub, email, display_name, created_at, updated_at)
     VALUES ('hh_1','g1','a@b.com','A','t','t')`
  );
  db.exec(
    `INSERT INTO payment_orders
       (user_id, plan_id, provider_order_id, amount_paise, status, idempotency_key, created_at, updated_at)
     VALUES (1, 2, 'order_1', 5900, 'created', 'k1', 't', 't')`
  );
  return db;
}

function batch(db: DatabaseSync, statements: Stmt[]) {
  db.exec('BEGIN');
  try {
    const result = statements.map((statement) => db.prepare(statement.sql).all(...statement.params));
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

const activate = (overrides: Partial<Parameters<typeof activationBatch>[0]> = {}) =>
  activationBatch({
    orderId: 1,
    userId: 1,
    planId: 2,
    intervalDays: 30,
    paymentId: 'pay_1',
    amountPaise: 5900,
    currency: 'INR',
    method: 'upi',
    source: 'webhook',
    nowIso: '2026-12-15T00:00:00.000Z',
    ...overrides,
  });
const count = (db: DatabaseSync, sql: string) => (db.prepare(sql).get() as { count: number }).count;

test('activation first call creates the transaction, subscription, and paid order state', () => {
  const db = fresh();
  batch(db, activate());
  assert.equal(count(db, `SELECT COUNT(*) AS count FROM user_subscriptions WHERE status='active'`), 1);
  assert.equal(count(db, 'SELECT COUNT(*) AS count FROM payment_transactions'), 1);
  assert.equal((db.prepare('SELECT status FROM payment_orders').get() as { status: string }).status, 'paid');
  assert.equal(
    (db.prepare('SELECT expires_at FROM user_subscriptions').get() as { expires_at: string }).expires_at,
    '2027-01-14T00:00:00.000Z'
  );
});

test('activation is idempotent across webhook, verification, and retries', () => {
  const db = fresh();
  batch(db, activate({ source: 'checkout_verify' }));
  batch(db, activate());
  batch(db, activate());
  assert.equal(count(db, 'SELECT COUNT(*) AS count FROM user_subscriptions'), 1);
  assert.equal(count(db, 'SELECT COUNT(*) AS count FROM payment_transactions'), 1);
});

test('a failed order can be activated by a later captured payment', () => {
  const db = fresh();
  db.exec(`UPDATE payment_orders SET status='failed'`);
  batch(db, activate());
  assert.equal(count(db, `SELECT COUNT(*) AS count FROM user_subscriptions WHERE status='active'`), 1);
});

test('a refunded order cannot be reactivated', () => {
  const db = fresh();
  batch(db, activate());
  batch(db, refundBatch('pay_1', 1, '2026-12-16T00:00:00.000Z'));
  batch(db, activate());
  assert.equal(count(db, `SELECT COUNT(*) AS count FROM user_subscriptions WHERE status='active'`), 0);
  assert.equal((db.prepare('SELECT status FROM payment_orders').get() as { status: string }).status, 'refunded');
});

test('a new purchase expires the previous active subscription', () => {
  const db = fresh();
  batch(db, activate());
  db.exec(
    `INSERT INTO payment_orders
       (user_id, plan_id, provider_order_id, amount_paise, status, idempotency_key, created_at, updated_at)
     VALUES (1, 4, 'order_2', 19900, 'created', 'k2', 't', 't')`
  );
  batch( db, activate({ orderId: 2, planId: 4, paymentId: 'pay_2', amountPaise: 19900, intervalDays: 365 }));
  assert.equal(count(db, `SELECT COUNT(*) AS count FROM user_subscriptions WHERE status='active'`), 1);
  assert.equal(count(db, `SELECT COUNT(*) AS count FROM user_subscriptions WHERE status='expired'`), 1);
});

test('refunding an earlier order does not cancel the newer subscription', () => {
  const db = fresh();
  batch(db, activate());
  db.exec(
    `INSERT INTO payment_orders
       (user_id, plan_id, provider_order_id, amount_paise, status, idempotency_key, created_at, updated_at)
     VALUES (1, 4, 'order_2', 19900, 'created', 'k2', 't', 't')`
  );
  batch(db, activate({ orderId: 2, planId: 4, paymentId: 'pay_2', amountPaise: 19900, intervalDays: 365 }));
  batch(db, refundBatch('pay_1', 1, '2026-12-16T00:00:00.000Z'));
  assert.equal(count(db, `SELECT COUNT(*) AS count FROM user_subscriptions WHERE status='active'`), 1);
  assert.equal(
    (db.prepare(`SELECT source_order_id FROM user_subscriptions WHERE status='active'`).get() as { source_order_id: number }).source_order_id,
    2
  );
});

test('a payment ID already used by another order cannot activate an order', () => {
  const db = fresh();
  db.exec(
    `INSERT INTO payment_orders
       (user_id, plan_id, provider_order_id, amount_paise, status, idempotency_key, created_at, updated_at)
     VALUES (1, 4, 'order_2', 19900, 'created', 'k2', 't', 't')`
  );
  batch(db, activate());
  batch(db, activate({ orderId: 2, planId: 4, paymentId: 'pay_1', amountPaise: 19900, intervalDays: 365 }));
  assert.equal(count(db, 'SELECT COUNT(*) AS count FROM user_subscriptions'), 1);
  assert.equal((db.prepare('SELECT status FROM payment_orders WHERE id=2').get() as { status: string }).status, 'created');
});

test('webhook events deduplicate using INSERT OR IGNORE', () => {
  const db = fresh();
  const statement = insertWebhookEvent('evt_1', 'payment.captured', 'hash', 'processed', 't');
  assert.equal(db.prepare(statement.sql).run(...statement.params).changes, 1);
  assert.equal(db.prepare(statement.sql).run(...statement.params).changes, 0);
});

test('quota allows exactly the limit then blocks later uses', () => {
  const db = fresh();
  const results: number[] = [];
  for (let index = 0; index < 4; index++) {
    const statement = consumeQuotaStmt(1, 'interview_session', '2026-12', 2, 't');
    results.push(db.prepare(statement.sql).all(...statement.params).length);
  }
  assert.deepEqual(results, [1, 1, 0, 0]);
});

test('fixed-window rate limit blocks after max and resets at the next window', () => {
  const db = fresh();
  const hit = (now: number) => {
    const statement = rateLimitStmt('login:ip1', 60_000, now);
    return (db.prepare(statement.sql).get(...statement.params) as { count: number }).count;
  };
  assert.deepEqual([hit(1_000), hit(2_000), hit(3_000)], [1, 2, 3]);
  assert.equal(hit(61_000), 1);
});

test('Google auth schema enforces unique Google subjects', () => {
  const db = fresh();
  const columns = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  assert.equal(columns.some((column) => column.name === 'password_hash'), false);
  assert.throws(() => {
    db.exec(
      `INSERT INTO users (uid, google_sub, email, display_name, created_at, updated_at)
       VALUES ('hh_2','g1','c@d.com','B','t','t')`
    );
  });
});
