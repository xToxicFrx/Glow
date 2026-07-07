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

(Adjust these three if your actual package.json scripts differ.)

## Architecture
- `/app` — routes (App Router)
- `/components` — shared UI components
- `/lib/supabase` — Supabase client setup (browser + server clients)
- `/modules/style` — fit-of-the-day, wishlist, sewing project tracker
- `/modules/skin` — AM/PM routines + streaks
- `/modules/fitness` — session log + calisthenics skill goals
- `/modules/nutrition` — habit checkboxes only

## Design rules (apply to every UI task)
- DESIGN_VARIANCE 8, MOTION_INTENSITY 6, VISUAL_DENSITY 4
- Apple-native / iOS dark-mode aesthetic, real system color tokens
- Spring-based easing for transitions and micro-interactions
- Hairline dividers (1px, low-opacity) — no heavy borders or drop shadows
- Never use the Inter font
- Never use `h-screen`
- Never produce a generic templated SaaS dashboard layout

## Data rules (non-negotiable)
- Never add calorie, weight, or BMI fields anywhere in schema or UI — nutrition tracking is habit-checkboxes only
- Every Supabase table is user-scoped with Row Level Security from the first migration
- Photos live in a private Storage bucket with signed URLs — never public
- No social/feed feature in v1

## Conventions
- 2-space indentation
- React Server Components for data fetching by default
- Zustand only for client-side interactive state (e.g. optimistic checklist updates)
- TypeScript strict mode, no `any` without a comment explaining why
