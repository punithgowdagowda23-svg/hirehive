# PROJECT_ARCHITECTURE.md

**Application:** HireHive AI (Phase 1 + Phase 2 + Phase 3 Unified Platform)

## 1. System Overview
HireHive AI is a single unified React + Express + SQLite web application sharing one user identity (`users.uid` / `users.id`) and one central SQLite database (`./.data/hirehive.sqlite`).

## 2. Frontend Modules (`src/`)
- **Core Shell & State:** `App.tsx`, `AppShell.tsx`, `AppStateContext.tsx`, `src/lib/api.ts`
- **Phase 1:** `LandingView.tsx`, `DashboardView.tsx`, `ResumeRoastView.tsx` (`src/lib/resumeScorer.ts`), `JobGapView.tsx`, `LearnView.tsx`, `CertificationsView.tsx`, `JobsView.tsx` (upgraded with Phase 3 tracker & AI matching), `ProfileAndLegalView.tsx`
- **Phase 2:** `InterviewStudioView.tsx`, `PortfolioBuilderView.tsx`, `PublicPortfolioView.tsx`, `BillingView.tsx`, `AdminCmsView.tsx` (upgraded with Phase 3 user/employer/announcement tabs)
- **Phase 3:** `AnalyticsView.tsx`, `RecommendationsView.tsx`, `ProjectLabView.tsx`, `EmployerPortalView.tsx`

## 3. Backend Modules (`server.ts` & `src/server/`)
- `server.ts` — Express server, security headers, raw-body Razorpay webhooks, auth/billing/interview/portfolio/admin routes, Vite/static serving.
- `src/server/phase3Routes.ts` — Modular router for analytics, recommendations, job applications & AI matching, Project Lab, Employer Portal, and Phase 3 admin endpoints.
- `src/server/db.ts` — SQLite (`node:sqlite`) connection, schema migrations, seed plans, and idempotent legacy JSON backfill.
- `src/server/auth.ts` — Google-authenticated HMAC-SHA256 `hh_session` cookies, CSRF protection, rate limiting, `requireAuth`, `requireEmployer`, `requireAdmin`; scrypt helpers are reserved for the admin passcode.
- `src/server/ai.ts` — Server-side `@google/genai` (`gemini-4-hydrogen`) structured JSON service layer.
- `src/server/analytics.ts` — Real-data readiness computation and `readiness_snapshots` persistence.
- `src/server/entitlements.ts` — Dynamic plan quotas, expiry reconciliation, and atomic AI usage tracking.
- `src/server/payments/razorpay.ts` — Razorpay order creation, checkout signature verification, and webhook parsing.
