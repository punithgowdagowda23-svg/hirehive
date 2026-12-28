CREATE TABLE student_auth (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  mobile_e164 TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_student_auth_mobile ON student_auth(mobile_e164);

CREATE TABLE student_registration_profiles (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  college_name TEXT NOT NULL,
  degree_course TEXT NOT NULL,
  department TEXT NOT NULL,
  current_year INTEGER NOT NULL,
  graduation_year INTEGER NOT NULL,
  city TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE password_reset_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_password_reset_tokens_user ON password_reset_tokens(user_id, expires_at);
