# DATA_MIGRATION_PLAN.md

## 1. Principles
- Zero silent deletion or overwriting of existing Phase 1 / Phase 2 user records.
- Idempotent migrations on startup (`CREATE TABLE IF NOT EXISTS`, `ON CONFLICT DO NOTHING`).
- Preserve stable `users.id` and `users.uid` foreign keys across all modules.

## 2. Schema & Data Migrations Implemented in `src/server/db.ts`
1. **Users Role Extension (`ensureUsersSupportsEmployerRole`):** Safely detects if the `users` table `CHECK` constraint lacks `'employer'` and migrates rows into `users_v2` inside a transaction (`PRAGMA foreign_keys = OFF` -> copy -> swap -> `PRAGMA foreign_keys = ON`).
2. **Normalized Progress Backfill (`backfillNormalizedProgress`):** Reads `workspace_progress` JSON columns and backfills `user_skills`, `course_progress_records`, `saved_certifications_records`, and `resume_analyses` using `ON CONFLICT DO NOTHING`.
3. **Dual-Write Sync (`/api/workspace/progress` & `/api/resumes/analyze`):** Continues updating `workspace_progress` for backward compatibility while keeping normalized tables synchronized.

## 3. Backup & Rollback Strategy
- **Backup:** Users can export their full workspace JSON anytime via `exportAllDataJson()` in Profile & Privacy. Operators should snapshot `./.data/hirehive.sqlite` (and `-wal`/`-shm`) before schema upgrades.
- **Rollback:** All schema migrations run in transactions; restoring the `.data/hirehive.sqlite` backup file reverts the database cleanly.
