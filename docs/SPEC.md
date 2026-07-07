# GLOW — Product & Engineering Spec (v1)

> Verbatim product spec as provided. See [PROPOSAL.md](./PROPOSAL.md) for the
> architecture proposal, schema decisions, and flagged ambiguities (spec §14).

## 1. Vision
Glow is a single daily habit and progress companion across four areas of a
"glow up": Style, Skincare, Fitness, and Nutrition. The core belief:
consistency in small daily habits compounds into visible change over a
summer/season. It is NOT a diet app, NOT a body-metrics app, and NOT a
social app. It is a private, personal operating system for daily
self-improvement habits.

## 2. Target User & Usage Context
- Primary user: one person (me), highly active (multiple sports/training
  per week), building this as a genuinely useful daily tool — not a demo.
- Used daily, likely twice a day (morning check-in, evening wrap-up).
- Must feel fast: opening the app and logging today's habits should take
  under 30 seconds.
- Architecture must support additional users later without restructuring
  (every table user-scoped, auth from day one), even though v1 ships with
  a single real user.

## 3. Platforms
- Web app: Next.js 14 (App Router, TypeScript), deployed on Vercel.
- Mobile: same codebase wrapped with Capacitor for iOS and Android.
- Mobile-first responsive design — assume the primary device is a phone;
  web is a secondary/desktop convenience view.

## 4. Information Architecture
Bottom tab navigation (mobile) / left rail (web, if a desktop layout is
built later):
1. Today (dashboard/home)
2. Style
3. Skin
4. Fitness
5. Nutrition
A separate, non-tab Settings/Profile screen reachable from Today.

## 5. Tech Stack & Project Setup
- Next.js 14, App Router, TypeScript strict mode
- Supabase: Auth, Postgres, Storage (for photos)
- Tailwind CSS (no component library unless it clearly saves real time)
- Capacitor for iOS/Android builds
- State: React Server Components for data fetching where possible;
  Zustand for client-side interactive state (e.g. daily checklist
  optimistic updates before syncing)
- Env vars: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY (server-only)
- Propose a clean folder structure before writing code (e.g. /app,
  /components, /lib/supabase, /lib/types, /modules/style, /modules/skin,
  /modules/fitness, /modules/nutrition)

## 6. Design System
Apply my existing CLAUDE.md design skill files:
- DESIGN_VARIANCE 8, MOTION_INTENSITY 6, VISUAL_DENSITY 4
- Apple-native / iOS dark-mode aesthetic as the default (and only) theme
  for v1
- Real system-style color tokens (not generic Tailwind slate/gray defaults)
- Hairline dividers (1px, low-opacity), not heavy borders or drop shadows
- Spring-based easing for all transitions and micro-interactions
- Typography: no Inter. Pick a distinctive but legible system-adjacent
  font pairing; define a clear type scale (display, title, body, caption)
- No h-screen, no generic templated SaaS dashboard look — this should
  feel like a native iOS app someone actually designed, not a scaffolded
  admin panel
- Respect safe areas / notch on mobile via Capacitor

## 7. Feature Specification

### 7.1 Today (Dashboard)
- Single scrollable checklist combining today's items from all 4 modules
  (e.g. "AM skincare routine", "Log today's fit", "Stretch after
  training", "Hydration check-in")
- Current streak count per module + one overall combined streak
- Compact weekly view: 7-day strip showing completion per module (dots
  or bars, not numbers/percentages)
- Empty state for first-ever launch: short onboarding letting the user
  pick which routine items exist per module (see 7.2–7.5)

### 7.2 Style Module
- "Fit of the day": quick photo capture/upload, stored privately,
  tagged with date
- Timeline/grid view of past fits (private, chronological)
- Wishlist list: item name, optional link/photo, priority
- Signature-piece tracker: a short curated list of "defining pieces"
- Sewing project tracker: name, status (planning / cutting / sewing /
  done), optional notes/photos

### 7.3 Skincare Module
- Editable routine templates for AM and PM (ordered list of steps, e.g.
  cleanser → moisturizer → SPF)
- Daily checklist derived from the active routine
- Per-routine streak (separate AM/PM or combined — pick one, be
  consistent)
- Product log: name, category (cleanser/moisturizer/SPF/other), date
  started

### 7.4 Fitness Module
- Manual session log: activity type (free text or short preset list),
  duration, optional note
- Calisthenics/skill goals: name, ordered stages (e.g. "Muscle-up:
  stage 2 of 4"), current stage, notes per stage
- Post-session mobility/stretch checkbox tied to that day's session(s)
- No numeric performance targets required beyond what the user enters
  manually — this is a log, not a coaching engine

### 7.5 Nutrition Module — HARD CONSTRAINT, READ CAREFULLY
- Habit checkboxes ONLY: e.g. "protein at each meal", "hydrated today",
  "ate before training", "ate a fruit/vegetable today"
- The user can customize which habit checkboxes exist, but the data
  model and UI must make it structurally impossible to log calories,
  weight, BMI, or any numeric body/food metric in v1. Do not add these
  fields even as optional/hidden — leave them out of the schema entirely.
- This is a deliberate, non-negotiable product decision, not a missing
  feature to fill in later.

### 7.6 Settings / Profile
- Auth (sign in/out, session management via Supabase)
- Manage routine templates per module (edit the checklist items
  themselves)
- Data export (simple JSON download of the user's own data) — good
  practice for something meant to scale to other users later
- Delete account / clear data option

## 8. Data Model (Supabase / Postgres — sketch, refine as needed)

```sql
-- all tables include user_id uuid references auth.users, RLS enabled,
-- policy: users can only select/insert/update/delete their own rows

daily_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users,
  log_date date not null,
  module text not null, -- 'style' | 'skin' | 'fitness' | 'nutrition'
  completed_items jsonb not null default '[]',
  created_at timestamptz default now()
)

style_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users,
  type text not null, -- 'fit_of_day' | 'wishlist' | 'signature' | 'sewing_project'
  photo_url text,
  title text,
  status text,
  metadata jsonb,
  created_at timestamptz default now()
)

skin_routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users,
  time_of_day text not null, -- 'AM' | 'PM'
  step_name text not null,
  step_order int not null
)

skin_products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users,
  name text not null,
  category text,
  started_on date
)

fitness_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users,
  session_date date not null,
  activity_type text,
  duration_minutes int,
  notes text
)

fitness_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users,
  skill_name text not null,
  current_stage int not null default 1,
  total_stages int not null,
  stage_notes jsonb
)

nutrition_habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users,
  habit_name text not null,
  active boolean default true
)

streaks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users,
  module text not null,
  current_count int not null default 0,
  longest_count int not null default 0,
  last_completed_date date
)
```

Enable Row Level Security on every table above; policy pattern:
`user_id = auth.uid()` for select/insert/update/delete.

## 9. Auth & Security
- Supabase Auth (email/password or magic link — propose the simpler
  option for a single-user MVP, but keep the auth UI generic/multi-user
  ready)
- All photo storage in a private Supabase Storage bucket, signed URLs
  only, never a public bucket
- Server-side Supabase client for anything touching the service role
  key; never expose it client-side

## 10. Motion & Interaction Details
- Checklist item completion: spring-based checkmark animation, subtle
  haptic feedback on native (Capacitor Haptics plugin) when an item is
  checked off
- Streak increment: small celebratory micro-animation, not intrusive
- Screen transitions: native-feeling slide/push transitions matching
  iOS conventions, not default browser navigation feel

## 11. Non-Negotiable Guardrails (do not deviate)
- No calorie counting, no weight tracking, no BMI, anywhere in schema
  or UI
- No public/social feed of photos in v1
- No dark patterns (streak-shaming copy, guilt-based notifications) —
  reminders should be neutral/encouraging, never punitive
- Every table user-scoped with RLS from the first migration

## 12. Suggested Build Phases
1. Project setup, Supabase project + auth + RLS skeleton, empty tab
   navigation shell
2. Today dashboard with static/mock data to lock the design direction
3. CRUD for each of the 4 modules, wired to Supabase
4. Streak logic + weekly overview on Today
5. Capacitor wrap, mobile polish, haptics, notifications (optional)
6. (Future, not v1) Freemium/Stripe scaffolding if this ever opens to
   other users

## 13. Definition of Done for v1
- All 4 modules have working create/read/update/delete for their core
  entities
- Today dashboard accurately reflects daily completion + streaks
- Works on both a deployed web URL and a Capacitor-built iOS test build
- No calorie/weight/BMI fields exist anywhere in the codebase or database

## 14. Before You Start Coding
Propose the folder structure and the full Supabase schema/migration
first, and flag any part of this spec that seems ambiguous or that you'd
design differently — then wait for a go-ahead before generating
component code.
