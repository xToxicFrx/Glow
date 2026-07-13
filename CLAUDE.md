# Glow Tracker

All-in-one habit and progress tracker for Style, Skincare, Fitness, and Nutrition. Personal MVP, built multi-user-ready from day one (every table user-scoped via Supabase Auth + RLS).

## Stack
- Next.js 14 (App Router, TypeScript)
- Supabase (Auth, Postgres, Storage)
- Tailwind CSS
- Capacitor (iOS/Android)
- Deployed on Vercel

## Commands
- `npm run dev` — local dev server
- `npm run build` — production build
- `npm run lint` — run before committing
- `npm test` — unit tests (vitest; streak/date logic)

## Architecture
- `/app` — routes (App Router)
- `/components` — shared UI components, incl. `/components/charts` (dataviz-skill-compliant Line/Weekday charts)
- `/lib/supabase` — Supabase client setup (browser + server clients)
- `/lib/insights.ts`, `/lib/health.ts` — pure computation for the Insights page (weekday patterns, trends, BMI)
- `/lib/dailyRead.ts` — pure types + guardrail helpers for the AI daily read (snapshot signature hash, nutrition no-numbers backstop)
- `/lib/adaptivePlan.ts` — pure signal for the "living" plan: when to *ask* if a fitness skill stage is ready to advance (days on stage + recent training consistency; never auto-advances)
- `/lib/reminders.ts` — device-only (Capacitor) evening local notification; web no-op. Preference stored in `user_settings.settings.reminder_evening`, scheduled from `/settings/daily`
- `/modules/style` — fit-of-the-day, wishlist, sewing project tracker
- `/modules/skin` — AM/PM routines + streaks
- `/modules/fitness` — session log, calisthenics skill goals, per-exercise sets (reps/weight); skill goals carry an adaptive, optional "ready for the next stage?" nudge (`lib/adaptivePlan.ts`) with a one-tap Advance — user-confirmed, never automatic
- `/modules/nutrition` — habit checkboxes + the **food diary** (v1.3, YAZIO-class): per-meal entries (`nutrition_entries`) with Open Food Facts search + barcode lookup (`/api/nutrition/food-search`, `/api/nutrition/food-barcode`), custom foods (`custom_foods`), recents for one-tap re-logging, AI free-text estimates (draft-only), and a calorie ring + macro bars against **user-entered** goals (`user_settings.settings.nutrition_goals` — the app never computes a target). Pure logic in `/lib/nutritionDiary.ts` (unit-tested). Every entry write re-aggregates the day into `nutrition_logs`, so Insights/daily read/quick log keep working unchanged (see Data rules — the checkbox layer is not going away, numeric logging is additive)
- `/modules/body` — weight + measurements log, height (for BMI)
- `/modules/insights` — pattern/trend dashboard built only from data the user already logs; also the **daily read** (`dailySnapshot.ts` → `dailyRead.actions.ts` → `DailyReadCard.tsx`): a once-per-day, cached AI self-analysis of the user's own recent cross-module data, surfaced on Today as a neutral observation + at most one optional, non-numeric suggestion. The suggestion can carry a one-tap `apply` action (add a habit / skin step, idempotent); the card also shows live weight/calorie/lift sparklines (`dailyReadMetrics.ts`), and past reads are logged on Insights (`RecentReads.tsx`)
- `/modules/plan` — AI-generated routine/skill/habit drafts (OpenAI API via `OPENAI_API_KEY`); always a review-before-save draft, never auto-applied
- `/modules/quicklog` — the zero-effort check-in (v1.2 flagship): floating button on every tab → bottom sheet with the whole day prefilled (today's real check state, last session incl. sets, most recent calories/macros, last weight) plus voice/text AI entry (`/api/quicklog/parse`: Whisper transcription + structured parse → sheet draft, never a write). Pure logic in `/lib/quickLog.ts` (unit-tested): sections prefilled from a previous day start *excluded* and need an explicit include-tap; the AI parse is allowlist/clamp-sanitized server-side; one batch `saveQuickLog` writes everything and recomputes streaks once. Degrades cleanly without `OPENAI_API_KEY` (voice hero hides, prefilled sheet stays). Next planned area (user interview, parked): a **Hair** module in the Skin module's image — see `docs/PROPOSAL.md` "Amendment: quick log"

## Design rules (apply to every UI task)
- DESIGN_VARIANCE 8, MOTION_INTENSITY 6, VISUAL_DENSITY 4
- Apple-native / iOS dark-mode aesthetic, real system color tokens
- Spring-based easing for transitions and micro-interactions
- Hairline dividers (1px, low-opacity) — no heavy borders or drop shadows
- Never use the Inter font
- Never use `h-screen`
- Never produce a generic templated SaaS dashboard layout
- Any chart: follow the dataviz skill (form → color → validate palette → marks → interaction → accessibility pass) — see `/components/charts` for the established pattern (module colors for single-series module charts, validated blue/yellow/orange for cross-cutting multi-series trends)

## Data rules
- **v1.1 update:** the original "no calorie/weight/BMI ever" rule was a deliberate v1 decision by this app's user, and was just as deliberately reversed to enable pattern-based insights and AI-drafted plans. Numeric tracking now exists: `nutrition_logs` (daily calories/macros — coexists with the original habit-checkbox layer, doesn't replace it), `body_metrics` (weight, waist/chest/hip; height lives on `user_settings` for BMI), `fitness_sets` (reps/weight per exercise per session). See `docs/PROPOSAL.md` "Amendment: numeric tracking + insights" for the full rationale.
- **What still holds, unchanged:** every Supabase table is user-scoped with Row Level Security from the first migration; photos live in a private Storage bucket with signed URLs, never public; no social/feed feature; **no dark patterns** — the new numeric data is surfaced as neutral trends (a line, a number, a plain-language label), never color-coded judgment, health-scored, or punitive copy. This last rule is why `lib/health.ts`'s `bmiCategory()` returns "Typical range" / "Above typical range" instead of "healthy" / "overweight".
- If you're ever unsure whether a new numeric field belongs: it's fine as long as it's optional, user-entered, and displayed neutrally. What's still off the table: anything that infers or targets a number *for* the user (a prescribed calorie target, an auto-computed "ideal weight") — that crosses from logging into coaching, which §7.4's fitness log philosophy still rejects for the numeric layer too.

## Conventions
- 2-space indentation
- React Server Components for data fetching by default
- Zustand only for client-side interactive state (e.g. optimistic checklist updates)
- TypeScript strict mode, no `any` without a comment explaining why
