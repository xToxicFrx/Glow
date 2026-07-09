-- ============================================================================
-- Glow v1 — initial schema
-- ============================================================================
-- DATA MODEL NOTE (v1.1 pivot, see docs/PROPOSAL.md "Amendment: numeric
-- tracking + insights"): the original v1 spec structurally forbade calorie,
-- weight, BMI, and numeric food/body-metric columns. That guardrail was a
-- deliberate, explicit product decision by the app's single user, and was
-- just as deliberately reversed to enable pattern-based insights and
-- AI-generated plans (nutrition_logs, body_metrics, fitness_sets below).
-- The still-standing rule from §11 that DOES carry over: no dark patterns —
-- these numbers are surfaced as neutral trends, never color-coded judgment
-- or punitive copy.
--
-- SECURITY MODEL (spec §9, §11):
--   Every table: user_id → auth.users ON DELETE CASCADE, RLS enabled, and a
--   single owner-only policy (user_id = auth.uid()) covering select / insert /
--   update / delete, granted to `authenticated` only — anon gets nothing.
--   Photos live in ONE private bucket with per-user path enforcement; access
--   is via signed URLs only.
--
-- NOTE: gen_random_uuid() is built into Postgres 13+ (Supabase runs newer),
-- so no extension is required.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- updated_at maintenance
-- ----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;


-- ----------------------------------------------------------------------------
-- user_settings — onboarding state + small per-user preferences
-- ----------------------------------------------------------------------------
-- settings jsonb examples: {"style_fit_daily": true}
-- Keeps tiny prefs out of dedicated columns; onboarded_at doubles as the
-- "has completed first-launch onboarding" flag (spec §7.1).
-- height_cm is a real column (not tucked into settings jsonb): it's a stable
-- profile attribute other tables' derived values (BMI) depend on, so it
-- deserves a typed, validated column rather than a loose preference blob.

create table public.user_settings (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  settings    jsonb not null default '{}'::jsonb,
  height_cm   numeric(5,1) check (height_cm is null or height_cm between 50 and 260),
  onboarded_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);


-- ----------------------------------------------------------------------------
-- daily_logs — one row per user × day × module holding checklist state
-- ----------------------------------------------------------------------------
-- In v1 only 'skin' and 'nutrition' write rows here; style and fitness
-- completion is derived from style_items / fitness_sessions. The check
-- constraint still admits all four modules for forward compatibility.

create table public.daily_logs (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  log_date        date not null,
  module          text not null
                  check (module in ('style', 'skin', 'fitness', 'nutrition')),
  required_items  jsonb not null default '[]'::jsonb,
  completed_items jsonb not null default '[]'::jsonb,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint daily_logs_one_per_module_day unique (user_id, log_date, module)
);

comment on column public.daily_logs.required_items is
  'Snapshot of the checklist item ids (skin_routine_steps.id / nutrition_habits.id) required on log_date, frozen at first write — so editing templates later never rewrites history.';
comment on column public.daily_logs.completed_items is
  'Subset of required_items the user has checked off (app-enforced).';

create index daily_logs_user_date_idx
  on public.daily_logs (user_id, log_date desc);


-- ----------------------------------------------------------------------------
-- style_items — polymorphic: fits, wishlist, signature pieces, sewing projects
-- ----------------------------------------------------------------------------
-- metadata by type:
--   wishlist:       {"link": text, "priority": 'low'|'medium'|'high'}
--   signature:      {"notes": text}
--   sewing_project: {"notes": text, "photos": [paths]}

create table public.style_items (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  type       text not null
             check (type in ('fit_of_day', 'wishlist', 'signature', 'sewing_project')),
  title      text,
  photo_path text,
  item_date  date,
  status     text
             check (status is null or status in ('planning', 'cutting', 'sewing', 'done')),
  metadata   jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint style_fit_needs_date   check (type <> 'fit_of_day' or item_date is not null),
  constraint style_fit_needs_photo  check (type <> 'fit_of_day' or photo_path is not null),
  constraint style_status_only_sewing check (status is null or type = 'sewing_project')
);

comment on column public.style_items.photo_path is
  'Object path inside the private glow-photos bucket ({user_id}/…). Never a URL — the bucket is private and signed URLs expire; sign at read time.';
comment on column public.style_items.item_date is
  'The day this item belongs to (required for fit_of_day; supports backdating last night''s fit).';

create index style_items_user_type_idx
  on public.style_items (user_id, type, item_date desc, created_at desc);

-- "Fit of the day" is singular: re-shooting replaces, enforced structurally.
create unique index style_one_fit_per_day_idx
  on public.style_items (user_id, item_date)
  where (type = 'fit_of_day');


-- ----------------------------------------------------------------------------
-- skin_routine_steps — ordered AM/PM routine templates (one row per step)
-- ----------------------------------------------------------------------------
-- Deactivate (active = false) instead of deleting: past daily_logs reference
-- step ids in required_items/completed_items and must stay resolvable.

create table public.skin_routine_steps (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  time_of_day text not null check (time_of_day in ('AM', 'PM')),
  step_name   text not null,
  step_order  int not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index skin_routine_steps_user_idx
  on public.skin_routine_steps (user_id, time_of_day, step_order);


-- ----------------------------------------------------------------------------
-- skin_products — product log (spec §7.3)
-- ----------------------------------------------------------------------------

create table public.skin_products (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  name       text not null,
  category   text
             check (category is null or category in ('cleanser', 'moisturizer', 'spf', 'other')),
  started_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index skin_products_user_idx
  on public.skin_products (user_id, started_on desc);


-- ----------------------------------------------------------------------------
-- fitness_sessions — manual training log (spec §7.4)
-- ----------------------------------------------------------------------------

create table public.fitness_sessions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  session_date     date not null,
  activity_type    text,
  duration_minutes int
                   check (duration_minutes is null or duration_minutes between 1 and 1440),
  mobility_done    boolean not null default false,
  notes            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

comment on column public.fitness_sessions.duration_minutes is
  'Session length — a training-log field explicitly allowed by spec §7.4; not a body metric.';
comment on column public.fitness_sessions.mobility_done is
  'Post-session mobility/stretch checkbox, tied per session (spec §7.4) — you may train twice a day.';

create index fitness_sessions_user_date_idx
  on public.fitness_sessions (user_id, session_date desc);


-- ----------------------------------------------------------------------------
-- fitness_goals — calisthenics/skill progressions (spec §7.4)
-- ----------------------------------------------------------------------------

create table public.fitness_goals (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  skill_name       text not null,
  total_stages     int not null check (total_stages between 1 and 50),
  current_stage    int not null default 1,
  stages           jsonb not null default '[]'::jsonb,
  achieved_at      timestamptz,
  -- When the current_stage last changed — powers the adaptive "ready for the
  -- next stage?" nudge (lib/adaptivePlan.ts). Set by the app on every advance,
  -- not a trigger, so it tracks stage changes specifically (not any row edit).
  stage_started_at timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint fitness_goal_stage_in_range
    check (current_stage between 1 and total_stages)
);

comment on column public.fitness_goals.stages is
  'Ordered array of {"name": text, "notes": text} — one entry per stage; array index i is stage i+1. Length = total_stages is app-enforced.';

create index fitness_goals_user_idx
  on public.fitness_goals (user_id, created_at desc);


-- ----------------------------------------------------------------------------
-- fitness_sets — per-exercise reps/weight within a session (v1.1 pivot)
-- ----------------------------------------------------------------------------
-- user_id is denormalized from the parent session (not just derivable via
-- join) so RLS stays a plain owner-only check, consistent with every other
-- table — no join-based policy needed.

create table public.fitness_sets (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  session_id    uuid not null references public.fitness_sessions (id) on delete cascade,
  exercise_name text not null,
  set_order     int not null default 0,
  reps          int check (reps is null or reps between 0 and 1000),
  weight_kg     numeric(6,2) check (weight_kg is null or weight_kg between 0 and 1000),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index fitness_sets_session_idx
  on public.fitness_sets (session_id, set_order);
create index fitness_sets_user_exercise_idx
  on public.fitness_sets (user_id, exercise_name, created_at desc);


-- ----------------------------------------------------------------------------
-- nutrition_habits — checkbox definitions (habits) — see also nutrition_logs
-- ----------------------------------------------------------------------------

create table public.nutrition_habits (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  habit_name text not null,
  sort_order int not null default 0,
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.nutrition_habits is
  'Boolean habit checkboxes — the original v1 checklist layer. Coexists with nutrition_logs (numeric calorie/macro entries) added in the v1.1 pivot; habits are still useful as daily yes/no behaviors independent of the numbers.';

create index nutrition_habits_user_idx
  on public.nutrition_habits (user_id, active, sort_order);


-- ----------------------------------------------------------------------------
-- nutrition_logs — daily calorie/macro entry (v1.1 pivot)
-- ----------------------------------------------------------------------------
-- One row per user × day, daily totals (not per-meal — the simplest useful
-- shape; per-meal breakdown can be layered on later without a migration
-- since this is additive). All fields optional: log whatever you tracked.

create table public.nutrition_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  log_date   date not null,
  calories   int check (calories is null or calories between 0 and 20000),
  protein_g  int check (protein_g is null or protein_g between 0 and 2000),
  carbs_g    int check (carbs_g is null or carbs_g between 0 and 3000),
  fat_g      int check (fat_g is null or fat_g between 0 and 2000),
  notes      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint nutrition_logs_one_per_day unique (user_id, log_date)
);

create index nutrition_logs_user_date_idx
  on public.nutrition_logs (user_id, log_date desc);


-- ----------------------------------------------------------------------------
-- body_metrics — weight + measurements over time (v1.1 pivot)
-- ----------------------------------------------------------------------------
-- BMI is deliberately NOT stored here: it's fully derived from weight_kg and
-- user_settings.height_cm, and storing it risks going stale if either input
-- is edited independently. Compute it in application code (lib/health.ts).

create table public.body_metrics (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  log_date   date not null,
  weight_kg  numeric(5,2) check (weight_kg is null or weight_kg between 20 and 400),
  waist_cm   numeric(5,1) check (waist_cm is null or waist_cm between 30 and 300),
  chest_cm   numeric(5,1) check (chest_cm is null or chest_cm between 30 and 300),
  hip_cm     numeric(5,1) check (hip_cm is null or hip_cm between 30 and 300),
  notes      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint body_metrics_one_per_day unique (user_id, log_date)
);

create index body_metrics_user_date_idx
  on public.body_metrics (user_id, log_date desc);


-- ----------------------------------------------------------------------------
-- daily_reads — cached daily self-analysis, one row per user × day (v1.1)
-- ----------------------------------------------------------------------------
-- content is generated from the user's OWN recent logged data (see
-- modules/insights/dailySnapshot.ts) via the OpenAI API and cached here so
-- a given day's read is stable and costs one generation, not one per visit.
-- data_signature is a cheap hash of the snapshot the read was built from, so a
-- manual refresh can skip regeneration when nothing material has changed.
-- Still-standing §11 guardrail: the read is a neutral observation plus at most
-- one optional, non-prescriptive suggestion — never a score, grade, or numeric
-- target. Safe to truncate: it is a cache, always regenerable from the logs.

create table public.daily_reads (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  read_date      date not null,
  content        jsonb not null,
  data_signature text not null default '',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint daily_reads_one_per_day unique (user_id, read_date)
);

comment on table public.daily_reads is
  'Cache of the AI daily read; rebuilt on demand from the user''s own logs. Never source of truth — safe to truncate and regenerate.';

create index daily_reads_user_date_idx
  on public.daily_reads (user_id, read_date desc);


-- ----------------------------------------------------------------------------
-- streaks — denormalized cache, one row per user × module
-- ----------------------------------------------------------------------------
-- Always recomputable from daily_logs + fitness_sessions + style_items
-- (lib/streaks.ts owns the satisfaction rules). Never source of truth.
-- 'overall' = the §7.1 combined streak.

create table public.streaks (
  user_id             uuid not null references auth.users (id) on delete cascade,
  module              text not null
                      check (module in ('style', 'skin', 'fitness', 'nutrition', 'overall')),
  current_count       int not null default 0 check (current_count >= 0),
  longest_count       int not null default 0 check (longest_count >= 0),
  last_completed_date date,
  updated_at          timestamptz not null default now(),
  primary key (user_id, module)
);

comment on table public.streaks is
  'Cache of streak state; rebuilt idempotently by the app after any relevant write. Safe to truncate and recompute.';


-- ----------------------------------------------------------------------------
-- updated_at triggers
-- ----------------------------------------------------------------------------

create trigger set_updated_at before update on public.user_settings
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.daily_logs
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.style_items
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.skin_routine_steps
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.skin_products
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.fitness_sessions
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.fitness_goals
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.fitness_sets
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.nutrition_habits
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.nutrition_logs
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.body_metrics
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.daily_reads
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.streaks
  for each row execute function public.set_updated_at();


-- ----------------------------------------------------------------------------
-- Row Level Security — every table, owner-only, from the first migration
-- ----------------------------------------------------------------------------
-- (select auth.uid()) rather than bare auth.uid(): Postgres caches it as an
-- InitPlan instead of re-evaluating per row — Supabase's recommended pattern.

alter table public.user_settings      enable row level security;
alter table public.daily_logs         enable row level security;
alter table public.style_items        enable row level security;
alter table public.skin_routine_steps enable row level security;
alter table public.skin_products      enable row level security;
alter table public.fitness_sessions   enable row level security;
alter table public.fitness_goals      enable row level security;
alter table public.fitness_sets       enable row level security;
alter table public.nutrition_habits   enable row level security;
alter table public.nutrition_logs     enable row level security;
alter table public.body_metrics       enable row level security;
alter table public.daily_reads        enable row level security;
alter table public.streaks            enable row level security;

create policy user_settings_owner on public.user_settings
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy daily_logs_owner on public.daily_logs
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy style_items_owner on public.style_items
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy skin_routine_steps_owner on public.skin_routine_steps
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy skin_products_owner on public.skin_products
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy fitness_sessions_owner on public.fitness_sessions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy fitness_goals_owner on public.fitness_goals
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy fitness_sets_owner on public.fitness_sets
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy nutrition_habits_owner on public.nutrition_habits
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy nutrition_logs_owner on public.nutrition_logs
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy body_metrics_owner on public.body_metrics
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy daily_reads_owner on public.daily_reads
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy streaks_owner on public.streaks
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));


-- ----------------------------------------------------------------------------
-- Storage — ONE private bucket; per-user path enforcement; signed URLs only
-- ----------------------------------------------------------------------------
-- Object path convention: {user_id}/style/fits/2026-07-07.jpg etc.
-- The first path segment must equal the caller's uid.
-- (If your hosted project rejects creating policies on storage.objects from
-- a migration, recreate these four policies verbatim in Dashboard → Storage
-- → Policies — the bucket insert below still applies.)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'glow-photos',
  'glow-photos',
  false,
  10485760, -- 10 MB per object
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do nothing;

create policy glow_photos_select_own on storage.objects
  for select to authenticated
  using (
    bucket_id = 'glow-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy glow_photos_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'glow-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy glow_photos_update_own on storage.objects
  for update to authenticated
  using (
    bucket_id = 'glow-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'glow-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy glow_photos_delete_own on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'glow-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ============================================================================
-- No seed data here on purpose: default skincare steps and nutrition habits
-- are per-user rows, created by the app during first-launch onboarding
-- (spec §7.1), not by a migration that runs before any user exists.
-- ============================================================================
