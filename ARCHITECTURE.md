# NEXORA AI — Architecture Overview

## High-Level Architecture

```mermaid
flowchart LR
  UI["React + TS + Vite Frontend"] -->|/api/agent/run| API["Vercel Serverless / Express API"]
  UI -->|/api/opportunities/scan| API
  UI -->|/api/integrations/google-calendar| API
  UI -->|Offline / Guest Mode| DET["Deterministic Shared Utils (src/utils/*)"]
  API --> ORCH["Gemini Orchestrator (server/agents/orchestrator.ts)"]
  ORCH --> GEM["Google Gemini API (@google/genai)"]
  ORCH --> TOOLS["16 Tool Executor (server/tools/executor.ts)"]
  TOOLS --> DET
  API --> GCAL["Google Calendar API (OAuth)"]
  UI --> LS["Browser localStorage (Guest Mode)"]
  API -.-> SUPA["Supabase Postgres + RLS (supabase/schema.sql)"]
```

## Design Principle: Deterministic Math + AI Reasoning

| Responsibility | Handled By | Why |
| :--- | :--- | :--- |
| Eligibility (CGPA, exact branch aliases, backlogs, year) | `src/utils/eligibility.ts` | Zero hallucinations, 100% reproducible, unit-tested |
| Duplicate & revised-notice field diffing | `src/utils/noticeParser.ts` | Deterministic hash + exact field comparison |
| Study-hour-capped planning & replanning | `src/utils/adaptivePlanner.ts` | Guarantees schedule never exceeds `dailyStudyHours` |
| Calendar `.ics` export & conflict checks | `src/utils/calendarIcs.ts` | Strict RFC 5545 output with `SEQUENCE` updates |
| Language understanding, multimodal PDF/image OCR, multi-step goal routing | `server/agents/orchestrator.ts` (`@google/genai`) | Real Gemini function calling |

## The 16 Registered Agent Tools

1. `extractPlacementNotice` — Parse notice fields & detect duplicate/revision.
2. `getStudentProfile` — Read student academic profile & study budget.
3. `evaluateEligibility` — Deterministic cutoff check with reasons.
4. `analyzeSkillGaps` — Compare required skills/docs against real practice scores.
5. `getPracticeHistory` — Read recorded MCQ quiz results.
6. `generatePreparationPlan` — Multi-day plan capped at `dailyStudyHours`.
7. `createDailyTasks` — Materialize tasks linked to Nexora practice topics.
8. `updatePreparationPlan` — Replan on deadline change preserving completed tasks.
9. `scheduleCalendarEvent` — Create reminder with conflict check.
10. `updateCalendarEvent` — Update existing reminder without duplicating.
11. `createReminder` — Deduplicated internal reminder creation.
12. `analyzeResume` — Consent-gated resume comparison (no fabrication).
13. `analyzeRejection` — Confirmed feedback vs. possible explanations + recovery plan.
14. `findAlternativeOpportunities` — Eligible alternatives from tracked drives.
15. `getApplicationStatus` — Read 9-status application pipeline.
16. `saveAgentActivity` — Record milestone in transparent timeline.

## Safety Guardrails
- `MAX_STEPS = 10` per orchestrator invocation.
- `RUN_TIMEOUT_MS = 45_000` wall-clock timeout.
- `MAX_RETRIES = 2` bounded retries for transient Gemini failures.
- Duplicate-action prevention map for mutating tools within a single run.
- Untrusted-document isolation (`wrapUntrustedData`) resisting prompt injection.
- Human-in-the-loop Approval Center for confirming job submission, uncertain notices, and external AI resume consent.
