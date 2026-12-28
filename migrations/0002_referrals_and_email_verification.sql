ALTER TABLE users ADD COLUMN email_verified_at TEXT;
ALTER TABLE payment_orders ADD COLUMN gross_amount_paise INTEGER NOT NULL DEFAULT 0;
ALTER TABLE payment_orders ADD COLUMN credit_amount_paise INTEGER NOT NULL DEFAULT 0;

CREATE TABLE email_verification_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_email_verification_tokens_user ON email_verification_tokens(user_id, expires_at);

CREATE TABLE referral_codes (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE referral_attributions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  referral_code TEXT NOT NULL REFERENCES referral_codes(code),
  referrer_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  referred_user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('pending_verification', 'pending_plan', 'rewarded', 'reversed')),
  reward_plan_code TEXT,
  reward_amount_paise INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  verified_at TEXT,
  rewarded_at TEXT
);
CREATE INDEX idx_referral_attributions_referrer ON referral_attributions(referrer_user_id, created_at DESC);

CREATE TABLE referral_credit_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  attribution_id INTEGER REFERENCES referral_attributions(id),
  order_id INTEGER REFERENCES payment_orders(id),
  entry_type TEXT NOT NULL CHECK (entry_type IN ('award', 'reversal', 'spend')),
  amount_delta_paise INTEGER NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  actor_uid TEXT,
  reason TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_referral_credit_ledger_user ON referral_credit_ledger(user_id, created_at DESC);

CREATE TABLE referral_credit_reservations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  order_id INTEGER UNIQUE REFERENCES payment_orders(id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL UNIQUE,
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  status TEXT NOT NULL CHECK (status IN ('reserved', 'consumed', 'released')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_referral_reservations_user ON referral_credit_reservations(user_id, status);

CREATE TABLE referral_admin_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_user_id INTEGER NOT NULL REFERENCES users(id),
  attribution_id INTEGER NOT NULL REFERENCES referral_attributions(id),
  action TEXT NOT NULL CHECK (action IN ('reverse_reward')),
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_referral_admin_audit_time ON referral_admin_audit(created_at DESC);
