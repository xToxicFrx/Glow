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

**Proposal stage — pre-code.** Per [spec §14](docs/SPEC.md), the architecture
is proposed first and component code waits for a go-ahead.

| Artifact | |
|---|---|
| [`docs/SPEC.md`](docs/SPEC.md) | The v1 product & engineering spec (source of truth) |
| [`docs/PROPOSAL.md`](docs/PROPOSAL.md) | Folder structure, schema decisions, streak semantics, flagged ambiguities |
| [`supabase/migrations/`](supabase/migrations/) | Full initial schema — validated on Postgres 16 (RLS isolation, constraints, cascade) |
