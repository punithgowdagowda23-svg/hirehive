# HireHive AI Architecture Report

**Audit scope:** `C:\Users\Admin\Downloads\hirehive01-main`

**Audit date:** 2026-12-15

## Executive Summary

HireHive AI is a React single-page application served by a monolithic Node.js/Express server. The server owns authentication, AI integrations, Razorpay payment handling, SQLite schema/migrations, and most Phase 2/3 APIs. There is no separate Cloudflare configuration in this project and no evidence of a currently implemented Cloudflare Pages, Workers, Pages Functions, or D1 deployment.

## Frontend

- **Framework:** React 19
- **Declared dependencies:** `react` and `react-dom` in [package.json](./package.json)
- **Locked versions:** React and React DOM `19.3.1` in [package-lock.json](./package-lock.json)
- **Build tool:** Vite
- **Declared Vite range:** `^8.3.0`
- **Locked Vite version:** `8.4.3`
- **Language:** TypeScript/TSX
- **UI styling:** Tailwind CSS 4 via `@tailwindcss/vite`
- **Additional UI libraries:** `lucide-react` and `motion`
- **Routing:** Client-side hash routing in [src/App.tsx](./src/App.tsx)
- **State management:** Central React context in [src/context/AppStateContext.tsx](./src/context/AppStateContext.tsx)
- **Browser persistence:** `localStorage` key `hirehive_workspace_v2`, with server hydration for signed-in users
- **Vite configuration:** [vite.config.ts](./vite.config.ts)
- **Main entry points:** [src/main.tsx](./src/main.tsx) and [src/App.tsx](./src/App.tsx)

## Backend

- **Framework:** Express
- **Declared Express range:** `^4.21.2`
- **Locked Express version:** `4.22.3`
- **Runtime entry point:** [server.ts](./server.ts)
- **Development runner:** `tsx server.ts`
- **Node requirement:** Node.js 22.5 or newer is required by the built-in `node:sqlite` API
- **Backend modules:**
  - [src/server/auth.ts](./src/server/auth.ts)
  - [src/server/db.ts](./src/server/db.ts)
  - [src/server/ai.ts](./src/server/ai.ts)
  - [src/server/analytics.ts](./src/server/analytics.ts)
  - [src/server/entitlements.ts](./src/server/entitlements.ts)
  - [src/server/phase3Routes.ts](./src/server/phase3Routes.ts)
  - [src/server/payments/razorpay.ts](./src/server/payments/razorpay.ts)
  - [src/server/payments/types.ts](./src/server/payments/types.ts)

The Express server initializes SQLite, mounts the main API routes, mounts [src/server/phase3Routes.ts](./src/server/phase3Routes.ts), and serves Vite middleware in development or `dist/` in production.

## Hosting

- **Configured architecture:** Node.js + Express server with an embedded SQLite file
- **Cloudflare Pages:** Not configured
- **Cloudflare Workers:** Not configured
- **Cloudflare Pages Functions:** Not configured
- **Cloudflare D1:** Not configured
- **Wrangler file:** No `wrangler.toml` or `wrangler.jsonc` exists
- **Pages Functions directory:** No `functions/` directory exists
- **Workers directory:** No `workers/` directory exists
- **Next.js:** No `next.config.*` or Next.js app structure exists
- **Supabase:** No `supabase/config.toml` exists
- **Deployment documentation:** [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md) describes Node/Express deployment and proposes a future Cloudflare/D1 port
- **Production static output:** `dist/` is created by Vite
- **Server scripts:**
  - `npm run dev` -> `tsx server.ts`
  - `npm run build` -> `vite build`
  - `npm start` -> `node server.ts`

No deployment configuration currently provides Cloudflare Pages, Workers, Pages Functions, or D1 bindings.

## Database

- **Provider:** Embedded SQLite
- **Implementation:** Node built-in `node:sqlite` `DatabaseSync`
- **Default path:** `.data/hirehive.sqlite`
- **Configured override:** `SQLITE_DB_PATH`
- **Features:** WAL mode and foreign keys enabled
- **Schema/migrations:** Inline idempotent SQLite migrations in [src/server/db.ts](./src/server/db.ts); ordered D1 migrations in `migrations/`
- **Migration folder:** `migrations/` contains the forward-compatible D1 schema and plan seed migrations
- **Database seed/catalog code:** [src/server/db.ts](./src/server/db.ts)
- **Existing SQLite data directory:** `.data/` may exist at runtime, but no external database provider or hosted database is configured

## Authentication

- **Primary provider:** Mobile-number/password student accounts with unique normalized numbers and scrypt password hashes
- **Legacy provider:** Optional Google Identity Services sign-in; existing users can add mobile login without replacing their account
- **Password recovery:** Verified email via Resend; SMS/OTP recovery is not configured
- **Session mechanism:** Seven-day HMAC-signed, HttpOnly `hh_session` cookie
- **Session secret:** `SESSION_SECRET`
- **Roles:** `student`, `employer`, and `admin`
- **Authorization helpers:**
  - `requireAuth`
  - `requireEmployer`
  - `requireAdmin`
- **CSRF protection:** Custom origin/header validation in [src/server/auth.ts](./src/server/auth.ts)
- **Admin provisioning:** `ADMIN_EMAILS` allowlist and/or `ADMIN_PASSCODE`
- **Primary implementation:** [src/server/mobileAuth.ts](./src/server/mobileAuth.ts), [src/server/auth.ts](./src/server/auth.ts)
- **Auth routes:** `/api/auth/register`, `/api/auth/login`, `/api/auth/mobile/link`, and optional `/api/auth/google` in [server.ts](./server.ts) and [src/worker.ts](./src/worker.ts)

No external authentication provider such as Supabase Auth, Auth0, Firebase, or Clerk is configured.

## Core Database Tables

### Identity and Profile

- `users`
- `workspace_progress`
- `resumes`
- `resume_analyses`

`users` stores identity, password hash, role, education, discipline, target role, locale, and consent JSON.

### Skills, Learning, and Analytics

- `user_skills`
- `job_gap_reports`
- `courses_catalog`
- `course_progress_records`
- `certifications_catalog`
- `saved_certifications_records`
- `readiness_snapshots`
- `career_recommendations`

### Interviews and Portfolio

- `interviews` is not the table name in the current schema
- `interview_sessions`
- `portfolios`

### Subscription and Payment

- `subscription_plans`
- `user_subscriptions`
- `payment_orders`
- `payment_transactions`
- `payment_webhook_events`
- `ai_usage_records`

### Jobs and Projects

- `jobs_catalog`
- `job_applications`
- `student_projects`
- `project_milestones`
- `project_updates`

### Employer, Admin, and Moderation

- `employers`
- `employer_saved_candidates`
- `employer_access_logs`
- `notifications`
- `announcements`
- `moderation_reports`
- `audit_logs`
- `system_settings`

Schema source: [src/server/db.ts](./src/server/db.ts)

## API Structure

The frontend API client is [src/lib/api.ts](./src/lib/api.ts). It uses same-origin `fetch` calls with `X-Requested-With: HireHive`, JSON bodies, and credentials included.

### Core Express Routes

- `GET /api/health`
- `GET /api/plans`
- `GET /api/auth/config`
- `GET /api/auth/me`
- `POST /api/auth/google`
- `POST /api/auth/logout`
- `GET /api/workspace`
- `PUT /api/workspace/profile`
- `PUT /api/workspace/progress`
- `DELETE /api/workspace/account`
- `POST /api/reports`

### Interview and Portfolio Routes

- `POST /api/ai/interview/start`
- `POST /api/ai/interview/hint`
- `POST /api/ai/interview/answer`
- `POST /api/ai/interview/feedback`
- `POST /api/interviews`
- `DELETE /api/interviews/:id`
- `PUT /api/portfolios/me`
- `POST /api/ai/portfolio/draft`
- `GET /api/portfolios/public/:slug`

### Billing and Razorpay Routes

- `GET /api/billing/overview`
- `POST /api/payments/orders`
- `POST /api/payments/create-order`
- `POST /api/payments/verify`
- `POST /api/payments/verify-payment`
- `POST /api/billing/cancel`
- `POST /api/payments/webhooks/razorpay`
- `POST /api/webhooks/razorpay`

### Phase 3 Router

Mounted by [src/server/phase3Routes.ts](./src/server/phase3Routes.ts):

- Catalog: `/api/catalog/courses`, `/api/catalog/certifications`, `/api/catalog/jobs`
- Subscriptions: `/api/subscriptions/status`, `/api/subscriptions/cancel`
- Resumes: `/api/resumes/analyze`
- Analytics: `/api/analytics/overview`, `/api/analytics/snapshot`
- Recommendations: `/api/recommendations`, `/api/recommendations/generate`, `PATCH /api/recommendations/:id`
- Jobs: `/api/jobs/employer-listings`, `/api/job-applications`, `/api/jobs/match`
- Projects: `/api/projects`, `/api/projects/:id`, `/api/projects/:id/assistant`
- Employers: `/api/employer/register`, `/api/employer/overview`, `/api/employer/jobs`, `/api/employer/candidates`, `/api/employer/candidates/save`
- Admin Phase 3: `/api/admin/users-and-employers`, `/api/admin/employers/:userId/verify`, `/api/admin/announcements`
- Public announcements: `/api/announcements`

## Existing Subscription Implementation

### Seeded Plans

Plans are inserted in [src/server/db.ts](./src/server/db.ts):

- `free`: ₹0
- `monthly`: ₹59, 30 days
- `half_yearly`: ₹129, 180 days
- `yearly`: ₹199, 365 days

Plan records include monthly AI quota JSON, feature JSON, active status, and display ordering.

### Entitlement Enforcement

[src/server/entitlements.ts](./src/server/entitlements.ts) reconciles:

- Active or cancelled subscriptions
- Subscription expiry
- Monthly AI usage by `period_key`
- Remaining interview, hint, portfolio, project, and recommendation quotas

AI route quota consumption is performed by server-side helpers. It is not based on trusted frontend state.

### Pricing UI

[src/components/BillingView.tsx](./src/components/BillingView.tsx) displays plans, current entitlement, payment configuration status, checkout orders, transactions, and cancellation controls.

Related billing UI state is managed by [src/context/AppStateContext.tsx](./src/context/AppStateContext.tsx).

## Exact Razorpay Integration Files

The existing Razorpay integration is already split across these files:

1. [src/server/payments/razorpay.ts](./src/server/payments/razorpay.ts)
   - Reads server environment variables
   - Creates Razorpay orders
   - Verifies checkout signatures
   - Parses and verifies raw webhook bodies

2. [src/server/payments/types.ts](./src/server/payments/types.ts)
   - Defines the payment-provider and Razorpay result interfaces

3. [server.ts](./server.ts)
   - Raw-body webhook route
   - Order creation
   - Checkout verification
   - Subscription activation
   - Refund handling
   - Payment and billing routes
   - Webhook deduplication

4. [src/server/db.ts](./src/server/db.ts)
   - Subscription plan seed data
   - `subscription_plans`
   - `user_subscriptions`
   - `payment_orders`
   - `payment_transactions`
   - `payment_webhook_events`

5. [src/server/entitlements.ts](./src/server/entitlements.ts)
   - Server-side plan and quota reconciliation after payment

6. [src/lib/api.ts](./src/lib/api.ts)
   - Billing overview
   - Create-order request
   - Checkout verification request
   - Subscription cancellation request

7. [src/components/BillingView.tsx](./src/components/BillingView.tsx)
   - Loads Checkout.js
   - Opens the Razorpay modal
   - Sends checkout verification parameters to the backend
   - Shows real configuration/payment errors

8. [.env.example](./.env.example)
   - Documents the required environment variable names without values

9. [PAYMENT_INTEGRATION.md](./PAYMENT_INTEGRATION.md)
   - Documents the existing provider flow

## Environment Configuration

Environment variables are documented in [.env.example](./.env.example):

- `GEMINI_API_KEY`
- `APP_URL`
- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`
- `RAZORPAY_WEBHOOK_SECRET`
- `ADMIN_EMAILS`
- `ADMIN_PASSCODE`
- `SESSION_SECRET`
- `SQLITE_DB_PATH`

The repository does not contain a populated `.env` file, and the `.env.example` file contains no secret values.

Secrets are read by server-side code only:

- [src/server/payments/razorpay.ts](./src/server/payments/razorpay.ts)
- [src/server/ai.ts](./src/server/ai.ts)
- [src/server/auth.ts](./src/server/auth.ts)
- [server.ts](./server.ts)

No payment secret belongs in Vite client code.

## Deployment Configuration

The only existing deployment-related files are:

- [package.json](./package.json)
- [package-lock.json](./package-lock.json)
- [vite.config.ts](./vite.config.ts)
- [.env.example](./.env.example)
- [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md)

No standalone deployment manifest exists for Docker, Railway, Render, Cloudflare, or another provider.

The deployment guide requires Node.js 22.5 or newer and describes the current runtime as Node.js/Express/SQLite. It also notes that a Cloudflare deployment would require a separate Workers/Pages Functions and D1 implementation.

## Missing Requirements and Blockers

### Confirmed Missing Credentials

No secret values are configured or available from the repository:

- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`
- `RAZORPAY_WEBHOOK_SECRET`

Without these values:

- Order creation cannot be performed
- Checkout signature verification cannot succeed
- Webhook verification cannot succeed
- Paid subscriptions cannot be activated by this implementation

### Hosting Blocker

The existing SQLite and Node-only server cannot be deployed unchanged to Cloudflare Pages as a static frontend. Cloudflare Workers or Pages Functions would require a server/D1 port or a separate server runtime. No Wrangler or D1 configuration exists.

### Persistent Storage Blocker for Serverless Hosting

The current database uses a local `.sqlite` file with WAL mode. Cloudflare D1 and durable serverless hosting are not used. A Cloudflare deployment would require data migration and server route adaptation.

### Session Blocker for Cross-Domain Hosting

Production sessions currently use `Secure`, `SameSite=None`, and `Partitioned` cookies. Hosting the frontend and backend on unrelated origins would require an accurate domain/CORS/cookie policy and `SESSION_SECRET` configuration.

### Webhook Requirements

Before real Razorpay Test Mode or Live Mode activation is possible:

- A publicly reachable HTTPS webhook endpoint is required
- `RAZORPAY_WEBHOOK_SECRET` must match the Razorpay dashboard webhook configuration
- The `/api/webhooks/razorpay` or `/api/payments/webhooks/razorpay` route must receive the raw request body
- The deployed database must preserve webhook deduplication records

### Other External Credentials

- `GEMINI_API_KEY` is required for live AI features
- `SESSION_SECRET` is required for stable sessions across server restarts
- `ADMIN_EMAILS` or `ADMIN_PASSCODE` is required for controlled admin provisioning

## Razorpay Readiness Assessment

The project already contains a substantial Razorpay integration:

- Server-side order creation
- Checkout verification
- Raw-body webhook handling
- Webhook event deduplication
- HMAC signature verification
- Atomic subscription activation
- Refund handling
- Billing transaction history
- Server-side entitlements and quota enforcement
- Pricing UI

The remaining blockers are credentials and deployment reachability, plus a hosting decision between the current Node/SQLite runtime and a future Cloudflare/D1 architecture.
