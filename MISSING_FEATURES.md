# MISSING_FEATURES.md

- **Project:** HireHive AI
- **Reference:** Master Continuation Specification (Parts 3–7)

---

## 1. Phase 3 Core Modules (Not Yet Implemented)
1. **Advanced AI Career Recommendations (`recommendations`)**
   - Missing UI view (`RecommendationsView.tsx`), route in `App.tsx`/`AppShell.tsx`, DB table (`career_recommendations`), and API endpoints (`/api/recommendations`, `/api/recommendations/generate`, `/api/recommendations/:id/status`).
   - Needs cross-feature synthesis using profile, resume analysis, job gap, courses, interviews, projects, certifications, and saved jobs.
2. **Advanced Student Analytics (`analytics` / Dashboard Charts)**
   - Missing historical readiness snapshots (`readiness_snapshots`), resume score history, job readiness trends, skill development charts, weekly/monthly activity reports, and interview/project/application analytics derived strictly from real DB records.
3. **Job & Internship Application Tracker + AI Job Matching**
   - `JobsView.tsx` currently displays static `INITIAL_JOBS` without persistent `job_applications` (status: Saved, Planning to apply, Applied, Interview, Assessment, Offer, Rejected, Withdrawn), application notes, or AI/profile-based match score + missing skills + resume/interview suggestions.
4. **AI Project Lab (`project-lab`)**
   - `src/data/projectTemplates.ts` and types in `hirehive.ts` exist, but there is no `ProjectLabView.tsx`, no DB tables (`student_projects`, `project_milestones`, `project_updates`), no AI Project Assistant (architecture, debugging, README/docs generation, interview pitch), and no "Export Completed Project to Portfolio" workflow.
5. **Employer Platform (`employer-portal`)**
   - Missing employer registration (`role = 'employer'`), verification workflow (`employers`, `employer_verifications`), employer job/internship posting, consent-gated candidate discovery (`employerDiscoverable` + `candidate_visibility_preferences`), applicant management, saved candidates, hiring analytics, and sensitive access logging (`employer_access_logs`).
6. **Admin Dashboard Phase 3 Extensions**
   - Currently `AdminCmsView.tsx` manages plans, transactions, webhooks, and reports, while Certs/Jobs/Courses tabs only toggle local state. Missing:
     - User management (list, role/status inspection).
     - Employer verification approval/rejection/suspension.
     - Persistent DB CRUD for Courses, Certifications, Jobs, and Announcements.

## 2. Phase 2 & Cross-Cutting Gaps
1. **Payment Endpoint Aliases:** Add `/api/payments/create-order`, `/api/payments/verify-payment`, `/api/webhooks/razorpay`, `/api/subscriptions/status`, and `/api/subscriptions/cancel` alongside existing routes.
2. **Cross-Feature Integration Hooks:**
   - Completing a course should update related skill evidence and refresh readiness analytics.
   - Completing a project should allow adding to portfolio and updating analytics.
   - Completing an interview or resume roast should record a `readiness_snapshots` entry and refresh recommendations.
3. **Cloudflare Deployment Readiness:** Document and provide `wrangler.toml` / deployment guide for Cloudflare Pages + Workers/D1 compatibility without breaking the current Express + SQLite server.
