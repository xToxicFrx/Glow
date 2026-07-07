# Glow v1 — Architecture Proposal (pre-code, per spec §14)

**Status: awaiting go-ahead.** This document + the migration in
`supabase/migrations/` are the only artifacts so far — no component code has
been generated. Everything below is a proposal with a recommendation; reply
with adjustments or "go" and phase 1 starts from this exact plan.

Contents:

1. [Folder structure](#1-folder-structure)
2. [Schema — what changed vs. the spec sketch and why](#2-schema)
3. [Streak semantics — precise rules](#3-streak-semantics)
4. [Flagged ambiguities & decisions needing your eyes](#4-flagged-decisions)
5. [Guardrail compliance statement](#5-guardrail-compliance)
6. [Key data flows](#6-key-data-flows)

---

## 1. Folder structure

```
glow/
├── app/
│   ├── layout.tsx                  # Root: font loading, color tokens, viewport-fit=cover (safe areas)
│   ├── globals.css                 # Tailwind entry + design tokens (CSS custom properties)
│   ├── (auth)/
│   │   └── login/page.tsx          # Generic multi-user-ready auth screen
│   ├── (app)/                      # Authed shell — bottom tab bar lives in this layout
│   │   ├── layout.tsx              # TabBar + iOS-style push/slide transitions
│   │   ├── today/page.tsx
│   │   ├── style/page.tsx
│   │   ├── skin/page.tsx
│   │   ├── fitness/page.tsx
│   │   ├── nutrition/page.tsx
│   │   └── settings/page.tsx       # Non-tab, reached from Today (spec §4)
│   └── api/
│       ├── export/route.ts         # Authed JSON export of the caller's own rows (§7.6)
│       └── account/delete/route.ts # Service-role only: storage prefix wipe + auth user delete
├── components/                     # Shared primitives ONLY (module-agnostic)
│   ├── ui/                         # Button, ListRow, Sheet, HairlineDivider, SegmentedControl…
│   ├── CheckItem.tsx               # Spring checkmark + haptic hook — used by every module
│   ├── WeekStrip.tsx               # 7-day per-module dot strip (§7.1)
│   ├── StreakBadge.tsx
│   ├── PhotoTile.tsx               # Signed-URL image with skeleton state
│   └── TabBar.tsx
├── modules/                        # Feature verticals — each owns its UI + data access
│   ├── today/     (components/, queries.ts)          # Cross-module dashboard assembly
│   ├── style/     (components/, actions.ts, queries.ts, types.ts)
│   ├── skin/      (components/, actions.ts, queries.ts, types.ts)
│   ├── fitness/   (components/, actions.ts, queries.ts, types.ts)
│   └── nutrition/ (components/, actions.ts, queries.ts, types.ts)
├── lib/
│   ├── supabase/
│   │   ├── client.ts               # Browser client (anon key)
│   │   ├── server.ts               # RSC / server-action client (cookie-bound)
│   │   └── admin.ts                # Service-role client — imported ONLY from app/api/account
│   ├── types/
│   │   ├── database.ts             # Generated: supabase gen types typescript
│   │   └── domain.ts               # App-level types (ChecklistItem, ModuleId, DayStatus…)
│   ├── dates.ts                    # Local-date helpers — THE day-boundary logic lives here only
│   ├── streaks.ts                  # Satisfaction rules + idempotent recompute (see §3)
│   └── haptics.ts                  # Capacitor Haptics wrapper; no-op on web
├── stores/
│   └── checklist.ts                # Zustand: optimistic today-state, syncs via server actions
├── styles/
│   ├── tokens.css                  # iOS-derived color/spacing/type tokens
│   └── fonts/                      # Self-hosted woff2 (works offline inside Capacitor shell)
├── supabase/
│   ├── config.toml
│   └── migrations/
│       └── 20260707090000_init.sql # Full v1 schema — already written, see §2
├── middleware.ts                   # Supabase session refresh + redirect unauthed → /login
├── capacitor.config.ts
└── (next.config.mjs, tailwind.config.ts, tsconfig.json — strict)
```

Rules of the structure:

- `modules/*` never import from each other. Cross-module needs (the Today
  checklist, streaks) live in `modules/today` + `lib/streaks.ts`.
- `components/` holds only module-agnostic primitives; anything
  feature-specific stays inside its module.
- Mutations go through server actions in `modules/*/actions.ts` (RSC-friendly,
  no API-route boilerplate). The two `app/api/*` routes exist because export
  is a file download and account-delete needs the service-role client.
- `lib/supabase/admin.ts` is the only file that touches
  `SUPABASE_SERVICE_ROLE_KEY`, and nothing under `app/(app)` or `components`
  may import it.

## 2. Schema

Full migration: [`supabase/migrations/20260707090000_init.sql`](../supabase/migrations/20260707090000_init.sql).
Nine tables, all user-scoped, RLS + owner-only policies from this first
migration, private storage bucket + path-scoped storage policies included.

Deviations from the §8 sketch — each is a proposal, flag any you disagree with:

| Sketch | Proposed change | Why |
|---|---|---|
| `photo_url text` | `photo_path text` | The bucket is private and signed URLs expire (§9). Store the stable storage object path; sign at read time. Storing URLs would rot. |
| `daily_logs` | + `unique (user_id, log_date, module)` | Makes writes an upsert; structurally prevents duplicate day-rows that would corrupt streaks. |
| `daily_logs` | + `required_items jsonb` snapshot | Frozen at first write each day. When you edit a routine template later, history isn't retroactively rewritten (yesterday isn't "incomplete" because you added a step today). |
| `skin_routines` | renamed `skin_routine_steps`, + `active` flag | A row is a step, not a routine. Soft-deactivate instead of delete so step ids referenced in past `completed_items` stay resolvable. |
| `style_items` | + `item_date date`, + check constraints, + partial unique index: one `fit_of_day` per day | "Fit of the day" is date-tagged (§7.2) and singular — re-shooting replaces. `item_date` also allows backdating last night's fit. Type/status value checks harden the polymorphic table. |
| `style_items` (kept single table) | — | Considered splitting into 4 tables (fits/wishlist/signature/sewing). Kept the sketch's single polymorphic table: the variant fields are light (`metadata` carries wishlist link/priority, sewing notes), and one timeline query serves the module. Revisit only if variants grow real columns. |
| `fitness_sessions` | + `mobility_done boolean` | Implements §7.4 "post-session mobility/stretch tied to that day's session(s)" — per session, not per day, since you often train twice a day. Today renders one stretch check per logged session. |
| `fitness_goals` | `stage_notes` → `stages jsonb` (`[{name, notes}]`), + `achieved_at`, + range checks | Stages have names ("tuck hold", "negatives"…), not just notes. `current_stage` is checked to stay within `1..total_stages`. |
| `nutrition_habits` | + `sort_order` | Stable checklist ordering. Still boolean-only — see §5. |
| `streaks` | surrogate `id` dropped → `primary key (user_id, module)`; module gains `'overall'` | Exactly one row per user/module is the invariant — make the PK say so. The §7.1 combined streak is stored as `module = 'overall'`. |
| — | **new** `user_settings` (user_id PK, `settings jsonb`, `onboarded_at`) | Home for onboarding state and small prefs (e.g. whether "log today's fit" is a required daily item) without schema churn per preference. |
| `references auth.users` | all FKs get `on delete cascade` | Account deletion (§7.6) becomes: wipe storage prefix, delete auth user, rows cascade. No orphan-cleanup code. |

Two structural notes:

- **`daily_logs` only ever gets rows for `skin` and `nutrition`.** Style and
  fitness completion is *derived* from real data (a fit row exists; sessions
  have `mobility_done`) rather than double-tracked in a checklist row. The
  module check constraint still allows all four values for future flexibility.
- **`streaks` is a cache, not truth.** It's always recomputable from
  `daily_logs` + `fitness_sessions` + `style_items` (§3), so a bug can never
  permanently corrupt a streak — rebuild and move on.

## 3. Streak semantics

The spec doesn't define when a day "counts". Proposed precise rules —
**this is the part most worth reading carefully**, it defines the product's
feel:

A module is **satisfied** on day D when:

| Module | Rule |
|---|---|
| Skin | Every `active` AM step **and** every `active` PM step in that day's snapshot is checked. One combined skincare streak (§7.3 asked to pick one — combined keeps "1 module = 1 streak" everywhere). |
| Nutrition | Every `active` habit in that day's snapshot is checked. |
| Style | A `fit_of_day` row exists with `item_date = D`. (Toggleable in settings; on by default.) |
| Fitness | Every session logged on D has `mobility_done = true`. **A day with zero sessions is satisfied.** |
| Overall | All four modules satisfied. |

The fitness rule is deliberate: you train multiple times a week, not seven —
a streak that dies on rest days is streak-shaming (§11) and physiologically
wrong. This streak measures the *habit* ("if you trained, you stretched"),
not training frequency. Alternative if this feels hollow: count only
training days and let rest days pass through without incrementing — say so
and I'll build that instead.

Mechanics:

- `current_count` = consecutive satisfied days ending at *yesterday*, plus
  today once today is satisfied. An in-progress today never shows a broken
  streak at 7 AM.
- Recompute is **idempotent**: after any relevant write, a server action
  walks back day-by-day from today (capped at 400 days) and rewrites
  `current/longest/last_completed_date`. Un-checking an item, backdating a
  session, or editing a fit self-heals the cache. No fragile "+1" logic.
- The 7-day WeekStrip (§7.1) is computed from the same satisfaction
  function over the last 7 days — one definition, two consumers.

## 4. Flagged decisions

Ordered by how much they'd hurt to change later. Each has a recommendation —
"go" means go with all recommendations.

1. **Capacitor × Next.js server features (the spec's one real tension, §3+§5).**
   RSC + server actions require a server; a Capacitor app is a static shell.
   You can't have both natively. **Recommendation:** the iOS/Android shell
   loads the deployed Vercel URL (`server.url` in `capacitor.config.ts`) —
   full RSC/server-action architecture preserved, Haptics/StatusBar/Camera
   plugins still work through the injected bridge. Cost: the app needs
   network to open (acceptable for v1 personal use; fine for a TestFlight
   build, §13). The alternative — static export + fully client-side Supabase
   — works offline but forfeits RSC and server actions, contradicting §5. If
   offline-at-the-gym matters to you day one, say so now: it flips the data
   layer design.
2. **Day boundary / timezone.** Streaks live and die at midnight. v1 rule:
   the client computes `log_date` from the device's local timezone; midnight
   is the rollover; all date math funnels through `lib/dates.ts`. Open
   question: should a 12:30 AM PM-routine check-in count for the previous
   day (a "3 AM boundary" like some habit apps)? **Recommendation: plain
   midnight for v1** — predictable beats clever; revisit only if it bites.
3. **Auth method (§9 asks for a proposal).** **Email/password.** Magic link
   needs SMTP/deliverability config and an inbox round-trip on every new
   device; password + Supabase's long-lived refresh tokens means you log in
   roughly once per device, ever. UI stays a generic form — multi-user ready.
4. **Fitness rest-day rule** — see §3. Recommendation: rest days satisfy.
5. **Skincare streak granularity** — combined AM+PM (one streak), per §3.
6. **One fit per day** — enforced by partial unique index; re-uploading
   replaces the photo. Drop the constraint if you want multiple fits/day.
7. **Backdating policy.** Sessions and fits are backdatable (they're logs of
   real events); habit/routine checkboxes are today-only (they're honesty
   checks — retro-checking last Tuesday's "hydrated" is self-deception).
   Recompute handles both.
8. **§6 references "my existing CLAUDE.md design skill files" — the repo is
   empty.** They aren't here. Push them (or paste them) before phase 2 and
   I'll follow them exactly; otherwise I'll derive the design system from
   §6's parameters alone (DESIGN_VARIANCE 8 / MOTION 6 / DENSITY 4, iOS
   dark tokens, hairlines, springs). Current typography candidate under
   "no Inter, system-adjacent": **Bricolage Grotesque** (display/numerals) +
   the SF system stack (`-apple-system`) for body — self-hosted, so it
   renders identically inside the Capacitor shell. Final call lands in
   phase 2 with the mock-data dashboard.
9. **Notifications (§12 phase 5, optional).** Punted past v1-core; nothing
   in the schema blocks adding reminder prefs to `user_settings` later.
   Copy will follow §11 (neutral, never punitive) whenever they land.

## 5. Guardrail compliance

Spec §7.5/§11/§13, checked against the actual migration:

- **No calorie, weight, BMI, or numeric body/food fields exist anywhere in
  the schema.** Nutrition is exactly `habit_name + sort_order + active` —
  checkbox definitions, nothing measurable. The only numeric field
  in any module is `fitness_sessions.duration_minutes`, which §7.4
  explicitly includes (session length — a training-log field, not a body
  metric). `comment on table nutrition_habits` documents the prohibition in
  the database itself so it survives me and any future contributor.
- **Every table**: `user_id` FK + RLS enabled + owner-only policy
  (`user_id = auth.uid()`) for select/insert/update/delete, in the first
  migration (§11).
- **Photos**: private bucket (`glow-photos`), object paths namespaced
  `{user_id}/…`, storage policies enforce the caller owns the first path
  segment, signed URLs only (§9). No public bucket exists.
- **No social surface**: nothing in the schema is shareable or cross-user
  readable.

## 6. Key data flows

- **Morning check-in (<30 s, §2):** Today page RSC fetches today's logs +
  streaks in one round trip → Zustand hydrates → each tap optimistically
  flips a `CheckItem` (spring + haptic) and fires a debounced server action
  upserting `daily_logs.completed_items` → action recomputes streaks →
  revalidates. Failure rolls the item back.
- **First launch:** no `user_settings.onboarded_at` → onboarding sheet
  seeds default skincare steps + nutrition habits (app code, not migration
  — seeds are per-user data), sets settings, stamps `onboarded_at`.
- **Fit of the day:** camera/upload → compress client-side → storage upload
  to `{user_id}/style/fits/{date}.jpg` → upsert `style_items` row. Grid
  reads paths, renders via short-lived signed URLs.
- **Export (§7.6):** `GET /api/export` — authed, selects the caller's rows
  from all nine tables through RLS, streams one JSON download.
- **Delete account (§7.6):** confirm phrase → `POST /api/account/delete` →
  service-role client deletes `{user_id}/*` storage objects, then the auth
  user; every row cascades.

---

*Next, on your go-ahead — phase 1 (spec §12): Next.js scaffold, Supabase
wiring, auth, tab shell. Then phase 2: the Today dashboard on mock data to
lock design direction before any CRUD.*
