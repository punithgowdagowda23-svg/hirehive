import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { INITIAL_COURSES } from '../data/courses.ts';
import { INITIAL_CERTIFICATIONS } from '../data/certifications.ts';
import { INITIAL_JOBS } from '../data/jobs.ts';

const DEFAULT_DB_DIR = path.resolve(process.cwd(), '.data');
const DB_PATH = process.env.SQLITE_DB_PATH?.trim()
  ? path.resolve(process.env.SQLITE_DB_PATH.trim())
  : path.join(DEFAULT_DB_DIR, 'hirehive.sqlite');

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
  `);

  runMigrations(db);
  seedDefaultPlans(db);
  seedCatalogs(db);
  backfillNormalizedProgress(db);
  dbInstance = db;
  return db;
}

export function withTransaction<T>(fn: (db: DatabaseSync) => T): T {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn(db);
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback failure if already closed
    }
    throw err;
  }
}

function ensureColumn(db: DatabaseSync, table: string, column: string, definition: string): void {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!columns.some((entry) => entry.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function ensureUsersSupportsEmployerRole(db: DatabaseSync): void {
  const row = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'`)
    .get() as { sql?: string } | undefined;
  if (!row?.sql) return;
  const columns = db.prepare(`PRAGMA table_info(users)`).all() as Array<{ name: string; notnull: number }>;
  const googleSub = columns.find((column) => column.name === 'google_sub');
  if (row.sql.includes(`'employer'`) && !googleSub?.notnull) return;
  const hasPasswordHash = columns.some((column) => column.name === 'password_hash');

  db.exec(`PRAGMA foreign_keys = OFF;`);
  db.exec(`BEGIN IMMEDIATE;`);
  try {
    db.exec(`
      CREATE TABLE users_v2 (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uid TEXT NOT NULL UNIQUE,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT,
        google_sub TEXT UNIQUE,
        display_name TEXT NOT NULL,
        picture_url TEXT NOT NULL DEFAULT '',
        role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'employer', 'admin')),
        education TEXT NOT NULL DEFAULT '',
        discipline TEXT NOT NULL DEFAULT 'software-it',
        target_role_id TEXT NOT NULL DEFAULT 'frontend-dev',
        locale TEXT NOT NULL DEFAULT 'en' CHECK (locale IN ('en', 'kn', 'hi')),
        consent_json TEXT NOT NULL DEFAULT '{}',
        email_verified_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      INSERT INTO users_v2
        (id, uid, email, password_hash, google_sub, display_name, picture_url, role, education, discipline, target_role_id, locale, consent_json, email_verified_at, created_at, updated_at)
      SELECT id, uid, email, ${hasPasswordHash ? 'password_hash' : 'NULL'}, google_sub, display_name, picture_url, role, education, discipline, target_role_id, locale, consent_json, email_verified_at, created_at, updated_at FROM users;
      DROP TABLE users;
      ALTER TABLE users_v2 RENAME TO users;
    `);
    db.exec(`COMMIT;`);
  } catch (err) {
    db.exec(`ROLLBACK;`);
    throw err;
  } finally {
    db.exec(`PRAGMA foreign_keys = ON;`);
  }
}

function archiveLegacyPasswordHashes(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS legacy_user_passwords (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      password_hash TEXT NOT NULL,
      archived_at TEXT NOT NULL
    );
  `);
  const columns = db.prepare(`PRAGMA table_info(users)`).all() as Array<{ name: string }>;
  if (!columns.some((column) => column.name === 'password_hash')) return;
  db.prepare(
    `INSERT OR IGNORE INTO legacy_user_passwords (user_id,password_hash,archived_at)
     SELECT id,password_hash,? FROM users`
  ).run(new Date().toISOString());
  db.exec(`ALTER TABLE users DROP COLUMN password_hash`);
}

function runMigrations(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uid TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      google_sub TEXT UNIQUE,
      display_name TEXT NOT NULL,
      picture_url TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'employer', 'admin')),
      education TEXT NOT NULL DEFAULT '',
      discipline TEXT NOT NULL DEFAULT 'software-it',
      target_role_id TEXT NOT NULL DEFAULT 'frontend-dev',
      locale TEXT NOT NULL DEFAULT 'en' CHECK (locale IN ('en', 'kn', 'hi')),
      consent_json TEXT NOT NULL DEFAULT '{}',
      email_verified_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  ensureColumn(db, 'users', 'email_verified_at', 'TEXT');
  ensureColumn(db, 'users', 'google_sub', 'TEXT');
  ensureColumn(db, 'users', 'picture_url', "TEXT NOT NULL DEFAULT ''");
  ensureUsersSupportsEmployerRole(db);
  archiveLegacyPasswordHashes(db);
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub)`);

  db.exec(`
    CREATE TABLE IF NOT EXISTS student_auth (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      mobile_e164 TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_student_auth_mobile ON student_auth(mobile_e164);

    CREATE TABLE IF NOT EXISTS student_registration_profiles (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      college_name TEXT NOT NULL,
      degree_course TEXT NOT NULL,
      department TEXT NOT NULL,
      current_year INTEGER NOT NULL,
      graduation_year INTEGER NOT NULL,
      city TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user ON password_reset_tokens(user_id, expires_at);

    CREATE TABLE IF NOT EXISTS workspace_progress (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      last_roast_json TEXT,
      skill_gap_json TEXT NOT NULL DEFAULT '{}',
      course_progress_json TEXT NOT NULL DEFAULT '{}',
      saved_certs_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS resumes (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      file_name TEXT NOT NULL DEFAULT '',
      raw_text TEXT NOT NULL DEFAULT '',
      extracted_skills_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_resumes_user ON resumes(user_id, updated_at DESC);

    CREATE TABLE IF NOT EXISTS resume_analyses (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      resume_id TEXT REFERENCES resumes(id) ON DELETE SET NULL,
      role_id TEXT NOT NULL,
      role_title TEXT NOT NULL,
      total_score INTEGER NOT NULL DEFAULT 0,
      criteria_json TEXT NOT NULL DEFAULT '[]',
      matched_skills_json TEXT NOT NULL DEFAULT '[]',
      missing_skills_json TEXT NOT NULL DEFAULT '[]',
      top_fixes_json TEXT NOT NULL DEFAULT '[]',
      analyzed_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_resume_analyses_user ON resume_analyses(user_id, analyzed_at DESC);

    CREATE TABLE IF NOT EXISTS user_skills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      skill_id TEXT NOT NULL,
      skill_name TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'not-started' CHECK (status IN ('not-started', 'started', 'completed')),
      self_assessed INTEGER NOT NULL DEFAULT 0,
      proof_note TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'job-gap',
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, skill_id)
    );
    CREATE INDEX IF NOT EXISTS idx_user_skills_user ON user_skills(user_id);

    CREATE TABLE IF NOT EXISTS job_gap_reports (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role_id TEXT NOT NULL,
      readiness_percent INTEGER NOT NULL DEFAULT 0,
      matched_count INTEGER NOT NULL DEFAULT 0,
      total_count INTEGER NOT NULL DEFAULT 0,
      missing_skills_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_job_gap_user ON job_gap_reports(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS courses_catalog (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      track TEXT NOT NULL,
      level TEXT NOT NULL,
      duration_label TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'English',
      version TEXT NOT NULL DEFAULT '1.0',
      prerequisites TEXT NOT NULL DEFAULT 'None',
      description TEXT NOT NULL,
      is_free INTEGER NOT NULL DEFAULT 1,
      lessons_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'draft')),
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS course_progress_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      course_id TEXT NOT NULL,
      completed_lessons_json TEXT NOT NULL DEFAULT '[]',
      quiz_scores_json TEXT NOT NULL DEFAULT '{}',
      task_notes_json TEXT NOT NULL DEFAULT '{}',
      certificate_id TEXT,
      certificate_issued_at TEXT,
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, course_id)
    );
    CREATE INDEX IF NOT EXISTS idx_course_progress_user ON course_progress_records(user_id);

    CREATE TABLE IF NOT EXISTS certifications_catalog (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      title TEXT NOT NULL,
      discipline TEXT NOT NULL,
      categories_json TEXT NOT NULL DEFAULT '[]',
      skills_covered_json TEXT NOT NULL DEFAULT '[]',
      difficulty TEXT NOT NULL,
      estimated_duration TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'English',
      assessment_method TEXT NOT NULL DEFAULT '',
      official_url TEXT NOT NULL,
      free_registration INTEGER NOT NULL DEFAULT 1,
      free_learning INTEGER NOT NULL DEFAULT 1,
      free_credential INTEGER NOT NULL DEFAULT 0,
      free_badge_only INTEGER NOT NULL DEFAULT 0,
      paid_exam_or_certificate INTEGER NOT NULL DEFAULT 0,
      conditional_student_access INTEGER NOT NULL DEFAULT 0,
      cost_summary TEXT NOT NULL DEFAULT '',
      checked_on TEXT NOT NULL,
      next_review_due TEXT NOT NULL,
      verification_status TEXT NOT NULL DEFAULT 'Verified' CHECK (verification_status IN ('Verified', 'Needs Review', 'Expired')),
      admin_notes TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS saved_certifications_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      cert_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'in-progress', 'completed')),
      saved_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, cert_id)
    );

    CREATE TABLE IF NOT EXISTS interview_sessions (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role_id TEXT NOT NULL,
      role_title TEXT NOT NULL,
      role_family TEXT NOT NULL,
      industry TEXT NOT NULL DEFAULT 'General / Campus',
      experience_level TEXT NOT NULL DEFAULT 'Fresher (0 yrs)',
      interview_type TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL DEFAULT 20,
      total_questions INTEGER NOT NULL DEFAULT 5,
      locale TEXT NOT NULL DEFAULT 'en',
      mode TEXT NOT NULL DEFAULT 'live-ai',
      status TEXT NOT NULL DEFAULT 'in-progress' CHECK (status IN ('in-progress', 'completed', 'cancelled')),
      turns_json TEXT NOT NULL DEFAULT '[]',
      feedback_json TEXT,
      overall_score INTEGER,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_interview_user_created ON interview_sessions(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS portfolios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      slug TEXT NOT NULL UNIQUE,
      template TEXT NOT NULL DEFAULT 'minimal-professional',
      visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'public')),
      data_json TEXT NOT NULL,
      published_at TEXT,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_portfolios_visibility_slug ON portfolios(visibility, slug);

    CREATE TABLE IF NOT EXISTS subscription_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      tagline TEXT NOT NULL DEFAULT '',
      price_paise INTEGER NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'INR',
      billing_interval_days INTEGER NOT NULL DEFAULT 30,
      quotas_json TEXT NOT NULL,
      features_json TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      plan_id INTEGER NOT NULL REFERENCES subscription_plans(id),
      source_order_id INTEGER REFERENCES payment_orders(id),
      status TEXT NOT NULL CHECK (status IN ('active', 'cancelled', 'expired', 'pending')),
      starts_at TEXT NOT NULL,
      expires_at TEXT,
      cancelled_at TEXT,
      auto_renew INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_user_subs_active ON user_subscriptions(user_id, status, expires_at);

    CREATE TABLE IF NOT EXISTS payment_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      plan_id INTEGER NOT NULL REFERENCES subscription_plans(id),
      provider TEXT NOT NULL DEFAULT 'razorpay',
      provider_order_id TEXT UNIQUE,
      amount_paise INTEGER NOT NULL,
      gross_amount_paise INTEGER NOT NULL DEFAULT 0,
      credit_amount_paise INTEGER NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'INR',
      status TEXT NOT NULL CHECK (status IN ('created', 'paid', 'failed', 'refunded')),
      idempotency_key TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_payment_orders_user ON payment_orders(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS email_verification_tokens (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_user ON email_verification_tokens(user_id, expires_at);

    CREATE TABLE IF NOT EXISTS referral_codes (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      code TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS referral_attributions (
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
    CREATE INDEX IF NOT EXISTS idx_referral_attributions_referrer ON referral_attributions(referrer_user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS referral_credit_ledger (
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
    CREATE INDEX IF NOT EXISTS idx_referral_credit_ledger_user ON referral_credit_ledger(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS referral_credit_reservations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      order_id INTEGER UNIQUE REFERENCES payment_orders(id) ON DELETE CASCADE,
      idempotency_key TEXT NOT NULL UNIQUE,
      amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
      status TEXT NOT NULL CHECK (status IN ('reserved', 'consumed', 'released')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_referral_reservations_user ON referral_credit_reservations(user_id, status);

    CREATE TABLE IF NOT EXISTS referral_admin_audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_user_id INTEGER NOT NULL REFERENCES users(id),
      attribution_id INTEGER NOT NULL REFERENCES referral_attributions(id),
      action TEXT NOT NULL CHECK (action IN ('reverse_reward')),
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_referral_admin_audit_time ON referral_admin_audit(created_at DESC);

    CREATE TABLE IF NOT EXISTS payment_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES payment_orders(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      provider TEXT NOT NULL DEFAULT 'razorpay',
      provider_payment_id TEXT UNIQUE,
      signature_verified INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL CHECK (status IN ('captured', 'failed', 'refunded')),
      amount_paise INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'INR',
      method TEXT NOT NULL DEFAULT '',
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_payment_tx_user ON payment_transactions(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS payment_webhook_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      provider TEXT NOT NULL DEFAULT 'razorpay',
      event_id TEXT NOT NULL UNIQUE,
      event_type TEXT NOT NULL,
      payload_hash TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'processed',
      error_message TEXT,
      processed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_usage_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      feature_type TEXT NOT NULL,
      period_key TEXT NOT NULL,
      usage_count INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, feature_type, period_key)
    );

    CREATE TABLE IF NOT EXISTS readiness_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      overall_score INTEGER NOT NULL,
      resume_score INTEGER NOT NULL DEFAULT 0,
      skill_score INTEGER NOT NULL DEFAULT 0,
      interview_score INTEGER NOT NULL DEFAULT 0,
      portfolio_score INTEGER NOT NULL DEFAULT 0,
      learning_score INTEGER NOT NULL DEFAULT 0,
      project_score INTEGER NOT NULL DEFAULT 0,
      recorded_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_readiness_user_time ON readiness_snapshots(user_id, recorded_at DESC);

    CREATE TABLE IF NOT EXISTS career_recommendations (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      rationale TEXT NOT NULL,
      career_goal TEXT NOT NULL DEFAULT '',
      next_step TEXT NOT NULL DEFAULT '',
      priority_rank INTEGER NOT NULL DEFAULT 1,
      action_route TEXT NOT NULL DEFAULT 'dashboard',
      action_label TEXT NOT NULL DEFAULT 'Open',
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'saved', 'completed', 'irrelevant')),
      source TEXT NOT NULL DEFAULT 'deterministic' CHECK (source IN ('deterministic', 'ai')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_recommendations_user ON career_recommendations(user_id, priority_rank ASC);

    CREATE TABLE IF NOT EXISTS jobs_catalog (
      id TEXT PRIMARY KEY,
      role TEXT NOT NULL,
      company TEXT NOT NULL,
      family_id TEXT NOT NULL,
      industry TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL,
      work_mode TEXT NOT NULL,
      opportunity_type TEXT NOT NULL,
      experience_level TEXT NOT NULL DEFAULT 'Entry-level',
      compensation TEXT NOT NULL DEFAULT '',
      eligibility TEXT NOT NULL DEFAULT '',
      skills_json TEXT NOT NULL DEFAULT '[]',
      source_url TEXT NOT NULL,
      source_name TEXT NOT NULL,
      checked_on TEXT NOT NULL,
      review_due TEXT NOT NULL,
      deadline TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Verified' CHECK (status IN ('Verified', 'Expired', 'Unverified')),
      source_type TEXT NOT NULL DEFAULT 'curated' CHECK (source_type IN ('curated', 'employer')),
      employer_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      approval_status TEXT NOT NULL DEFAULT 'approved' CHECK (approval_status IN ('approved', 'pending', 'rejected')),
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_jobs_status_family ON jobs_catalog(status, approval_status, family_id);

    CREATE TABLE IF NOT EXISTS job_applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      job_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'saved' CHECK (status IN ('saved', 'planning', 'applied', 'interview', 'assessment', 'offer', 'rejected', 'withdrawn')),
      notes TEXT NOT NULL DEFAULT '',
      match_score INTEGER,
      match_analysis_json TEXT,
      applied_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, job_id)
    );
    CREATE INDEX IF NOT EXISTS idx_job_apps_user ON job_applications(user_id, updated_at DESC);

    CREATE TABLE IF NOT EXISTS student_projects (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      template_id TEXT,
      track TEXT NOT NULL,
      title TEXT NOT NULL,
      difficulty TEXT NOT NULL DEFAULT 'Beginner',
      problem_statement TEXT NOT NULL DEFAULT '',
      objective TEXT NOT NULL DEFAULT '',
      required_skills_json TEXT NOT NULL DEFAULT '[]',
      recommended_stack_json TEXT NOT NULL DEFAULT '[]',
      expected_output TEXT NOT NULL DEFAULT '',
      estimated_hours INTEGER NOT NULL DEFAULT 12,
      testing_requirements_json TEXT NOT NULL DEFAULT '[]',
      portfolio_guidance TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'paused')),
      progress_percent INTEGER NOT NULL DEFAULT 0,
      github_or_evidence_url TEXT NOT NULL DEFAULT '',
      demo_url TEXT NOT NULL DEFAULT '',
      evidence_notes TEXT NOT NULL DEFAULT '',
      generated_docs TEXT NOT NULL DEFAULT '',
      portfolio_description TEXT NOT NULL DEFAULT '',
      exported_to_portfolio INTEGER NOT NULL DEFAULT 0,
      showcase_publicly INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_projects_user ON student_projects(user_id, updated_at DESC);

    CREATE TABLE IF NOT EXISTS project_milestones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id TEXT NOT NULL REFERENCES student_projects(id) ON DELETE CASCADE,
      sort_order INTEGER NOT NULL DEFAULT 1,
      title TEXT NOT NULL,
      deliverable TEXT NOT NULL DEFAULT '',
      completed INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_project_milestones_proj ON project_milestones(project_id, sort_order ASC);

    CREATE TABLE IF NOT EXISTS project_updates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id TEXT NOT NULL REFERENCES student_projects(id) ON DELETE CASCADE,
      kind TEXT NOT NULL DEFAULT 'progress' CHECK (kind IN ('progress', 'ai-assistant')),
      prompt_text TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_project_updates_proj ON project_updates(project_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS employers (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      organization_name TEXT NOT NULL,
      official_website TEXT NOT NULL DEFAULT '',
      business_email TEXT NOT NULL,
      industry TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      contact_info TEXT NOT NULL DEFAULT '',
      verification_notes TEXT NOT NULL DEFAULT '',
      verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected', 'suspended')),
      reviewed_at TEXT,
      review_reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS employer_saved_candidates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employer_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      candidate_slug TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      UNIQUE(employer_user_id, candidate_slug)
    );

    CREATE TABLE IF NOT EXISTS employer_access_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employer_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      action TEXT NOT NULL,
      target_slug TEXT NOT NULL DEFAULT '',
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_employer_access_time ON employer_access_logs(created_at DESC);

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'system',
      action_route TEXT NOT NULL DEFAULT 'dashboard',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS announcements (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      audience TEXT NOT NULL DEFAULT 'all' CHECK (audience IN ('all', 'students', 'employers')),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS moderation_reports (
      id TEXT PRIMARY KEY,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      target_title TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      target TEXT NOT NULL,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      timestamp TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_audit_logs_time ON audit_logs(timestamp DESC);

    CREATE TABLE IF NOT EXISTS rate_limits (
      bucket TEXT PRIMARY KEY,
      window_start INTEGER NOT NULL,
      count INTEGER NOT NULL
    ) WITHOUT ROWID;
  `);
  ensureColumn(db, 'user_subscriptions', 'source_order_id', 'INTEGER REFERENCES payment_orders(id)');
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_user_subscriptions_source_order
    ON user_subscriptions(source_order_id) WHERE source_order_id IS NOT NULL`);
  ensureColumn(db, 'payment_orders', 'gross_amount_paise', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'payment_orders', 'credit_amount_paise', 'INTEGER NOT NULL DEFAULT 0');
}

function seedCatalogs(db: DatabaseSync): void {
  const nowIso = new Date().toISOString();

  const courseCount = db.prepare(`SELECT COUNT(*) AS cnt FROM courses_catalog`).get() as { cnt: number };
  if (courseCount.cnt === 0) {
    const stmt = db.prepare(`
      INSERT INTO courses_catalog
        (id, title, track, level, duration_label, language, version, prerequisites, description, is_free, lessons_json, status, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO NOTHING
    `);
    for (const course of INITIAL_COURSES) {
      stmt.run(
        course.id,
        course.title,
        course.track,
        course.level,
        course.durationLabel,
        course.language,
        course.version,
        course.prerequisites,
        course.description,
        course.isFree ? 1 : 0,
        JSON.stringify(course.lessons),
        course.status,
        nowIso
      );
    }
  }

  const certificationCount = db
    .prepare(`SELECT COUNT(*) AS cnt FROM certifications_catalog`)
    .get() as { cnt: number };
  if (certificationCount.cnt === 0) {
    const stmt = db.prepare(`
      INSERT INTO certifications_catalog
        (id, provider, title, discipline, categories_json, skills_covered_json, difficulty, estimated_duration, language,
         assessment_method, official_url, free_registration, free_learning, free_credential, free_badge_only,
         paid_exam_or_certificate, conditional_student_access, cost_summary, checked_on, next_review_due,
         verification_status, admin_notes, is_active, updated_at)
      VALUES (?, ?, ?, ?, '[]', '[]', ?, ?, ?, ?, ?, 1, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      ON CONFLICT(id) DO NOTHING
    `);
    for (const cert of INITIAL_CERTIFICATIONS) {
      stmt.run(
        cert.id,
        cert.provider,
        cert.title,
        cert.discipline,
        cert.difficulty,
        cert.estimatedDuration,
        cert.language,
        cert.assessmentMethod,
        cert.officialUrl,
        cert.freeCredential ? 1 : 0,
        cert.freeBadgeOnly ? 1 : 0,
        cert.paidExamOrCertificate ? 1 : 0,
        cert.conditionalStudentAccess ? 1 : 0,
        cert.costSummary,
        cert.checkedOn,
        cert.nextReviewDue,
        cert.verificationStatus,
        cert.adminNotes || '',
        nowIso
      );
    }
  }

  const jobCount = db.prepare(`SELECT COUNT(*) AS cnt FROM jobs_catalog`).get() as { cnt: number };
  if (jobCount.cnt === 0) {
    const stmt = db.prepare(`
      INSERT INTO jobs_catalog
        (id, role, company, family_id, industry, location, work_mode, opportunity_type, experience_level,
         compensation, eligibility, skills_json, source_url, source_name, checked_on, review_due, deadline,
         status, source_type, employer_id, approval_status, description, created_at, updated_at)
      VALUES (?, ?, ?, ?, '', ?, ?, ?, 'Entry-level', '', ?, ?, ?, ?, ?, ?, ?, ?, 'curated', NULL, 'approved', '', ?, ?)
      ON CONFLICT(id) DO NOTHING
    `);
    for (const job of INITIAL_JOBS) {
      stmt.run(
        job.id,
        job.role,
        job.company,
        job.familyId,
        job.location,
        job.workMode,
        job.opportunityType,
        job.eligibility,
        JSON.stringify(job.skills),
        job.sourceUrl,
        job.sourceName,
        job.checkedOn,
        job.reviewDue,
        job.deadline || '',
        job.status,
        nowIso,
        nowIso
      );
    }
  }
}

function backfillNormalizedProgress(db: DatabaseSync): void {
  const rows = db
    .prepare(`SELECT user_id, last_roast_json, skill_gap_json, course_progress_json, saved_certs_json, updated_at FROM workspace_progress`)
    .all() as Record<string, unknown>[];

  for (const row of rows) {
    const userId = Number(row.user_id);
    const updatedAt = String(row.updated_at || new Date().toISOString());

    // Backfill user_skills
    try {
      const skillGap = JSON.parse(String(row.skill_gap_json || '{}')) as Record<
        string,
        { status?: string; selfAssessed?: boolean; proofNote?: string; updatedAt?: string }
      >;
      const stmt = db.prepare(`
        INSERT INTO user_skills (user_id, skill_id, skill_name, status, self_assessed, proof_note, source, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 'job-gap', ?)
        ON CONFLICT(user_id, skill_id) DO NOTHING
      `);
      for (const [skillId, val] of Object.entries(skillGap)) {
        const status = val?.status === 'completed' || val?.status === 'started' ? val.status : 'not-started';
        stmt.run(
          userId,
          skillId,
          skillId,
          status,
          val?.selfAssessed ? 1 : 0,
          String(val?.proofNote || ''),
          String(val?.updatedAt || updatedAt)
        );
      }
    } catch {
      // ignore malformed legacy json
    }

    // Backfill course_progress_records
    try {
      const courseProg = JSON.parse(String(row.course_progress_json || '{}')) as Record<
        string,
        {
          completedLessonIds?: string[];
          quizScores?: Record<string, boolean>;
          taskNotes?: Record<string, string>;
          certificateId?: string;
          certificateIssuedAt?: string;
        }
      >;
      const stmt = db.prepare(`
        INSERT INTO course_progress_records (user_id, course_id, completed_lessons_json, quiz_scores_json, task_notes_json, certificate_id, certificate_issued_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, course_id) DO NOTHING
      `);
      for (const [courseId, val] of Object.entries(courseProg)) {
        stmt.run(
          userId,
          courseId,
          JSON.stringify(Array.isArray(val?.completedLessonIds) ? val.completedLessonIds : []),
          JSON.stringify(val?.quizScores || {}),
          JSON.stringify(val?.taskNotes || {}),
          val?.certificateId || null,
          val?.certificateIssuedAt || null,
          updatedAt
        );
      }
    } catch {
      // ignore malformed legacy json
    }

    // Backfill saved_certifications_records
    try {
      const savedCerts = JSON.parse(String(row.saved_certs_json || '{}')) as Record<
        string,
        { certId?: string; status?: string; savedAt?: string }
      >;
      const stmt = db.prepare(`
        INSERT INTO saved_certifications_records (user_id, cert_id, status, saved_at, updated_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(user_id, cert_id) DO NOTHING
      `);
      for (const [certId, val] of Object.entries(savedCerts)) {
        const status = val?.status === 'completed' || val?.status === 'in-progress' ? val.status : 'planned';
        stmt.run(userId, certId, status, String(val?.savedAt || updatedAt), updatedAt);
      }
    } catch {
      // ignore malformed legacy json
    }

    // Backfill latest resume analysis
    if (row.last_roast_json) {
      try {
        const existingAnalysis = db
          .prepare(`SELECT COUNT(*) as cnt FROM resume_analyses WHERE user_id = ?`)
          .get(userId) as { cnt: number };
        if (existingAnalysis.cnt === 0) {
          const roast = JSON.parse(String(row.last_roast_json));
          db.prepare(`
            INSERT INTO resume_analyses (id, user_id, resume_id, role_id, role_title, total_score, criteria_json, matched_skills_json, missing_skills_json, top_fixes_json, analyzed_at)
            VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            `roast-migrated-${userId}`,
            userId,
            String(roast.roleId || 'frontend-dev'),
            String(roast.roleTitle || 'Target Role'),
            Math.min(100, Math.max(0, Number(roast.totalScore) || 0)),
            JSON.stringify(roast.criteria || []),
            JSON.stringify(roast.matchedSkills || []),
            JSON.stringify(roast.missingMustHaves || []),
            JSON.stringify(roast.topFixes || []),
            String(roast.analyzedAt || updatedAt)
          );
        }
      } catch {
        // ignore malformed legacy json
      }
    }
  }
}

function seedDefaultPlans(db: DatabaseSync): void {
  const existing = db.prepare('SELECT COUNT(*) as cnt FROM subscription_plans').get() as { cnt: number };
  if (existing.cnt > 0) return;

  const now = new Date().toISOString();
  const plans = [
    {
      code: 'free',
      name: 'Free Explorer',
      tagline: 'Core career readiness checks free forever',
      pricePaise: 0,
      billingIntervalDays: 0,
      sortOrder: 1,
      quotas: {
        interviewSessionsPerMonth: 2,
        aiHintsPerMonth: 6,
        portfolioAiEnhancementsPerMonth: 2,
        projectAiPerMonth: 5,
        careerRecommendationsPerMonth: 4,
        allowedTemplates: ['minimal-professional', 'creative-portfolio'],
        canExportPdf: true,
        canPublishPortfolio: true,
      },
      features: [
        'Unlimited local browser Resume Roast scans',
        'Full Job Gap Meter, Learning Hub & verified Free Certs directory',
        '2 AI Interview Studio sessions / month (+ unlimited Offline Demo)',
        '2 AI Portfolio enhancements / month with 2 starter templates',
        '5 AI Project Lab assists & 4 AI Career Recommendation refreshes / month',
      ],
    },
    {
      code: 'monthly',
      name: 'Starter Monthly',
      tagline: 'Focused monthly interview & portfolio prep',
      pricePaise: 5900,
      billingIntervalDays: 30,
      sortOrder: 2,
      quotas: {
        interviewSessionsPerMonth: 12,
        aiHintsPerMonth: 40,
        portfolioAiEnhancementsPerMonth: 15,
        projectAiPerMonth: 30,
        careerRecommendationsPerMonth: 20,
        allowedTemplates: [
          'minimal-professional',
          'creative-portfolio',
          'technical-developer',
          'data-ai',
          'business-management',
        ],
        canExportPdf: true,
        canPublishPortfolio: true,
      },
      features: [
        'Everything in Free forever',
        '12 adaptive AI Interview Studio sessions / month',
        '15 AI Portfolio rewrites & skill categorization credits / month',
        '30 AI Project Lab assists & 20 Career Recommendation refreshes / month',
        'All 5 industry portfolio templates & PDF export',
      ],
    },
    {
      code: 'half_yearly',
      name: 'Growth Semester',
      tagline: 'Best for semester placement preparation',
      pricePaise: 12900,
      billingIntervalDays: 180,
      sortOrder: 3,
      quotas: {
        interviewSessionsPerMonth: 25,
        aiHintsPerMonth: 80,
        portfolioAiEnhancementsPerMonth: 35,
        projectAiPerMonth: 60,
        careerRecommendationsPerMonth: 40,
        allowedTemplates: [
          'minimal-professional',
          'creative-portfolio',
          'technical-developer',
          'data-ai',
          'business-management',
        ],
        canExportPdf: true,
        canPublishPortfolio: true,
      },
      features: [
        '25 adaptive AI Interview Studio sessions / month for 6 months',
        '35 AI Portfolio enhancement credits / month',
        '60 AI Project Lab assists & 40 Career Recommendation refreshes / month',
        'All 5 industry templates + custom section ordering',
        'Full saved interview scorecards & 7-day study plans',
      ],
    },
    {
      code: 'yearly',
      name: 'Career Annual',
      tagline: 'Year-round placement & internship coaching',
      pricePaise: 19900,
      billingIntervalDays: 365,
      sortOrder: 4,
      quotas: {
        interviewSessionsPerMonth: 50,
        aiHintsPerMonth: 160,
        portfolioAiEnhancementsPerMonth: 75,
        projectAiPerMonth: 120,
        careerRecommendationsPerMonth: 80,
        allowedTemplates: [
          'minimal-professional',
          'creative-portfolio',
          'technical-developer',
          'data-ai',
          'business-management',
        ],
        canExportPdf: true,
        canPublishPortfolio: true,
      },
      features: [
        '50 adaptive AI Interview Studio sessions / month for 12 months',
        '75 AI Portfolio enhancement credits / month',
        '120 AI Project Lab assists & 80 Career Recommendation refreshes / month',
        'All 5 templates + public share link & PDF export',
        'Cross-device workspace history across all 12+ role tracks',
      ],
    },
  ];

  const stmt = db.prepare(`
    INSERT INTO subscription_plans
      (code, name, tagline, price_paise, currency, billing_interval_days, quotas_json, features_json, is_active, sort_order, updated_at)
    VALUES (?, ?, ?, ?, 'INR', ?, ?, ?, 1, ?, ?)
  `);

  for (const p of plans) {
    stmt.run(
      p.code,
      p.name,
      p.tagline,
      p.pricePaise,
      p.billingIntervalDays,
      JSON.stringify(p.quotas),
      JSON.stringify(p.features),
      p.sortOrder,
      now
    );
  }
}

export function writeAuditLog(actor: string, action: string, target: string, metadata: Record<string, unknown> = {}): void {
  const db = getDb();
  const id = `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  db.prepare(
    `INSERT INTO audit_logs (id, actor, action, target, metadata_json, timestamp) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, actor.slice(0, 120), action.slice(0, 240), target.slice(0, 160), JSON.stringify(metadata), new Date().toISOString());
}
