# AI_INTEGRATION.md

## Provider & Model
- **SDK:** `@google/genai` (`3.9.0`), server-side only in `src/server/ai.ts`.
- **Model:** `gemini-4-hydrogen` with structured JSON `responseSchema` and `28s` request timeout.

## AI Capabilities
1. **AI Interview Studio:** `generateInterviewStart`, `generateInterviewHint`, `generateInterviewAnswerAndNext`, `generateInterviewEvaluationReport` (with offline demo fallback).
2. **AI Portfolio Builder:** `generatePortfolioSuggestions` (enforces `explicitConsent === true` and strict non-fabrication rules).
3. **AI Career Recommendations:** `generateCareerRecommendations` (prioritized cross-module strategy with deterministic fallback).
4. **AI Job Match Analyst:** `generateJobMatchAnalysis` (skill overlap, missing skills, resume & interview tips).
5. **AI Project Mentor:** `generateProjectAssistantResponse` (`explain`, `architecture`, `debug`, `readme`, `interview-pitch`).

## Guardrails & Quotas
- Untrusted student text is delimited and wrapped in prompt-injection-resistant instructions.
- Monthly quotas enforced per user via `consumeUserQuota()` in `ai_usage_records`.
- `GEMINI_API_KEY` is never exposed to browser code.

## Cloudflare Worker
- The Worker serves interview and portfolio AI routes, career recommendations, job matching, and the Project Lab assistant using the same server-side generators.
- AI mutations require an authenticated session, same-origin checks, per-route rate limits, and D1 monthly quotas where applicable. Project Lab data is stored per user in D1.
- Migration `0006_phase3_ai.sql` adds the recommendation and Project Lab tables; apply it before deploying these routes.
- Set `GEMINI_API_KEY` as a Cloudflare secret for each environment. Interview and portfolio generation return `MISSING_KEY` when it is absent; recommendations, job matching, and Project Lab provide deterministic/offline fallbacks and do not claim Gemini generated them.
