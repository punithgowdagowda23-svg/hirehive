# EXISTING_PROJECT_AUDIT.md

- **Project:** HireHive AI (`hirehive01-main`)
- **Audit Date:** 2026-12-15
- **Source of Truth:** Extracted ZIP archive (`hirehive01-main.zip`)

---

## 1. Folder Structure Overview
- `server.ts` — Monolithic Express backend (1,350 lines) serving API routes, Vite dev middleware, and production `dist/` static files.
- `src/App.tsx` — Client-side hash router (`RouteRenderer`) and `AppErrorBoundary`.
- `src/context/AppStateContext.tsx` — Central React state, `localStorage` persistence (`hirehive_workspace_v2`), server hydration, and navigation.
- `src/components/` — 14 UI view/shell components (`LandingView`, `DashboardView`, `ResumeRoastView`, `JobGapView`, `LearnView`, `CertificationsView`, `JobsView`, `InterviewStudioView`, `PortfolioBuilderView`, `PublicPortfolioView`, `BillingView`, `ProfileAndLegalView`, `AdminCmsView`, `AppShell`).
- `src/data/` — Static seed catalogs (`roleProfiles.ts`, `courses.ts`, `certifications.ts`, `jobs.ts`, `projectTemplates.ts`).
- `src/lib/` — Frontend API client (`api.ts`) and local browser resume scorer (`resumeScorer.ts`).
- `src/server/` — Backend modules (`db.ts`, `auth.ts`, `ai.ts`, `entitlements.ts`, `payments/razorpay.ts`, `payments/types.ts`).
- `src/types/hirehive.ts` — Shared TypeScript interfaces (including Phase 1, Phase 2, and unimplemented Phase 3 types).
- `.data/` — Embedded SQLite directory (contains `hirehive.sqlite-wal` from prior runtime).

## 2. Technology Stack & Dependencies
- **Frontend:** React `19.0.1`, Vite `8.3.0`, Tailwind CSS `v4.3.3` (`@tailwindcss/vite`), `lucide-react`, `motion`, `pdfjs-dist` (in-browser PDF text extraction), `mammoth` (in-browser DOCX text extraction).
- **Backend:** Node.js + Express `4.21.2`, `tsx` (`4.21.0`), `dotenv`.
- **Database:** Embedded SQLite via Node built-in `node:sqlite` (`DatabaseSync`, requires Node.js `>= 22.5.0`).
- **AI SDK:** `@google/genai` (`3.9.0`), model `gemini-4-hydrogen` configured server-side in `src/server/ai.ts`.
- **Payments:** Razorpay REST API + HMAC-SHA256 verification in `src/server/payments/razorpay.ts`.

## 3. Existing Working Features (Phase 1 & Phase 2)
### Phase 1 (Implemented)
1. **Landing Page** (`LandingView.tsx`) — Marketing hero, role families, sign-in/register entry.
2. **Authentication & Profile** (`ProfileAndLegalView.tsx`, `src/server/auth.ts`) — `scrypt` password hashing, HMAC-signed `HttpOnly` cookie sessions (`hh_session`), CSRF verification, consent toggles, account deletion.
3. **Dashboard** (`DashboardView.tsx`) — Discipline & target role selector, readiness summary cards, subscription credit strip, quick actions, recommended jobs.
4. **AI / Local Resume Roast** (`ResumeRoastView.tsx`, `src/lib/resumeScorer.ts`) — Local PDF/DOCX/text parsing, rubric scoring, matched/missing skills, top fixes.
5. **Job Gap Meter** (`JobGapView.tsx`) — Role-specific skill checklist, self-assessment, proof notes, progress tracking.
6. **Learning Hub & Course Progress** (`LearnView.tsx`) — Micro-courses, lesson completion, quizzes, task notes, HireHive completion certificates.
7. **Certifications Directory (Initial)** (`CertificationsView.tsx`) — Searchable verified external free/paid certification catalog with save/plan tracking.
8. **Jobs Directory (Initial)** (`JobsView.tsx`) — Curated job/internship listings with filters and moderation reporting.

### Phase 2 (Implemented)
1. **AI Interview Studio** (`InterviewStudioView.tsx`, `/api/ai/interview/*`, `/api/interviews/*`) — Setup, one-question-at-a-time live AI & offline demo modes, on-demand hints, adaptive follow-ups, 6-category scorecard, 7-day plan, session save/delete.
2. **AI Portfolio Builder** (`PortfolioBuilderView.tsx`, `PublicPortfolioView.tsx`, `/api/portfolios/*`, `/api/ai/portfolio/draft`) — 5 templates, section ordering, explicit-consent AI drafting, per-field visibility toggles, public slug URL (`#/p/:slug`), print/PDF export.
3. **Razorpay Payment System** (`BillingView.tsx`, `/api/payments/*`, `/api/billing/*`) — Server-side order creation, HMAC signature verification, raw-body webhook handler with idempotency, dynamic plans (Free ₹0, Monthly ₹59, 6-Month ₹129, Yearly ₹199), quota enforcement.
4. **Admin Console (Initial)** (`AdminCmsView.tsx`, `/api/admin/*`) — Plan/quota editor, transaction & webhook viewer, moderation report resolution, audit logs.

## 4. Existing Errors, Gaps & Technical Debt
1. **Runtime Environment:** `node:sqlite` requires Node.js `>= 22.5`; environments on Node 18 cannot execute `server.ts` without upgrading Node or adding a fallback driver.
2. **No Cloudflare Config:** No `wrangler.toml`, `functions/`, or D1/Workers adapter exists yet.
3. **Monolithic JSON Blobs:** `workspace_progress` stores `last_roast_json`, `skill_gap_json`, `course_progress_json`, and `saved_certs_json` as single JSON columns rather than normalized relational tables.
4. **Static Catalogs Not in DB:** `courses`, `certifications`, `jobs`, and `projectTemplates` are hardcoded in `src/data/*.ts` rather than persisted in SQLite with Admin CRUD.
5. **Phase 3 Unimplemented:** `src/types/hirehive.ts` and `src/data/projectTemplates.ts` define Phase 3 structures, but UI views, routes (`App.tsx`, `AppShell.tsx`), API endpoints, and database tables for **AI Recommendations**, **Advanced Analytics**, **AI Project Lab**, **Job Application Tracker + AI Matching**, and **Employer Platform** are missing.
6. **Payment Route Naming:** Current routes use `/api/payments/orders`, `/api/payments/verify`, `/api/payments/webhooks/razorpay`, `/api/billing/overview`, `/api/billing/cancel`. Route aliases for `/api/payments/create-order`, `/api/payments/verify-payment`, `/api/webhooks/razorpay`, `/api/subscriptions/status`, and `/api/subscriptions/cancel` should be added for full spec compliance.
