# DATABASE_SCHEMA.md

**Engine:** Cloudflare D1 (SQLite) in the Worker deployment; local Express development uses `node:sqlite` (`DatabaseSync`, WAL mode, `PRAGMA foreign_keys = ON`).

## Core Identity & Progress Tables
- `users` (`id`, `uid` UNIQUE, `google_sub` UNIQUE, `email` UNIQUE, `email_verified_at`, `display_name`, `picture_url`, `role` IN `('student','employer','admin')`, `education`, `discipline`, `target_role_id`, `locale`, `consent_json`, `created_at`, `updated_at`)
- `student_auth` (`user_id` PK, `mobile_e164` UNIQUE, scrypt `password_hash`, timestamps)
- `student_registration_profiles` (`user_id` PK, `college_name`, `degree_course`, `department`, `current_year`, `graduation_year`, `city`)
- `password_reset_tokens` (`token_hash` PK, `user_id`, `expires_at`, `used_at`, `created_at`)
- `legacy_user_passwords` archives legacy password hashes when migration `0003` is applied; it does not participate in mobile login.
- `workspace_progress` (`user_id` PK, `last_roast_json`, `skill_gap_json`, `course_progress_json`, `saved_certs_json`, `updated_at`)
- `resumes` (`id`, `user_id`, `title`, `file_name`, `raw_text`, `extracted_skills_json`, `created_at`, `updated_at`)
- `resume_analyses` (`id`, `user_id`, `resume_id`, `role_id`, `role_title`, `total_score`, `criteria_json`, `matched_skills_json`, `missing_skills_json`, `top_fixes_json`, `analyzed_at`)
- `user_skills` (`id`, `user_id`, `skill_id`, `skill_name`, `status`, `self_assessed`, `proof_note`, `source`, `updated_at`, UNIQUE(`user_id`, `skill_id`))
- `job_gap_reports` (`id`, `user_id`, `role_id`, `readiness_percent`, `matched_count`, `total_count`, `missing_skills_json`, `created_at`)

## Learning, Interviews & Portfolios
- `courses_catalog`, `course_progress_records` (`UNIQUE(user_id, course_id)`)
- `certifications_catalog`, `saved_certifications_records` (`UNIQUE(user_id, cert_id)`)
- `interview_sessions` (`id`, `user_id`, `role_id`, `role_title`, `interview_type`, `difficulty`, `status`, `turns_json`, `feedback_json`, `overall_score`)
- `portfolios` (`id`, `user_id` UNIQUE, `slug` UNIQUE, `template`, `visibility` IN `('private','public')`, `data_json`, `published_at`, `updated_at`)

## Billing, Razorpay & Quotas
- `subscription_plans` (`id`, `code` UNIQUE, `name`, `price_paise`, `billing_interval_days`, `quotas_json`, `features_json`, `is_active`)
- `user_subscriptions` (`id`, `user_id`, `plan_id`, `source_order_id`, `status`, `starts_at`, `expires_at`, `cancelled_at`, `auto_renew`)
- `payment_orders` (`id`, `user_id`, `plan_id`, `provider_order_id` UNIQUE, `amount_paise`, `status`, `idempotency_key` UNIQUE)
- `payment_transactions` (`id`, `order_id`, `user_id`, `provider_payment_id` UNIQUE, `signature_verified`, `status`, `amount_paise`)
- `payment_webhook_events` (`id`, `provider`, `event_id` UNIQUE, `event_type`, `payload_hash`, `status`)
- `ai_usage_records` (`id`, `user_id`, `feature_type`, `period_key`, `usage_count`, UNIQUE(`user_id`, `feature_type`, `period_key`))
- `rate_limits` (`bucket` PK, `window_start`, `count`)

## Phase 3 Tables (Analytics, Recommendations, Jobs, Project Lab, Employer, Admin)
- `readiness_snapshots` (`id`, `user_id`, `overall_score`, `resume_score`, `skill_score`, `interview_score`, `portfolio_score`, `learning_score`, `project_score`, `recorded_at`)
- `career_recommendations` (`id`, `user_id`, `category`, `title`, `rationale`, `career_goal`, `next_step`, `priority_rank`, `action_route`, `status`, `source`)
- `jobs_catalog` (`id`, `role`, `company`, `family_id`, `location`, `work_mode`, `opportunity_type`, `skills_json`, `source_url`, `status`, `source_type`, `employer_id`, `approval_status`)
- `job_applications` (`id`, `user_id`, `job_id`, `status`, `notes`, `match_score`, `match_analysis_json`, `applied_at`, UNIQUE(`user_id`, `job_id`))
- `student_projects`, `project_milestones`, `project_updates`
- `employers` (`user_id` PK, `organization_name`, `official_website`, `business_email`, `verification_status`), `employer_saved_candidates`, `employer_access_logs`
- `notifications`, `announcements`, `moderation_reports`, `audit_logs`, `system_settings`
