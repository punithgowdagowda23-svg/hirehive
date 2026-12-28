# DEPLOYMENT_GUIDE.md

## 1. Current Production Runtime (Node.js + Express + SQLite)
- **Requirements:** Node.js `>= 22.5.0` (for built-in `node:sqlite` `DatabaseSync`), `npm install`, `npm run build` (`vite build`), `npm start` (`node server.ts` or `tsx server.ts`).
- **Environment Variables:** Configure `GEMINI_API_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `SESSION_SECRET`, `ADMIN_EMAILS`, `ADMIN_PASSCODE`, and `SQLITE_DB_PATH` in server secrets.

## 2. Cloudflare Deployment Path
Because the existing codebase is an Express + `node:sqlite` server:
- **Frontend (Cloudflare Pages):** Build static bundle with `npm run build` (`dist/`) and deploy to Cloudflare Pages (`pages_build_output_dir = "dist"`).
- **Backend APIs (Cloudflare Workers / Pages Functions + D1):** To run serverless on Cloudflare without a Node container, port `server.ts` and `src/server/phase3Routes.ts` to Hono/itty-router on Workers/Pages Functions and bind a Cloudflare D1 database (using the exact SQL schema from `src/server/db.ts`).
- **Preview First:** Always deploy to a Cloudflare Pages preview branch and verify Razorpay Test Mode webhooks before promoting to production.
