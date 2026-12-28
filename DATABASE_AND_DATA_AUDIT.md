# DATABASE_AND_DATA_AUDIT.md

- **Project:** HireHive AI
- **Database Engine:** Embedded SQLite (`node:sqlite` `DatabaseSync`, WAL mode, `foreign_keys = ON`)
- **Database Path:** `./.data/hirehive.sqlite` (configurable via `SQLITE_DB_PATH`)

---

## 1. Existing Data Storage Locations
| Domain | Current Server Storage (SQLite) | Current Client Storage (`localStorage` / Static) |
| :--- | :--- | :--- |
| **User Identity & Auth** | `users` table (`id`, `uid`, `google_sub`, `email`, `email_verified_at`, `role`, `discipline`, `target_role_id`, `locale`, `consent_json`) | `hirehive_workspace_v2.profile` (guest fallback) |
| **Resume Roast** | `workspace_progress.last_roast_json` (single latest JSON blob) | `hirehive_workspace_v2.lastRoastSummary` |
| **Job Gap Progress** | `workspace_progress.skill_gap_json` (JSON map by `skillId`) | `hirehive_workspace_v2.skillGapProgress` |
| **Course Progress** | `workspace_progress.course_progress_json` (JSON map by `courseId`) | `hirehive_workspace_v2.courseProgress` |
| **Saved Certifications** | `workspace_progress.saved_certs_json` (JSON map by `certId`) | `hirehive_workspace_v2.savedCerts` |
| **Interview Sessions** | `interview_sessions` table (1 row per session, `turns_json`, `feedback_json`) | `hirehive_workspace_v2.savedInterviews` |
| **Portfolios** | `portfolios` table (`user_id` UNIQUE, `slug` UNIQUE, `visibility`, `data_json`) | `hirehive_workspace_v2.portfolio` |
| **Plans & Subscriptions** | `subscription_plans`, `user_subscriptions` | Fetched from `/api/plans` & `/api/health` |
| **Payments & Webhooks** | `payment_orders`, `payment_transactions`, `payment_webhook_events` | Fetched from `/api/billing/overview` |
| **AI Quotas** | `ai_usage_records` (`user_id`, `feature_type`, `period_key`, `usage_count`) | Reflected in `entitlements` |
| **Moderation & Audit** | `moderation_reports`, `audit_logs` | Fallback seed logs in `AppStateContext` |
| **Catalogs (Courses, Certs, Jobs, Project Templates)** | **Not in SQLite yet** | Static TypeScript arrays in `src/data/*.ts` |

## 2. Data Mapping & Normalization Plan
To satisfy **Part 3 (Shared Data Architecture)** without breaking existing Phase 1 & Phase 2 data:
1. **Preserve Existing Tables:** Keep `users`, `workspace_progress`, `interview_sessions`, `portfolios`, `subscription_plans`, `user_subscriptions`, `payment_orders`, `payment_transactions`, `payment_webhook_events`, `ai_usage_records`, `moderation_reports`, and `audit_logs` intact.
2. **Add Normalized Relational Tables:**
   - `resumes` & `resume_analyses` (historical resume roast records + extracted skills).
   - `user_skills` (normalized skill status, proficiency, evidence notes, synced with `workspace_progress.skill_gap_json`).
   - `courses` & `course_progress` (DB-backed catalog seeded from `INITIAL_COURSES` + relational progress rows).
   - `certifications` & `saved_certifications` (DB-backed catalog seeded from `INITIAL_CERTIFICATIONS` + relational saved rows).
   - `jobs` & `job_applications` (DB-backed catalog seeded from `INITIAL_JOBS` + employer job posts + student application tracker).
   - `readiness_snapshots` (timestamped historical analytics snapshots from real DB records).
   - `career_recommendations` (persisted AI & deterministic recommendations with status `active | saved | completed | irrelevant`).
   - `student_projects`, `project_milestones`, `project_updates` (AI Project Lab workspace + portfolio export link).
   - `employers`, `employer_verifications`, `employer_saved_candidates`, `employer_access_logs` (Employer portal + consent/privacy audit trail).
   - `notifications` & `announcements` (in-app notifications & admin announcements).
3. **Safe Migration Strategy:**
   - On server startup (`runMigrations`), execute idempotent `CREATE TABLE IF NOT EXISTS` and `ALTER TABLE` (guarded by `PRAGMA table_info`) statements.
   - Seed `courses`, `certifications`, `jobs`, and `project_templates` only when empty (`COUNT(*) = 0`).
   - Backfill normalized tables (`user_skills`, `resume_analyses`, `course_progress`, `saved_certifications`) from existing `workspace_progress` JSON blobs idempotently (`ON CONFLICT DO NOTHING`) so zero existing user records are lost or overwritten.
   - Provide a JSON backup export (`exportAllDataJson`) and SQLite WAL checkpoint/backup before destructive operations.
