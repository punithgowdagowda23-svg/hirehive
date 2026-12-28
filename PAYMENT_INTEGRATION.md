# PAYMENT_INTEGRATION.md

## Provider & Configuration
- **Provider:** Razorpay (`src/server/payments/razorpay.ts`), Test Mode by default.
- **Required Env Vars:** `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`.
- **Email verification for referral rewards:** `RESEND_API_KEY`, `EMAIL_FROM`, and `APP_URL` (server-side only).
- **Configurable Plans (`subscription_plans`):**
  - `free`: ₹0
  - `monthly`: ₹59 (`5900` paise, 30 days)
  - `half_yearly`: ₹129 (`12900` paise, 180 days)
  - `yearly`: ₹199 (`19900` paise, 365 days)

## Security & Idempotency Flow
1. Frontend requests `POST /api/payments/create-order` (or `/api/payments/orders`) with `planCode` and `idempotencyKey`.
2. Server validates plan price, creates order via Razorpay REST API, and stores `payment_orders` row with `status = 'created'`.
3. After Razorpay Checkout modal succeeds, frontend posts `razorpay_order_id`, `razorpay_payment_id`, `razorpay_signature` to `POST /api/payments/verify-payment` (or `/api/payments/verify`).
4. Server verifies `HMAC-SHA256(orderId|paymentId, RAZORPAY_KEY_SECRET)` using `crypto.timingSafeEqual`, updates `payment_orders`, inserts `payment_transactions`, and activates `user_subscriptions` atomically.
5. Asynchronous Razorpay webhooks (`POST /api/webhooks/razorpay` & `/api/payments/webhooks/razorpay`) verify `x-razorpay-signature` on raw body and deduplicate via `payment_webhook_events.event_id`.

## Referral Credits
- A referral code is attributed during new student registration. Referral rewards remain pending until the referred student verifies an email and the referrer has a verified account with an unexpired paid subscription. Mobile-only accounts need a verified email for referral eligibility.
- The reward is 25% of the referrer's active plan price at award time. Referral credits are stored as append-only paise ledger entries and can be reversed only through the admin reversal endpoint, which records an audit reason.
- Checkout sends only `planCode`, `idempotencyKey`, and an `applyCredits` choice. The backend computes and caps the discount, reserves credits for the order, and spends them only when payment is verified. Full-credit purchases activate server-side without attempting a zero-amount Razorpay payment.
- The app uses Razorpay Orders and Checkout, not fixed-value Payment Links, so the existing checkout can collect the calculated amount. Configure Resend's verified sender and keep its API key, Razorpay secrets, and session secret in server/Worker secrets.
