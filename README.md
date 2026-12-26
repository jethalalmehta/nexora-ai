<p align="center">
  <img src="./public/favicon.svg" alt="Nexora AI Logo" width="56" height="56" />
</p>

<h1 align="center">Nexora AI — Autonomous Placement Agent</h1>

<p align="center">
  <strong>Your placement journey, simplified.</strong><br/>
  An autonomous AI-powered placement assistant for students, featuring opportunity analysis, eligibility verification, adaptive preparation plans, and privacy-first local AI.
</p>

<p align="center">
  <a href="https://team-39-ideathon-2-0.vercel.app/"><strong>Live Demo</strong></a> ·
  <a href="https://github.com/jethalalmehta/nexora-ai"><strong>GitHub Repository</strong></a> ·
  <a href="./ARCHITECTURE.md">Architecture</a> ·
  <a href="./DEMO_SCRIPT.md">Demo Script</a>
</p>

---

## Live Demo

**https://team-39-ideathon-2-0.vercel.app/**

Open the website directly in any modern browser — **no installation, no localhost server, no login, and no API keys required.**

> *Domain note: The repository has been renamed to `jethalalmehta/nexora-ai`. The link above reflects the currently verified live Vercel deployment; once the Vercel project rename to `nexora-ai` is completed, `https://nexora-ai.vercel.app/` will replace it.*

---

## Problem Statement

Campus placements create severe operational friction for engineering students:
- **Fragmented Circulars:** Eligibility criteria, skills, and deadlines are buried in PDFs, emails, and WhatsApp forwards.
- **Silent Schedule Changes:** Online assessments often move earlier (e.g., 5 days away → tomorrow), leaving static study schedules outdated.
- **Eligibility Errors:** Manual checks or flawed substring matching lead to accidental disqualifications or missed drives.
- **Generic Preparation:** Fixed checklists ignore actual weak topics and daily study-hour constraints.
- **Unverified Application Status:** Clicking an external portal link is often confused with submitting an application.
- **Opaque Rejections:** Generic rejection emails rarely separate confirmed feedback from guesswork.

---

## Features

- **Input-First AI Agent Command Center:** Natural-language prompt bar with document attachment support, three focused quick actions (**Analyze Notice**, **Plan Preparation**, **Review Resume**), live intelligence status indicator, and a clean vertical activity timeline.
- **Local Notice Scanner (PDF.js + Tesseract.js OCR):** Extracts text from PDF circulars, screenshots, emails, and pasted announcements entirely inside the browser. Displays `"Not specified"` for missing fields, preserves exact source excerpts, detects exact duplicates, and highlights revised-notice changes field by field.
- **Centralized Deterministic Eligibility Engine:** Exact canonical branch-alias matching, CGPA & `maxActiveBacklogs` boundary checks, graduation-year validation, and `Needs verification` status for missing notice criteria.
- **Adaptive Preparation & Replanning:** Builds study-hour-capped plans prioritizing weakest required topics, updates skill scores after every MCQ quiz, and automatically replans when deadlines shift earlier (`5d → 1d` demo preserving completed work and deferring lower-priority tasks).
- **9-Status Application Tracking:** `Saved`, `Application Opened`, `Awaiting Confirmation`, `Applied`, `Assessment Scheduled`, `Interview`, `Selected`, `Rejected`, and `Withdrawn` with duplicate prevention and explicit student confirmation.
- **Resume Matching & Rejection Recovery:** Consent-gated local resume keyword analysis with non-fabricated bullet guidance, plus evidence-based rejection analysis separating confirmed feedback from possible explanations.
- **Local Calendar & Alerts:** Interactive monthly calendar, RFC 5545 `.ics` export, Browser Notification API toggle (active while the tab is open), and automatic overdue alerts on app open.
- **NovaTech Interactive Demo:** Built-in sample student profile (**Aman**, CSE, 7.8 CGPA, 0 backlogs, 3 hrs/day, DSA 45%, DBMS 80%, OS 70%, Aptitude 60%) and two downloadable sample circulars illustrating initial extraction, deadline revision replanning, reminder updates, and duplicate prevention.

---

## AI Agent Workflow

```mermaid
flowchart LR
  O["Observe (Profile, Notices, History, Deadlines)"] --> A["Analyze (Eligibility, Gaps, Revisions, Overdue)"]
  A --> P["Plan (Study-Hour-Capped Priorities)"]
  P --> E["Execute (Tasks, Reminders, .ics, Local Storage)"]
  E --> V["Evaluate (Quiz Results, Confirmations)"]
  V --> R["Replan (Deadline Changes & Weak Topics)"]
  R --> E
```

### Privacy-First Local AI & Fallback
- **Optional On-Device LLM (`@huggingface/transformers`):** Open **Local AI & Memory** inside the AI Agent page and click **Load model** to run a quantized open-source instruction model directly inside a Web Worker (`Qwen2.5 0.5B Instruct` ~350 MB for desktop, `SmolLM2 135M Instruct` ~100 MB for mobile).
- **Hardware Acceleration & Caching:** Uses **WebGPU** when supported with automatic **CPU (WASM)** fallback, and caches downloaded weights in the browser Cache API.
- **Honest Rule-Based Mode:** No model download is required to use Nexora AI. Before a model is loaded (or on unsupported/offline devices), the agent operates transparently in **Rule-Based Mode** with zero broken flows.
- **Local Persistence:** Student data stays inside the visitor's browser using **IndexedDB (Dexie.js)** with safe migration from existing `localStorage`.

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide React
- **Local AI:** `@huggingface/transformers` v4 (Web Worker, WebGPU / WASM CPU fallback)
- **Document Processing:** `pdfjs-dist` v6 (locally bundled worker), `tesseract.js` v7
- **Local Database:** `dexie` v4 (IndexedDB) + `localStorage` compatibility
- **Validation & Testing:** Zod, Vitest v5
- **Hosting:** Vercel (pure static SPA, zero required environment variables)

---

## Known Limitations

- First-time optional **Local AI** model download requires internet access and ~100–350 MB of browser cache storage.
- Browser notifications fire only while the app tab stays open (no background push server).
- The `dist/` bundle includes the optional ONNX Runtime WASM binary (`~26.8 MB` raw / `~6.7 MB` gzipped) for offline CPU fallback.
- Optional legacy `api/`, `server/`, and `supabase/schema.sql` files remain in the repo as reference architecture and are **not used** by the hosted zero-key frontend.
- Automated checks cover TypeScript compilation, 20 unit tests, production build, and live browser QA; live Hugging Face model weight downloads and real screenshot OCR accuracy should be spot-checked interactively in your target browser.

---

## Deployment (Vercel)

- **Framework Preset:** Vite
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Production Branch:** `main`
- **Environment Variables Required:** None

---

## Local Development (Optional)

Run locally only if you want to modify the source code:

```bash
git clone https://github.com/jethalalmehta/nexora-ai.git
cd nexora-ai
npm ci
npm run dev
```

Verification commands:

```bash
npm run typecheck   # TypeScript compiler check
npm test            # 20 Vitest unit tests
npm run build       # Production static SPA build
```

---

## Contributors & Acknowledgements

- **Foundation (Pre-Hackathon):** Originally developed as **Nexora** by **Team 39** for **LLOYD Ideathon 2.0** (previously hosted at `jethalalmehta/team-39-ideathon-2.0`; full commit history preserved).
- **Hackathon Upgrade (Cosmicraft Labs AI Agent Hackathon 2026):** Re-engineered into **Nexora AI — Autonomous Placement Agent** with eligibility & application tracking bug fixes, zero-key local AI & document processing (`@huggingface/transformers`, `pdfjs-dist`, `tesseract.js`, `dexie`), autonomous local orchestrator, NovaTech adaptive replanning demo, minimalist UI redesign, and 20 automated unit tests.
- Additional documentation: [`ARCHITECTURE.md`](./ARCHITECTURE.md) · [`DEMO_SCRIPT.md`](./DEMO_SCRIPT.md) · [`SETUP.md`](./SETUP.md) · [`TESTING.md`](./TESTING.md) · [`HACKATHON_CHANGES.md`](./HACKATHON_CHANGES.md)
