# API_DOCUMENTATION.md

All mutating `/api/*` endpoints (except Razorpay webhooks) require CSRF verification (`X-Requested-With: HireHive`, Bearer token, or matching `Origin`).

## Authentication & Workspace
- `GET /api/health` — Server, AI, and payment config status + current entitlements.
- `POST /api/auth/register` — Create a student account with mobile number, password, and student details; email is optional. Sets the `hh_session` cookie.
- `POST /api/auth/login` — Authenticate with mobile number and password.
- `POST /api/auth/mobile/link` — Add mobile login to a signed-in legacy student account.
- `POST /api/auth/email/link` — Add an email to a signed-in mobile account and send a verification link when Resend is configured.
- `POST /api/auth/forgot-password` — Request a reset link for an account with a verified email.
- `POST /api/auth/reset-password` — Consume a one-time email reset token and change the password.
- `POST /api/auth/verification/resend` — Resend verification for a real email address.
- `GET /api/auth/config` and `POST /api/auth/google` — Optional Google sign-in for existing accounts; sign in and add mobile login to retain the same workspace and subscription.
- `POST /api/auth/logout` — Clear session cookie.
- `GET /api/auth/me` — Current user & entitlements.
- `GET /api/workspace` — Hydrate full user workspace.
- `PUT /api/workspace/profile` — Update profile, role, locale, and consent settings.
- `PUT /api/workspace/progress` — Save Phase 1 progress and sync normalized tables.
- `DELETE /api/workspace/account` — Self-service account & data deletion.
- `POST /api/resumes/analyze` — Persist Resume Roast analysis and record readiness snapshot.

## AI Interview Studio & Portfolio Builder
- `POST /api/ai/interview/start` | `hint` | `answer` | `feedback` — Quota-enforced Gemini interview engine.
- `POST /api/interviews` / `DELETE /api/interviews/:id` — Save/delete interview sessions.
- `PUT /api/portfolios/me` — Save/publish portfolio with backend template & slug checks.
- `GET /api/portfolios/public/:slug` — Public portfolio lookup (enforces `visibility === 'public'` and field-level consent).
- `POST /api/ai/portfolio/draft` — Explicit-consent AI portfolio enhancement.

## Payments & Subscriptions (Razorpay)
- `GET /api/plans` — Active subscription plans.
- `GET /api/billing/overview` & `GET /api/subscriptions/status` — User orders, transactions, and entitlements.
- `POST /api/payments/orders` & `POST /api/payments/create-order` — Idempotent server-side Razorpay order creation.
- `POST /api/payments/verify` & `POST /api/payments/verify-payment` — HMAC-SHA256 signature verification & subscription activation.
- `POST /api/payments/webhooks/razorpay` & `POST /api/webhooks/razorpay` — Raw-body HMAC webhook handler with `event_id` deduplication.
- `POST /api/billing/cancel` & `POST /api/subscriptions/cancel` — Cancel subscription.

## Phase 3: Analytics, Recommendations, Jobs, Project Lab, Employer & Admin
- `GET /api/analytics/overview` & `POST /api/analytics/snapshot` — Real-data readiness metrics & trend snapshots.
- `GET /api/recommendations` | `POST /api/recommendations/generate` | `PATCH /api/recommendations/:id`
- `GET /api/jobs/employer-listings` | `GET /api/job-applications` | `POST /api/job-applications` | `POST /api/jobs/match`
- `GET /api/projects` | `POST /api/projects` | `PATCH /api/projects/:id` | `DELETE /api/projects/:id` | `POST /api/projects/:id/assistant`
- `POST /api/employer/register` | `GET /api/employer/overview` | `POST /api/employer/jobs` | `GET /api/employer/candidates` | `POST /api/employer/candidates/save`
- `GET /api/admin/overview` | `PUT /api/admin/plans/:id` | `POST /api/admin/reports/:id/resolve` | `GET /api/admin/users-and-employers` | `POST /api/admin/employers/:userId/verify` | `POST /api/admin/announcements`
