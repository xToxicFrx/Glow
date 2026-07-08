# Glow

A private, personal daily companion for a four-part glow up — **Style,
Skincare, Fitness, Nutrition**. Small daily habits, tracked fast (open →
logged in under 30 seconds), compounding over a season.

Not a diet app. Not a body-metrics app. Not social. By design, the schema
and UI contain **no calories, no weight, no BMI — anywhere**.

## Stack

Next.js 14 (App Router, TypeScript strict) · Supabase (Auth, Postgres + RLS,
private Storage) · Tailwind CSS · Zustand · Capacitor (iOS/Android) · Vercel.

## Status

**All five build phases complete** (per [spec §12](docs/SPEC.md)): scaffold,
auth, tab shell, the Today dashboard, full CRUD for all four modules wired to
Supabase (fit photos in private storage, routine/habit editors, session log,
skill goals), first-launch onboarding, streak recompute from history, JSON
export, account deletion, and the Capacitor native shell (haptics, status
bar, splash, hardware back, safe areas) — see [docs/CAPACITOR.md](docs/CAPACITOR.md).

Without Supabase env vars everything runs in **preview mode** on mock data;
with a project connected, the same screens run live. What's left is
deployment (your Vercel + Supabase accounts), not code.

| Artifact | |
|---|---|
| [`docs/SPEC.md`](docs/SPEC.md) | The v1 product & engineering spec (source of truth) |
| [`docs/PROPOSAL.md`](docs/PROPOSAL.md) | Folder structure, schema decisions, streak semantics, flagged ambiguities |
| [`docs/CAPACITOR.md`](docs/CAPACITOR.md) | iOS/Android build & sync guide |
| [`supabase/migrations/`](supabase/migrations/) | Full initial schema — validated on Postgres 16 (RLS isolation, constraints, cascade) |

## Run it

```bash
npm install
npm run dev          # → http://localhost:3000
```

Without Supabase credentials the app runs in **preview mode**: no auth gate,
every screen on mock data — exactly what you want for design review. To wire
a real backend, `cp .env.example .env.local`, fill in your project's URL +
anon key, and apply `supabase/migrations/` to the project.

`node scripts/screenshots.mjs <outdir>` drives the app in headless Chromium
(iPhone viewport) and captures every screen — needs `npm i --no-save playwright`
and the production server on port 3100 (`npm run build && npm run start -- -p 3100`).
