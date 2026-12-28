ALTER TABLE users ADD COLUMN google_sub TEXT;
ALTER TABLE users ADD COLUMN picture_url TEXT NOT NULL DEFAULT '';
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub);
CREATE TABLE legacy_user_passwords (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  password_hash TEXT NOT NULL,
  archived_at TEXT NOT NULL
);
INSERT INTO legacy_user_passwords (user_id,password_hash,archived_at)
  SELECT id,password_hash,datetime('now') FROM users;
ALTER TABLE users DROP COLUMN password_hash;

ALTER TABLE user_subscriptions ADD COLUMN source_order_id INTEGER REFERENCES payment_orders(id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_subscriptions_source_order
  ON user_subscriptions(source_order_id)
  WHERE source_order_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
) WITHOUT ROWID;
