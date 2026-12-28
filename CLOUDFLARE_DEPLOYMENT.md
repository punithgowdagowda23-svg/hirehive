# HireHive AI Cloudflare Deployment

## Architecture

- Cloudflare Worker serves the Vite `dist/` assets and `/api/*` routes.
- D1 provides the database binding.
- Mobile/password is the primary student sign-in; optional Google sign-in remains available to link existing accounts.
- Cloudflare variables and secrets provide Google, Razorpay, session, admin, and Gemini configuration.
- `wrangler.jsonc` contains a configured D1 database identifier; verify it belongs to the intended Cloudflare account before applying migrations. Secrets are not documented with values here.

## Required Cloudflare Resources

1. The configured D1 binding is `DB` and its database name is `hirehive-ai-db`.
2. Preview and production must use separate D1 databases. The preview environment is configured with a separate D1 ID; verify it is the intended database before applying migrations.
3. Apply migrations locally for local verification:

```powershell
npx wrangler d1 migrations apply DB --local
```

## Required Secrets

```text
RAZORPAY_KEY_ID
RAZORPAY_KEY_SECRET
RAZORPAY_WEBHOOK_SECRET
SESSION_SECRET
GEMINI_API_KEY
ADMIN_EMAILS
ADMIN_PASSCODE
RESEND_API_KEY
```

Set them with `npx wrangler secret put <NAME> --env preview` or `--env production`.
Do not place values in `wrangler.jsonc`, source files, or GitHub repository variables.

For Gemini, set the `GEMINI_API_KEY` secret separately in each environment that should enable AI:

```powershell
npx wrangler secret put GEMINI_API_KEY --env preview
npx wrangler secret put GEMINI_API_KEY --env production
```

Enter the key only at Wrangler's secure prompt. Without it, `/api/health` reports `aiConfigured: false`. Interview and portfolio generation return `MISSING_KEY`; recommendations, job matching, and Project Lab use deterministic/offline fallbacks.

Set these non-secret Worker variables for both preview and production:

```text
APP_URL=https://<your-deployed-domain>
EMAIL_FROM=HireHive <verified-sender@your-domain>
GOOGLE_CLIENT_ID=<Google OAuth web client ID>
```

Configure the Google OAuth client as a Web application and add each local, preview, and production site origin to its authorized JavaScript origins. `GOOGLE_CLIENT_ID` is public configuration; never put a client secret in the browser or source code. The frontend reads the client ID from `/api/auth/config`, and the Worker validates credentials against Google's signing keys.

## Student Authentication and Referral Credits

Migration `0003_google_auth_and_rate_limits.sql` archives legacy password hashes in `legacy_user_passwords` before removing the old column, adds Google subject/profile fields, links subscriptions to payment orders, and creates persistent rate-limit buckets. Migration `0005_mobile_auth.sql` adds mobile credentials, registration profiles, and one-time password-reset tokens without replacing user, workspace, subscription, referral, or payment rows.

Existing Google accounts can still sign in and add mobile login from Profile; this keeps their records and subscriptions attached. New students can register with mobile/password and no email. A no-email account has an internal, non-deliverable email placeholder that is never exposed as the user's email. Mobile numbers are not SMS-verified. Password recovery requires a verified email and configured Resend service; SMS recovery/OTP is not configured.

Referral rewards continue to require email verification. A mobile-only account can use the referral flow but needs to add and verify an email for referral eligibility and email recovery.

Migrations `0002`–`0005` add referrals/email verification, seed plans, archive legacy hashes and create mobile authentication tables. Migration `0006_phase3_ai.sql` adds the career recommendation and Project Lab tables; these tables are required by the corresponding Worker routes. Apply and verify preview migrations before production:

```powershell
npx wrangler d1 migrations apply DB --env preview --remote
npx wrangler d1 migrations apply DB --env production --remote
```

Review the pending migration list before applying remote migrations. Confirm preview first; take a production backup and review the pending migration list before applying production migrations.

The reward is 25% of the referring student's active Premium plan price after a referred student registers with a valid code and verifies an email. If the referrer has no verified account and active Premium plan at that time, the referral remains pending until eligible. Referral discounts are calculated server-side and passed as a variable Razorpay Order amount; credits are reserved during checkout and spent only after verified payment. A credit-covered purchase uses a zero-payment server-side activation instead of asking Razorpay to collect ₹0.

Never place `RESEND_API_KEY`, Razorpay secrets, or `SESSION_SECRET` in frontend variables.

## GitHub Actions

The workflow requires these repository secrets:

```text
CLOUDFLARE_API_TOKEN
CLOUDFLARE_ACCOUNT_ID
```

The workflow runs tests, type-checks, and builds before deployment. It does not create D1 databases or apply remote migrations.

## Build Settings

- Root directory: repository root
- Build command: `npm run build`
- Output directory: Worker assets in `dist/`
- Worker entry: `src/worker.ts`

## Webhook

The canonical route is:

```text
POST /api/razorpay/webhook
```

Existing compatibility routes are also implemented:

```text
POST /api/payments/webhooks/razorpay
POST /api/webhooks/razorpay
```

Configure the webhook URL only after the Worker URL is deployed. It must use the exact Razorpay webhook signing secret.

The public URL has this shape:

```text
https://<worker-name>.<account-subdomain>.workers.dev/api/razorpay/webhook
```

Do not assume or register this URL until the Worker deployment has returned a verified Workers HTTPS URL. A custom-domain webhook URL may instead be:

```text
https://<your-verified-domain>/api/razorpay/webhook
```

The endpoint is not considered deployed until `/api/health` is reachable over HTTPS and a signed Razorpay test event is returned and observed in D1.

## Webhook Test Matrix

| Check | Expected result |
| --- | --- |
| Missing `X-Razorpay-Signature` | `400 MISSING_SIGNATURE` |
| Invalid HMAC-SHA256 signature | `400 INVALID_SIGNATURE` |
| Invalid JSON | `400 INVALID_PAYLOAD` |
| Missing webhook secret | `503 WEBHOOK_NOT_CONFIGURED` |
| Duplicate Razorpay event ID | `200` with `deduplicated: true` |
| `payment.captured` or `order.paid` | `200`; order paid and subscription activated |
| `payment.failed` | `200`; order failed and failed transaction recorded |

## Local Verification

```powershell
npm run lint
npm run build
npm run db:migrate:local
npm run dev:cloudflare
```

Verify:

- `/api/health`
- `/api/plans`
- `/api/catalog/courses`
- `/api/catalog/certifications`
- `/api/catalog/jobs`
- Student mobile registration, login, logout, duplicate-number rejection, and reset-service behavior
- Optional Google sign-in (with `GOOGLE_CLIENT_ID` configured) for existing-account linking
- Billing configuration status

Do not use the existing local `.env` file for remote deployment.
