# SECURITY_DOCUMENTATION.md

1. **Authentication:** Student passwords are hashed with scrypt (N=16,384, r=8, p=1) and a unique 16-byte salt. Mobile numbers are normalized and unique. Sessions are HMAC-SHA256 signed `HttpOnly` cookies with a seven-day expiry; HTTPS cookies are `Secure`. Google sign-in remains optional for legacy accounts so students can link mobile login without losing existing workspaces or subscriptions.
2. **Phone and recovery limits:** Registration validates a phone number but does not verify ownership by SMS. SMS/OTP verification and SMS recovery are not configured. Password reset is available only through a verified email and configured Resend sender; accounts without one must contact HireHive support.
3. **Secret Isolation:** `GEMINI_API_KEY`, Razorpay secrets, `SESSION_SECRET`, Resend credentials, and `ADMIN_PASSCODE` are server-side only and never bundled into Vite client code.
4. **RBAC & Admin Protection:** `requireAuth`, `requireEmployer`, and `requireAdmin` enforce role checks on the server. Public admin registration is disabled; admin access requires `ADMIN_EMAILS` allowlist or server-side `ADMIN_PASSCODE`.
5. **CSRF & Rate Limiting:** Mutating `/api/*` routes require `X-Requested-With: HireHive`, Bearer auth, or matching `Origin` host. Auth, AI, payment, and public endpoints are protected by fixed-window rate limiters.
6. **Student Privacy & Employer Access Controls:**
   - Public portfolios strip hidden contact fields (`contactEmail`, `contactPhone`, `contactLocation`) server-side.
   - Employer candidate discovery requires `verification_status === 'verified'`, filters to `employerDiscoverable !== false`, and logs every access in `employer_access_logs`.
7. **Account Deletion:** `DELETE /api/workspace/account` cascades deletion of user-owned records and clears the session cookie.
