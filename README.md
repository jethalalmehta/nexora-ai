# Nexora AI — Autonomous Placement Agent

## Live Demo
https://team-39-ideathon-2-0.vercel.app/

Open the live link directly in your browser — **no installation, no localhost server, no login, and no API keys required.**

---

## How to Use the Hosted Website

1. Visit **https://team-39-ideathon-2-0.vercel.app/**.
2. Click **Launch AI Agent** (or select **AI Agent** in the top bar).
3. To try the full autonomous demo immediately:
   - Click **Load demo profile** (loads sample student Aman: CSE, `7.8 CGPA`, `0` backlogs, `3 hrs/day`, `DSA 45%`, `DBMS 80%`, `OS 70%`, `Aptitude 60%`).
   - Click **Load NovaTech Circular 1 (+5d)** → **Scan & Run** to extract requirements, verify eligibility, identify weak areas, build a 5-day plan, and schedule a reminder.
   - Mark the first task complete, then click **Load Revised Circular 2 (Tomorrow)** → **Scan & Run** to see the **`5d → 1d` adaptive replan**, **`1 preserved · 1 deferred`**, and in-place reminder update.
   - Scan Circular 2 again to confirm **Exact Duplicate Prevented**.
4. You can also paste your own placement notice/email, upload a **PDF** (local PDF.js) or **screenshot** (local Tesseract.js OCR), explore **Opportunities**, drill 14-topic MCQs in **Practice**, check **Companies**, match your resume in **More → Resume & Prep**, and manage your **Local Calendar** (with `.ics` export) and **Progress**.

---

## Browser-Based AI, Fallback & Actual Limitations

- **Optional On-Device Local AI (`@huggingface/transformers`):** Open **Local AI & Memory** inside the AI Agent page and click **Load model** to download a quantized open-source instruction model directly into your browser (`Qwen2.5 0.5B Instruct`, ~350 MB for desktop; `SmolLM2 135M Instruct`, ~100 MB for mobile/ultra-light).
- **Caching & Hardware Acceleration:** Model weights download once, are cached locally in the browser Cache API, run inside a Web Worker so the UI stays responsive, and use **WebGPU** when supported with automatic **CPU (WASM)** fallback.
- **Honest Rule-Based Fallback:** Visitors do **not** have to download a model. Before loading a model — or on unsupported/offline devices — Nexora automatically runs **Rule-Based Mode**, where eligibility verification, notice parsing, duplicate/revision diffing, adaptive planning, resume keyword matching, rejection recovery, `.ics` export, and IndexedDB persistence all work deterministically at zero cost.
- **Real Limitations:**
  - The live site never calls paid cloud LLM APIs; optional `api/`, `server/`, and `supabase/schema.sql` files exist in the repo only as optional legacy/reference code and are **not used** by the hosted frontend.
  - Browser notifications only fire while the app tab stays open (no background push server).
  - First-time **Local AI** model download requires internet access and ~100–350 MB of browser cache storage.
  - All student data is stored privately inside the visitor's own browser (**IndexedDB via Dexie.js** with safe migration from `localStorage`).

---

## Key Features

- **Minimalist SaaS Interface:** Clean `#F8F9FC` / `#FFFFFF` / `#6D4AFF` design system with Inter typography, slim navigation bar with **More** menu, input-first AI Agent Command Center, and progressive disclosure panels.
- **Local Document Processing:** PDF text extraction (`pdfjs-dist` with locally bundled worker) and screenshot OCR (`tesseract.js`) executed entirely in-browser.
- **Centralized Deterministic Eligibility Engine:** Exact canonical branch-alias matching, CGPA & `maxActiveBacklogs` boundaries, graduation-year check, and `Needs verification` for missing criteria (unit-tested in `src/utils/__tests__/core.test.ts`).
- **9-Status Application Tracking:** `Saved`, `Application Opened`, `Awaiting Confirmation`, `Applied`, `Assessment Scheduled`, `Interview`, `Selected`, `Rejected`, `Withdrawn` — opening an external portal records `Application Opened` until explicitly confirmed by the student.
- **Adaptive Preparation & Replanning:** Study-hour-capped daily plans, live skill updates after every MCQ quiz, and automatic replanning when deadlines shift.
- **Local Calendar & Overdue Detection:** Interactive monthly calendar, RFC 5545 `.ics` export, Browser Notification API toggle, and automatic overdue alerts on open.

---

## Pre-Hackathon Work vs. Hackathon Additions

### Developed Before This Hackathon (Original Attribution Preserved)
Original repository: [`jethalalmehta/team-39-ideathon-2.0`](https://github.com/jethalalmehta/team-39-ideathon-2.0) (**Team 39, LLOYD Ideathon 2.0**):
- Initial React + TypeScript + Vite + Tailwind CSS project setup and core routes.
- Company directory, Opportunity feed/cards/modal, Onboarding modal, and Student profile modal.
- 14-topic MCQ practice bank and Resume Grill drill engine.
- Initial `ProgressPage`, `WhyThisCompany`, `TodaysPlacement`, and `localStorage` persistence.

### Added During Cosmicraft Labs AI Agent Hackathon 2026
- Fixed `b === 'CSE'` / empty-branch bugs in `src/utils/eligibility.ts` and 10 pre-existing TypeScript errors (`tsc --noEmit` clean).
- Upgraded application tracking to 9 statuses with `(company + role)` deduplication and explicit student confirmation.
- Built zero-key local-first AI stack: `@huggingface/transformers` Web Worker, `pdfjs-dist`, `tesseract.js`, `dexie` IndexedDB storage, and `localOrchestrator.ts` (Observe → Analyze → Plan → Execute → Evaluate → Replan).
- Built `CommandCenter.tsx`, `OpportunityScanner.tsx`, `LocalCalendarPanel.tsx`, `ResumeIntelligencePanel.tsx`, `RejectionRecoveryPanel.tsx`, and the NovaTech Circular 1 → Circular 2 → Duplicate demo.
- Minimalist UI redesign with calm whitespace, input-first Command Center, progressive disclosure, and 20 passing Vitest unit tests.

---

## Deployment Configuration (Vercel)

- **Framework Preset:** Vite
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Production Branch:** `main`
- **Environment Variables Required:** None

---

## Local Development (Optional)

You only need these steps if you want to modify the source code locally:

```bash
git clone https://github.com/jethalalmehta/team-39-ideathon-2.0.git
cd team-39-ideathon-2.0
npm ci
npm run dev
```

Useful verification commands:

```bash
npm run typecheck   # TypeScript compiler check
npm test            # 20 Vitest unit tests
npm run build       # Production static SPA build
```

For additional technical documentation, see [`ARCHITECTURE.md`](./ARCHITECTURE.md), [`DEMO_SCRIPT.md`](./DEMO_SCRIPT.md), [`TESTING.md`](./TESTING.md), and [`HACKATHON_CHANGES.md`](./HACKATHON_CHANGES.md).
