# Hackathon Changes Summary

Branch: `feat/nexora-ai-agent` (branched from `origin/main` commit `0ea63a5`, full Git history preserved).

## Phase-by-Phase Summary

### Phase 1 — Existing Bug Fixes
- Rewrote `src/utils/eligibility.ts`: removed `b === 'CSE'` bug and substring matching; implemented exact canonical alias lookup, empty-branch rejection, `maxActiveBacklogs` numeric check, graduation-year check, `needs_verification` status, and `metCriteria` + `missingFields`.
- Added `src/utils/applicationStatus.ts`: all 9 statuses (`Saved`, `Application Opened`, `Awaiting Confirmation`, `Applied`, `Assessment Scheduled`, `Interview`, `Selected`, `Rejected`, `Withdrawn`), legacy migration, `(company + role)` duplicate prevention, and safe URL validation.
- Fixed `src/App.tsx`: portal click now records `Application Opened` and queues explicit confirmation in Approval Center rather than auto-marking `Applied`.
- Fixed 10 pre-existing TypeScript errors across `src/App.tsx`, `src/types.ts`, and `src/data/mockData.ts`.
- Replaced hardcoded `Day Streak: 5 Days` in `TodaysPlacement.tsx` with computed `streakDays` from real practice history.
- Replaced hardcoded rejection bar percentages (`60%/20%/20%`) in `ProgressPage.tsx` with live counts.
- Removed fake `setTimeout` "Refresh MCQs" simulation in `ResumeGrill.tsx`.

### Phase 2 — AI Agent Backend
- Added `server/schemas/agentSchemas.ts` (Zod validation + `wrapUntrustedData` prompt-injection guard).
- Added `server/tools/declarations.ts` (all 16 official `@google/genai` `FunctionDeclaration` schemas).
- Added `server/tools/executor.ts` (deterministic execution with duplicate-action guard).
- Added `server/agents/orchestrator.ts` (real multi-step Gemini loop with `MAX_STEPS=10`, 45s timeout, bounded retries, configurable `GEMINI_MODEL`, honest `503` when key missing).
- Added `server/index.ts` (local Express dev server) and Vercel serverless routes under `api/`: `health.ts`, `agent/run.ts`, `opportunities/scan.ts`, `resume/analyze.ts`, `preparation/replan.ts`, `rejection/analyze.ts`, `integrations/google-calendar.ts`.

### Phases 3–7 — Agent Features & Command Center
- `src/utils/noticeParser.ts` + `src/components/agent/OpportunityScanner.tsx` (text/file scanning, source excerpts, duplicate detection, revised-notice diffs, NovaTech sample circulars).
- `src/utils/adaptivePlanner.ts` (realistic study-hour capping, weakness prioritization, 5d→1d replanning with preserved completed tasks).
- `src/utils/resumeAnalyzer.ts` + `src/components/agent/ResumeIntelligencePanel.tsx` (consent gate, non-fabricated suggestions, internal estimate disclaimer, approval & export).
- `src/utils/rejectionAnalyzer.ts` + `src/components/agent/RejectionRecoveryPanel.tsx` (confirmed feedback vs. possible explanations, recovery plan).
- `src/components/agent/CommandCenter.tsx` (live status, prompt box, honest health badges, activity timeline, upcoming deadlines, daily plan, agent memory, approval center, 1-click NovaTech demo profile).

### Phases 8–12 — Integrations, Schema, UI Polish & Tests
- `src/utils/calendarIcs.ts` (RFC 5545 `.ics` export + conflict detection) + `server/services/googleCalendar.ts` (OAuth helper).
- `supabase/schema.sql` (12 tables with RLS).
- Updated `HeroSection.tsx`, `Navbar.tsx`, `Footer.tsx`, `index.html`, `StudentProfileModal.tsx`, `vercel.json`, `.env.example`.
- Added `src/utils/__tests__/core.test.ts` (18 passing Vitest tests).
