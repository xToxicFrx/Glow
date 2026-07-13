-- ============================================================================
-- v1.3 — nutrition diary: per-meal food entries + custom foods
-- ============================================================================
-- The YAZIO-style layer on top of the v1.1 numeric pivot, exactly the
-- "per-meal breakdown can be layered on later" the nutrition_logs comment
-- anticipated. nutrition_logs stays as the per-day totals cache — Insights,
-- the daily read, and the quick log keep reading it unchanged; entry writes
-- recompute and upsert that day's totals app-side.
--
-- Guardrail note: calorie/macro GOALS are user-entered only and live in
-- user_settings.settings.nutrition_goals (no schema change needed). The app
-- never computes a target for the user (data rules / SPEC §7.4-adjacent).

-- ----------------------------------------------------------------------------
-- nutrition_entries — one logged food per row, grouped by meal
-- ----------------------------------------------------------------------------
-- Nutrient columns hold values FOR THE LOGGED QUANTITY (not per 100 g);
-- scaling from per-100g data happens app-side (lib/nutritionDiary.ts) so an
-- entry stays a self-contained historical fact even if its source food
-- (product data, custom food) changes or disappears later.

create table public.nutrition_entries (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  log_date      date not null,
  meal          text not null check (meal in ('breakfast', 'lunch', 'dinner', 'snack')),
  food_name     text not null,
  brand         text,
  barcode       text,
  source        text not null default 'manual'
                check (source in ('search', 'barcode', 'custom', 'ai', 'manual')),
  quantity      numeric not null default 1 check (quantity > 0 and quantity <= 100000),
  unit          text not null default 'g' check (unit in ('g', 'ml', 'serving')),
  serving_grams numeric check (serving_grams is null or serving_grams > 0),
  calories      int     check (calories  is null or calories  between 0 and 20000),
  protein_g     numeric check (protein_g is null or protein_g between 0 and 2000),
  carbs_g       numeric check (carbs_g   is null or carbs_g   between 0 and 3000),
  fat_g         numeric check (fat_g     is null or fat_g     between 0 and 2000),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index nutrition_entries_user_date_idx
  on public.nutrition_entries (user_id, log_date desc);

comment on table public.nutrition_entries is
  'Per-meal food diary entries (v1.3). Self-contained: nutrients are stored for the logged quantity. Day totals are aggregated app-side into nutrition_logs after every write.';

-- ----------------------------------------------------------------------------
-- custom_foods — the user''s own reusable foods (per-100g basis)
-- ----------------------------------------------------------------------------

create table public.custom_foods (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  name           text not null,
  brand          text,
  barcode        text,
  calories_100g  int     check (calories_100g  is null or calories_100g  between 0 and 900),
  protein_100g   numeric check (protein_100g   is null or protein_100g   between 0 and 100),
  carbs_100g     numeric check (carbs_100g     is null or carbs_100g     between 0 and 100),
  fat_100g       numeric check (fat_100g       is null or fat_100g       between 0 and 100),
  serving_grams  numeric check (serving_grams  is null or serving_grams  > 0),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index custom_foods_user_idx
  on public.custom_foods (user_id, created_at desc);

comment on table public.custom_foods is
  'User-defined reusable foods on a per-100g basis (v1.3), searchable alongside Open Food Facts hits in the add-food sheet.';

-- ----------------------------------------------------------------------------
-- housekeeping: updated_at triggers + owner-only RLS (same pattern as init)
-- ----------------------------------------------------------------------------

create trigger set_updated_at before update on public.nutrition_entries
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.custom_foods
  for each row execute function public.set_updated_at();

alter table public.nutrition_entries enable row level security;
alter table public.custom_foods      enable row level security;

create policy nutrition_entries_owner on public.nutrition_entries
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy custom_foods_owner on public.custom_foods
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
