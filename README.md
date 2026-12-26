# NEXORA AI — Autonomous Placement Intelligence Agent

> **Tagline:** *Your placement journey, simplified.*
>
> Upgraded for the **Cosmicraft Labs AI Agent Hackathon 2026** into a **zero-key, local-first autonomous placement agent** with a calm, minimalist SaaS interface.
>
> **No API keys. No paid subscriptions. No `.env` file. No mandatory backend or cloud database.**

---

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Everything works locally in your browser immediately.

```bash
npm run typecheck   # TypeScript compiler check
npm test            # 20 Vitest unit tests
npm run build       # Production static SPA build (dist/)
```

---

## What It Does Today (100% Local-First)

1. **Input-First AI Agent Command Center (`AI Agent`)**
   - Natural-language command bar with attachment upload and 3 focused quick actions (**Analyze Notice**, **Plan Preparation**, **Review Resume**).
   - Real **Observe → Analyze → Plan → Execute → Evaluate → Replan** local orchestrator (`src/agents/localOrchestrator.ts`).
   - Honest live intelligence mode indicator: `Local AI Ready`, `Downloading Local AI Model`, `Local AI Processing`, `Rule-Based Mode`, or `Offline Mode`.
   - Progressive disclosure panels for **Notice Scanner & Demo**, **Calendar**, **Approvals**, and **Local AI & Memory**.

2. **Optional On-Device Local AI (`@huggingface/transformers` Web Worker)**
   - Lazy-loads quantized open-source instruction models on demand with **WebGPU** acceleration and **CPU (WASM)** fallback:
     - `onnx-community/Qwen2.5-0.5B-Instruct` (~350 MB, desktop default)
     - `HuggingFaceTB/SmolLM2-135M-Instruct` (~100 MB, mobile/ultra-light default)
   - Runs inference inside a dedicated Web Worker (`src/workers/localAi.worker.ts`) and caches downloaded weights in the browser Cache API.
   - Falls back cleanly to deterministic **Rule-Based Mode** if unsupported or offline.

3. **Free Local Document Processing**
   - **PDF.js** (locally bundled `pdf.worker.min.mjs`) for PDF text extraction.
   - **Tesseract.js** for screenshot/image OCR with progress updates.
   - Structured deterministic extraction with exact source excerpts, `"Not specified"` for missing fields, exact duplicate detection, and revised-notice field diffing.

4. **Centralized Deterministic Eligibility & 9-Status Application Tracking**
   - Exact canonical branch-alias matching (fixed legacy `b === 'CSE'` and empty-branch bugs).
   - CGPA, numeric `maxActiveBacklogs`, graduation-year evaluation, and `needs_verification` status when criteria are missing.
   - 9 explicit application statuses (`Saved`, `Application Opened`, `Awaiting Confirmation`, `Applied`, `Assessment Scheduled`, `Interview`, `Selected`, `Rejected`, `Withdrawn`) with portal clicks recorded as `Application Opened` until explicitly confirmed by the student.

5. **Adaptive Preparation, Resume Matching & Rejection Recovery**
   - Study-hour-capped preparation plans prioritizing weak required topics, updated after every completed MCQ quiz.
   - Deadline replanning (`5d → 1d` NovaTech demo) preserving completed tasks and deferring lower-priority items.
   - Local resume matching (PDF.js/text, explicit consent gate, internal estimate disclaimer, non-fabricated bullet guidance, exportable approved changes).
   - Evidence-based rejection recovery strictly separating confirmed feedback from possible explanations.

6. **Local Database, Calendar & Notifications**
   - **IndexedDB via Dexie.js** (`src/db/nexoraDb.ts`) with safe one-time migration from existing `localStorage`.
   - Interactive monthly **Local Calendar** (`LocalCalendarPanel.tsx`), RFC 5545 `.ics` export, **Browser Notification API** (active while the tab is open), and automatic overdue task/deadline detection on app open.

---

## Pre-Hackathon Work vs. Hackathon Additions

### Developed Before This Hackathon (Original Attribution Preserved)
Original repository: [`jethalalmehta/team-39-ideathon-2.0`](https://github.com/jethalalmehta/team-39-ideathon-2.0) (Team 39, LLOYD Ideathon 2.0):
- Initial React + TypeScript + Vite + Tailwind CSS project setup and navigation shell.
- Company directory, Opportunity feed/cards/modal, Onboarding modal, and Student profile modal.
- 14-topic MCQ practice bank and Resume Grill drill engine.
- Initial `ProgressPage`, `WhyThisCompany`, `TodaysPlacement`, and `localStorage` persistence.

### Added / Upgraded During Cosmicraft Labs AI Agent Hackathon 2026
- **Bug Fixes & Type Safety:** Fixed `b === 'CSE'` / empty-branch bugs in `src/utils/eligibility.ts`, upgraded application tracking to 9 statuses with `(company + role)` deduplication, replaced hardcoded streak/rejection-bar/gap defaults, and fixed 10 pre-existing TypeScript errors (`tsc --noEmit` now passes cleanly).
- **Zero-Key Local AI & Document Stack:** Added `@huggingface/transformers` Web Worker, `pdfjs-dist` local worker extraction, `tesseract.js` OCR, and `dexie` IndexedDB storage with safe `localStorage` migration.
- **Autonomous Local Agent & Features:** Built `localOrchestrator.ts`, `CommandCenter.tsx`, `OpportunityScanner.tsx`, `LocalCalendarPanel.tsx`, `ResumeIntelligencePanel.tsx`, `RejectionRecoveryPanel.tsx`, `noticeParser.ts`, `adaptivePlanner.ts`, `calendarIcs.ts`, `resumeAnalyzer.ts`, `rejectionAnalyzer.ts`, `notifications.ts`, and NovaTech Circular 1 → Circular 2 → Duplicate demo flow.
- **Minimalist SaaS UI Redesign:** Restrained `#F8F9FC` / `#FFFFFF` / `#E8EAF0` / `#6D4AFF` palette, Inter typography, slim navbar with **More** menu, calm spacious hero, input-first Command Center, progressive disclosure panels, and fixed dropdown/modal stacking contexts.
- **Testing & Optional Server Reference:** Added 20 Vitest unit tests (`src/utils/__tests__/core.test.ts`). Optional legacy `api/`, `server/`, and `supabase/schema.sql` files are retained from the earlier architecture pass but are **not required** for local execution or Vercel static deployment.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide React
- **Local AI:** `@huggingface/transformers` v4 (Web Worker, WebGPU / WASM CPU fallback)
- **Local Document Processing:** `pdfjs-dist` v6, `tesseract.js` v7
- **Local Database:** `dexie` v4 (IndexedDB) + `localStorage` safe migration
- **Validation & Testing:** Zod, Vitest v5

## Deploy to Vercel (Zero Environment Variables)

1. Connect this repository/branch to Vercel.
2. Build Command: `npm run build` · Output Directory: `dist`.
3. `vercel.json` serves the static SPA — **no secret environment variables required**.

## Limitations & Transparency

- On-device LLM inference runs only after clicking **Load Local AI** and downloading quantized model weights (~100–350 MB, cached locally). Without a downloaded model, Nexora runs honestly in **Rule-Based Mode**.
- Browser notifications fire only while the app tab is open (no background push server).
- The `dist/` bundle includes the optional ONNX WASM runtime (`~26.8 MB` raw / `~6.7 MB` gzipped) for offline CPU fallback.
- Automated verification covers TypeScript, 20 unit tests, production build, and live browser QA; live Hugging Face model weight downloads and real screenshot OCR accuracy should be spot-checked interactively in your target browser.

See [`ARCHITECTURE.md`](./ARCHITECTURE.md), [`DEMO_SCRIPT.md`](./DEMO_SCRIPT.md), [`SETUP.md`](./SETUP.md), [`TESTING.md`](./TESTING.md), and [`HACKATHON_CHANGES.md`](./HACKATHON_CHANGES.md) for additional details.
