# HireHive AI Database Audit

## Engine
- SQLite via `node:sqlite` `DatabaseSync`
- WAL mode and foreign keys enabled
- Default path: `.data/hirehive.sqlite`
- Override: `SQLITE_DB_PATH`

## Catalog Integration
- Courses, certifications, and curated jobs are seeded once from static launch catalogs.
- Admin edits should use normalized catalog tables; existing static arrays remain as offline fallback.
- Public read APIs return database-backed catalog records:
  - `/api/catalog/courses`
  - `/api/catalog/certifications`
  - `/api/catalog/jobs`

## Existing Integration
- Progress JSON remains for backward compatibility and synchronized normalized tables.
- Resume analyses, skills, course progress, saved certifications, interviews, projects, applications, recommendations, and readiness snapshots use SQLite records.
- Payment orders, transactions, subscriptions, webhook events, audit logs, employers, and moderation records use SQLite records.
