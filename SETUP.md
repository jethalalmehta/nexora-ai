# NEXORA AI — Zero-Key Setup Guide

## Zero Configuration Required

You do **not** need a `.env` file, Gemini API key, OpenAI API key, Supabase project, or Google Calendar credentials.

```bash
npm install
npm run dev
```

Visit `http://localhost:3000` — everything runs locally in your browser.

## Optional On-Device Local AI Model

1. Navigate to **AI Agent** in the top navigation bar.
2. Under **Optional On-Device LLM**, choose:
   - `Qwen2.5 0.5B Instruct` (~350 MB quantized, recommended for desktop)
   - `SmolLM2 135M Instruct` (~100 MB quantized, recommended for mobile/low-memory)
3. Click **Load Local AI**. Weights download once and are cached in your browser's Cache API.
4. Uses **WebGPU** when supported and automatically falls back to **WASM CPU**.
5. If unavailable or offline, Nexora remains 100% usable in **Rule-Based Mode**.

## Local Storage & Backup

- Data persists locally in **IndexedDB (Dexie.js)** under database `NexoraLocalDB` with safe automatic one-time migration from existing `localStorage`.
- Calendar reminders export cleanly as standard `.ics` files.

## Deploy to Vercel

1. Import this repository into Vercel.
2. Build Command: `npm run build` · Output Directory: `dist`.
3. Add **zero** environment variables.
