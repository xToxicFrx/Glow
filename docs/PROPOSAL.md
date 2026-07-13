# Glow v1 — Architecture Proposal (per spec §14)

**Status: approved ("go") and implemented through phase 4.** This document
is the design record the build follows — streak semantics (§3), the schema
rationale (§2) and the flagged decisions (§4) all shipped as written.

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

---

## Amendment: numeric tracking + insights (v1.1)

**Status: approved and implemented.** Logged after phases 1–5 shipped.

### Why

Once the app was actually usable, the feedback was direct: it read as a
self-service planner — you set your own items, you check them off, nothing
looks back at what you logged. The ask was for the app to *do* something with
its own data: notice patterns, and turn a stated goal into a starting
structure instead of a blank form.

That collided with two hard rules from the original spec: §7.5's "structurally
impossible to log calories, weight, BMI... by deliberate product decision,"
and §7.4's "this is a log, not a coaching engine." Both were reversed here,
deliberately and explicitly, by this app's only user — not inferred, not
defaulted. The scope of the reversal was confirmed field-by-field before any
schema change: calories/macros, body weight, BMI/measurements, and
fitness performance numbers (reps/weight) — all four, everywhere.

One rule from the original spec was **not** reversed and still governs
everything built here: §11's no-dark-patterns rule. It's why every new number
is presented as a neutral trend line or a plain-language label, never a
color-coded score, a red/green health judgment, or copy that implies you did
something wrong.

### What changed

**Schema** (`supabase/migrations/20260707090000_init.sql`, edited directly —
no live data existed yet, so this is one migration, not an additive one):

| New table/column | Holds | Design note |
|---|---|---|
| `nutrition_logs` | Daily calories/protein/carbs/fat, one row/day | Coexists with `nutrition_habits` — the checkbox layer wasn't replaced, numeric logging sits alongside it as a second, independent way to track nutrition |
| `body_metrics` | Daily weight, waist/chest/hip | One row/day, same upsert pattern as everything else in this schema |
| `user_settings.height_cm` | Height, once | A real column, not settings-jsonb — other data (BMI) derives from it, so it deserves a typed, validated field |
| `fitness_sets` | Per-exercise reps/weight, ordered within a session | Denormalizes `user_id` from the parent session so RLS stays a plain owner-only check, matching every other table |

BMI is deliberately **not stored** anywhere — it's `weight_kg / height_m²`,
computed in `lib/health.ts` from `body_metrics` + `user_settings.height_cm` at
render time, so it can never go stale relative to either input.

**Insights** (`lib/insights.ts` + `modules/insights/`): pure functions over
data the user already logs — completion rate by weekday per module, a single
neutral flag when one weekday is a real, well-sampled outlier (14-day minimum
sample, must be a genuine dip not noise — see `weekestDayFlag`), and trend
lines for weight/calories/macros/lift-performance. No new tracking burden:
insights are entirely a read over existing tables. Charts follow the dataviz
skill's method (form → validated color → marks → interaction → accessibility
pass) — see `components/charts/`. One correction the validated palette caught
in review: a line chart's y-axis must NOT be zero-based like a bar's, or a
narrow-range trend (body weight ±1–2kg) visually flatlines near one edge —
`components/charts/LineChart.tsx` scopes the domain to the data with headroom
instead.

**AI-generated plans** (`modules/plan/`): the user describes a goal in free
text, picks an area (fitness skill / skin routine / nutrition habits), and
OpenAI (`gpt-4o`, `chat.completions.parse` structured output via a Zod schema
+ `zodResponseFormat`) drafts a starting structure in the *same shapes* the app
already had — ordered skill stages, ordered routine steps, habit names. It
never touches the numeric layer: no prescribed calorie targets, no "ideal
weight," nothing that infers a number *for* the user — that would cross from
drafting structure into coaching, which stays out of scope. The nutrition
schema also can't physically accept a numeric habit even if the model
proposed one: `generatePlanDraft` filters any habit string containing a digit
before it ever reaches the client. Nothing is saved until the user reviews
the draft (reusing `EditableList` with local, not server, state) and confirms
— same "propose, then go-ahead" pattern this whole build has followed.

**Daily read** (`modules/insights/dailySnapshot.ts` +
`dailyRead.actions.ts` + `DailyReadCard.tsx`, guardrail helpers in
`lib/dailyRead.ts`): the piece that makes the app *analyze for you* rather than
just store what you enter. Once a day it assembles a compact snapshot of the
user's OWN recent cross-module data — per-module completion over the last
week/two weeks, current streaks, a weekday-slip flag, and (where logged)
nutrition frequency, a weight direction, and the most-logged lift — and asks
OpenAI (`gpt-4o`, structured output via `zodResponseFormat`) for a calm,
plain-language read:
a one-line headline, 1–3 neutral observations, and *at most one* optional,
non-prescriptive suggestion. It's surfaced on Today, generated once and cached
per day in `daily_reads` (keyed by user × date, with a snapshot signature so a
manual refresh skips a wasted API call when nothing changed), and gated by a
`hasEnoughData` check so a brand-new user with almost no history doesn't burn a
generation on manufactured filler. This is where the tone the user chose lives
— "observation + gentle suggestion," never a coach barking targets — so the
guardrails are enforced structurally, not just by prompt: the system prompt
bans scores/grades/guilt and numeric prescriptions, and
`isNutritionPrescription` is a second, code-level backstop that nulls out any
nutrition/overall suggestion that still slips a calorie/macro/weight target
through. Observations may cite the user's own logged counts ("6 of the last 7
days"); only forward-looking suggestions are screened. The read is a cache —
always regenerable from the logs, never source of truth.

The read is also *actionable and alive*: the single suggestion can carry a
one-tap `apply` action (add a boolean nutrition habit, or an AM/PM skincare
step), applied idempotently so tapping twice never duplicates — the
no-numbers rule is re-checked on the applied habit, not just the prose. Below
the observations the card shows up to three live sparklines (weight, calories,
most-logged lift) built from the user's own numbers, loaded fresh so they
reflect what's been logged since the text was written (`dailyReadMetrics.ts`).
Past reads are kept as a scannable "Recent reads" log on Insights
(`RecentReads.tsx`) — no new storage, just a read over the same `daily_reads`
rows. Both AI features run on OpenAI via one `OPENAI_API_KEY`.

**Adaptive plan** (`lib/adaptivePlan.ts`, `fitness_goals.stage_started_at`): the
skill progression stops being a static list you hand-advance. When you've been
on a stage a while (≥ 14 days from `stage_started_at`, stamped only when the
stage actually moves) *and* trained consistently (≥ 6 sessions in the last 14
days), the goal card surfaces one gentle, optional prompt — "you've been on this
stage N days and training regularly, ready to move to <next>?" — with a one-tap
Advance and an easy "Not yet". It's honest about what it knows (time on stage +
consistency, not "mastery"), never auto-advances, and prescribes no number —
consistent with §7.4's "a log, not a coach" line, which still sits under the
goals list.

### Guardrail-compliance restatement (v1.1)

- Numeric fields exist, deliberately, per the table above — this is the
  intentional reversal, not a lapse.
- Every new table: user-scoped, RLS owner-only policy, in the same migration
  as everything else — the security model in §5/§9 of this document was never
  part of what got reversed.
- No color-coded health judgment anywhere — `bmiCategory()` returns "Typical
  range" / "Above typical range," never "healthy" / "overweight." Chart
  trends are shown as lines and numbers, not red/green.
- AI-generated content is always a draft the user edits and explicitly saves
  — never auto-applied to the live routine/goals/habits.
- The daily read is the one AI surface that appears without being asked for,
  so its guardrails are the strictest: observation-first, no score/grade/guilt,
  at most one optional non-numeric suggestion, and a code-level backstop
  (`isNutritionPrescription`) on top of the prompt. It only ever reflects the
  user's own logged data back — it never sets a target.
- Both AI surfaces (plan drafts + daily read) run on **OpenAI** via a single
  `OPENAI_API_KEY` — `chat.completions.parse` with `zodResponseFormat` (model
  `gpt-4o`, swappable via a `MODEL` constant in each action). Array-length
  bounds are enforced in code, not the schema, since OpenAI strict structured
  outputs reject `minItems`/`maxItems`.

## Amendment: quick log — the zero-effort check-in (v1.2)

Decided in an interview with the app's user (July 2026). Asked what the next
expansion should carry, the answer was consistent: *everything got picked* —
deepen the modules, expand insights/AI, add a new life area, speed up daily
logging — but the scope answer was "one big feature," and the flagship pick
was the **speed-logging overhaul**, with the explicit steer that the ideal
check-in is "something where you basically don't have to do anything," and
that a **voice note would be the best input**. Full prefill was chosen over
suggestion chips; the entry point chosen was a **floating button + sheet**.

**What shipped (`/modules/quicklog`, pure core in `lib/quickLog.ts`):**

- A floating quick-log button on every tab opens a bottom sheet with the
  whole day already filled in: today's actual check state (skin AM/PM,
  nutrition habits, stretch), the last training session (activity, duration,
  sets) as a repeat-one-tap draft, the most recent calories/macros, and the
  last logged weight.
- **Prefill is a draft, not a fact.** Checks reflect what's really logged
  today; numeric sections copied from a previous day start *excluded* and
  need one explicit include-tap before they're written. A section whose row
  already exists today starts included (re-saving is an idempotent upsert).
  Nothing auto-saves — the honesty rule ("an unlogged day is neutral, never
  auto-filled") outranks convenience.
- **Voice/text AI entry** (`/api/quicklog/parse`): speak or type the day
  ("trained 40 minutes, chicken with rice, did my evening routine") →
  Whisper transcription → structured parse (same OpenAI
  `chat.completions.parse` + `zodResponseFormat` pattern as the other AI
  surfaces) → merged into the sheet as a draft. Guardrails are structural,
  not just prompted: the parse can only reference habit ids that exist
  (allowlist), every number is clamped to the same bounds the save actions
  enforce (`sanitizeParsed`, unit-tested), and the endpoint never writes —
  the user reviews and saves. Calorie/macro estimation from described food
  is *transcription help for the user's own log* (they said what they ate;
  the model drafts the numbers they'd otherwise look up) — it never outputs
  a target, goal, or suggested intake, which stays off the table per §7.4.
- One batch save action (`saveQuickLog`) writes daily_logs (preserving the
  frozen `required_items` snapshot), stretch flags, a new session + sets,
  the day's nutrition numbers, and weight — preserving notes/measurements
  the sheet doesn't edit — then recomputes streaks once.
- Works fully without `OPENAI_API_KEY`: the voice hero hides, the prefilled
  sheet remains.

Alongside it, the onboarding got the visual/motion pass the user asked for
(same steps, staggered spring entrances, a mic value-prop row on the intro).

**Parked, next in line (user's pick):** a fifth life area — **Hair** —
wash-day cycles, routines, products; to be built in the Skin module's image
when its round comes.

### Addendum: generated onboarding hero (Higgsfield)

The welcome intro got a generated backdrop: a dark dawn-glow artwork
(Higgsfield `nano_banana_pro`, 9:16, matching the app's black + `#FFD60A`
palette), referenced from Higgsfield's CDN and brought to life in code
(`GlowAmbient.tsx`) with the app's own motion vocabulary — a slow breathing
glow and drifting light particles, honoring `prefers-reduced-motion`. If the
remote artwork ever fails to load, the CSS glow layers stand alone (the
screen degrades to roughly its previous look, never broken). The intended
ambient *video* loop is plan-gated on Higgsfield's free tier (every video
model returned `job_minimum_basic_plan_required`), so `GlowAmbient` carries a
`HERO_VIDEO_URL` slot — generate the loop after a plan upgrade, drop the URL
in, and the backdrop upgrades from breathing image to real footage.

## Amendment: nutrition diary (v1.3)

Requested by the app's user in plain words: the nutrition part should work
"genau so wie YAZIO — quasi eine Kopie auf dem gleichen Niveau." Scoped in a
short interview to the diary core + food database + barcode scanner (water
and fasting trackers explicitly not picked), with one guardrail decision made
consciously: **goals stay user-entered.** YAZIO computes a calorie budget
from body data; that's exactly the "app infers a number for the user" line
the data rules draw, and when offered the deliberate rule-change (as with
v1.1), the user chose the rule-compliant variant instead.

**What shipped:**

- **Per-meal diary** (`nutrition_entries`): breakfast/lunch/dinner/snacks,
  entries store nutrients for the logged amount (self-contained history),
  inline amount editing rescales proportionally, day navigation up to a year
  back. Every write re-aggregates the day into `nutrition_logs`, which stays
  the per-day totals cache — Insights, the daily read, and the quick log
  keep reading it unchanged.
- **Food database**: Open Food Facts search + barcode lookup via two server
  routes (normalized in `lib/nutritionDiary.ts`, kJ fallback, serving-size
  parsing, junk-tolerant — unit-tested). Barcode scanning uses the
  BarcodeDetector API where available (Chrome/Android), with a manual code
  field that always works (iOS Safari has no BarcodeDetector).
- **Custom foods** (`custom_foods`, per-100g basis) and **recents** for
  one-tap re-logging; **AI estimate** for free-text meals ("Hähnchen mit
  Reis") via the same OpenAI structured-parse pattern — draft only, the
  numbers save when the user adds them, never a recommendation.
- **Ring + macro bars**: neutral progress toward the user's own goals
  (`user_settings.settings.nutrition_goals`, set in /settings/nutrition).
  No goal → the ring simply shows the total. No red/green judgment, no
  over-limit shaming — the bar caps at full, the numbers speak.
- The v1.1 manual totals card remains as the fallback until the migration
  runs (the page detects the missing tables and shows a setup card), and
  the habit checkbox layer is untouched, per the standing data rules.

Migration: `supabase/migrations/20260711140000_nutrition_diary.sql` — could
not be applied from the build session (the Supabase MCP connector is linked
to a different account than the Glow project), so it needs one manual run in
the Supabase SQL editor.
