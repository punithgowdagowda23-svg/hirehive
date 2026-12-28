# CURRENT_ARCHITECTURE.md

- **Project:** HireHive AI
- **Architecture Type:** Full-Stack Monolith (React SPA + Express REST API + Embedded SQLite)

---

## 1. High-Level System Diagram
```text
+-------------------------------------------------------------------+
| Browser (React 19 + Vite 8 + Tailwind CSS v4)                     |
| - Hash Router (#/dashboard, #/p/:slug, etc.)                      |
| - AppStateContext + localStorage (hirehive_workspace_v2)          |
| - Local Parsers: pdfjs-dist, mammoth, resumeScorer.ts             |
+---------------------------------+---------------------------------+
                                  | HTTPS / JSON + HttpOnly Cookie (hh_session)
                                  | CSRF Header: X-Requested-With: HireHive
                                  v
+-------------------------------------------------------------------+
| Express Server (server.ts)                                        |
| - Auth & RBAC Middleware (src/server/auth.ts)                     |
| - Entitlements & Quota Engine (src/server/entitlements.ts)        |
| - AI Service Layer -> Google GenAI SDK (src/server/ai.ts)         |
| - Payment Provider -> Razorpay REST + HMAC (src/server/payments)  |
+---------------------------------+---------------------------------+
                                  | node:sqlite (DatabaseSync, WAL mode)
                                  v
+-------------------------------------------------------------------+
| SQLite Database (./.data/hirehive.sqlite)                         |
+-------------------------------------------------------------------+
```

## 2. Frontend Architecture
- **Entry:** `index.html` -> `src/main.tsx` -> `src/App.tsx`.
- **State Management:** `src/context/AppStateContext.tsx` manages `PersistedState`, syncs authenticated changes to `/api/workspace/*`, and falls back to `localStorage` for offline/guest mode.
- **Navigation:** `AppShell.tsx` renders a desktop left sidebar (`w-64`), compact top bar, and mobile 5-item bottom bar (`Home`, `Roast`, `Gap`, `Studio`, `More` drawer).
- **Design System:** Warm off-white background (`#FAF8F5`) / deep slate dark mode (`#0E1318`), primary terracotta accent (`#C2410C`), crisp `1px` borders (`#E5DFD5` / `slate-800`), tabular numerals (`font-mono-nums`).
- **i18n:** `src/i18n/translations.ts` supports English (`en`), Kannada (`kn`), and Hindi (`hi`).

## 3. Backend Architecture (`server.ts`)
- **Middleware Order:**
  1. Security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy`).
  2. Raw-body Razorpay webhook route (`/api/payments/webhooks/razorpay`) *before* `express.json()`.
  3. `express.json({ limit: '256kb' })`.
  4. `attachAuthUser` (reads Bearer token or `hh_session` cookie).
  5. `verifyCsrfForMutations` (requires Bearer, `X-Requested-With: HireHive`, or matching `Origin`).
- **Authentication:** Google ID-token verification; HMAC-SHA256 session tokens with 7-day TTL.
- **Admin Access:** Allowlisted via `ADMIN_EMAILS` env var or claimed via `ADMIN_PASSCODE` (`/api/admin/claim`).
- **Rate Limiting:** Fixed-window in-memory `Map` per route + UID/IP.

## 4. AI & Payment Integrations
- **AI (`src/server/ai.ts`):** Uses `@google/genai` (`gemini-4-hydrogen`) with strict `responseSchema` JSON outputs, `28s` timeout, prompt-injection delimiters, and non-fabrication system instructions.
- **Payments (`src/server/payments/razorpay.ts`):** Implements `PaymentProvider` interface (`createOrder`, `verifyCheckoutSignature`, `verifyAndParseWebhook`). All secrets (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `GEMINI_API_KEY`) stay strictly server-side.
