# Inside Out Training

A minimal, mobile-first strength-training journal: workouts are pages of collapsible text and exercise blocks, sets can be planned as a percentage of a stored 1RM, and Train mode logs what was actually lifted without overwriting the plan. Weeks are planned on a calendar, from saved workouts or multi-week programs. Built from `Training_App_Developer_Plan_With_Visuals.docx`.

**Status:** Phase 1 (personal journal), Phase 2 (coaching: invites, templates, assignment, client review, comments), planning (a plan calendar, saved workouts, multi-week programs, coaches planning their clients' weeks), coach notes, a 1RM calculator, push notifications, RPE and cardio columns, live coaching (a coach changing anything in a client's workout while they train, both seeing changes the moment they're made) and drag-and-drop planning are built. Custom email (SMTP) and password reset are next.

## Stack

Vite + React + TypeScript · React Router · TanStack Query · Tailwind CSS v4 · Motion · vaul (bottom sheets) · sonner (toasts) · Recharts · Supabase (Postgres, Auth, row-level security) · installable PWA.

## Run it locally

Requires Node, pnpm and Docker (for the local Supabase stack).

```sh
pnpm install
pnpm db:start                # local Supabase in Docker; prints the API URL and publishable key
cp .env.example .env.local   # paste the URL + publishable key from the previous step
pnpm db:reset                # applies migrations and loads the demo data
pnpm dev                     # http://localhost:5173
```

Already set up? `pnpm db:reset` replaces everything in the local database, your own account included. To pick up new migrations and keep your data, run `pnpm exec supabase migration up --local` and then `pnpm db:types`. The demo data only loads on a reset.

Demo accounts (all use password **password123**):

| Account | What it shows |
| --- | --- |
| `demo@local.test` | A client with 8 weeks of history, this week's planned workouts, two saved workouts, and a 4-week program starting next Monday |
| `coach@local.test` | Coach Casey: four clients, two templates, an 8-week program started for Alex from next Monday, and an open invite code `JOINDEMO` |
| `alex@`, `jordan@`, `taylor@local.test` | The brief's example clients (bench 1RM 185 / 225 / 275 lb) |

Supabase Studio is at http://127.0.0.1:54323.

The local stack never sends real email: every sign-in and sign-up code, whatever the address, lands in its mail catcher, Mailpit, at http://127.0.0.1:54324. In development the code page links there.

> Use the project's own CLI (`pnpm exec supabase …` or the `db:*` scripts). The Homebrew build on this machine currently fails its code-signature check and is killed on launch.

To try it on a phone on the same Wi-Fi, run `pnpm dev --host` and set `VITE_SUPABASE_URL` to `http://<your-mac-ip>:54321`.

## Scripts

| Script | What it does |
| --- | --- |
| `pnpm dev` | Dev server |
| `pnpm build` | Typecheck + production build (with service worker) |
| `pnpm test` | Unit tests: load math, summaries, progress, insights and calendar helpers, theme tokens and contrast |
| `pnpm typecheck` / `pnpm lint` | TypeScript / oxlint |
| `pnpm db:reset` | Rebuild the local database from migrations + `supabase/seed.sql` |
| `pnpm db:test` | pgTAP tests: owner-only data, coach access and planning, notes and times, assignment, programs and saving them, notifications and coach alerts, set columns, live coaching (the client's plan lock, mid-session coach edits, skips), training totals and records, account deletion (`supabase/tests`) |
| `pnpm db:types` | Regenerate `src/lib/database.types.ts` after a migration |
| `pnpm icons` | Rebuild every logo and icon image from the trainer's logo (`assets/brand/inside-out-logo.png`): the in-app logo and its light version for dark themes, the favicons and PWA icons, the native icon and splash sources in `assets/` and the Android notification icon (`scripts/brand-assets.mjs`) |
| `pnpm manual:shots [names…]` | Retake the How to Use manual's screenshots (`src/assets/manual`) from the local app. Needs `pnpm db:start` and `pnpm dev --port 5188 --strictPort`; it rebuilds throwaway `@tour.local.test` accounts from a copy of the seed and leaves everything else in the database alone (`scripts/manual-shots`) |
| `pnpm store:shots [compose]` | Retake the App Store and Google Play images in `store-images/` from the local app in the Spruce theme: iPhone 6.9" and 6.3" screenshots, Play phone screenshots, the Play feature graphic, and the header at 5244×2950, 3840×2560 and 1920×1280. Needs the same setup as `manual:shots` and runs a live session on the tour accounts; `compose` lays the images out again from the last capture, to change captions or layout (`scripts/store-shots`) |
| `pnpm native:sync` | Production build, copied into the iOS and Android projects |
| `pnpm native:ios` / `pnpm native:android` | `native:sync`, then open the project in Xcode / Android Studio |
| `pnpm native:icons` | Regenerate the native app icons and splash screens from `assets/` (run `pnpm icons` first after changing the logo) |

## How it works

- **Weights are stored in kg** and converted to the user's unit (lb/kg) only for display, so switching units never loses precision.
- **Load math** lives in one pure module, `src/lib/load.ts`. Percentage load = max × %, rounded half-up to the user's plate increment, e.g. 225 lb × 75% → 170 lb. Typed loads are never rounded.
- **Planned vs actual:** each set has plan columns (`target_*`), frozen columns (`basis_max_kg`, `prescribed_load_kg`) and actual columns (`actual_*`). Completing a percentage set freezes the max it was based on. Updating a max later changes planned workouts but never completed ones.
- **Timed sets:** an exercise counts reps or time, chosen from its Reps column header (or its ⋯ → Reps or time). The choice lives in `workout_blocks.settings.measure` (`sec` or `min`). Time is stored in seconds (`target_seconds`, `actual_seconds`) and shown in seconds or minutes, the same way weights are stored in kg. Timed sets don't add reps or set records. Last and best show the times. Holds (plank, side plank, wall sit, dead hang, L-sit, hollow hold…) start out counting seconds, and bodyweight ones with no weight column (`holdSettings` in `src/lib/blocks.ts`). The header works in Train too, for whoever can change the plan, so a coach can switch an exercise between reps and time mid-workout.
- **Set columns:** besides reps (or time), an exercise can show a **tempo** column (`target_tempo`, plan only, free text like `31X1`), a **time** column beside the reps (`target_seconds`/`actual_seconds`, the same columns timed sets use), a **distance** column (`target_distance_m`/`actual_distance_m`, stored in meters and shown in meters, yards, kilometers or miles, like weights in kg) and an **RPE** column (`target_rpe` planned, `actual_rpe` logged, 0–10 in half steps). The **weight** column can be switched off (cardio, holds), and with it the % of max; the **% of max** alone can be switched off for accessories, which also hides the "Set 1RM" line. It's all chosen per exercise from the Reps column header or ⋯ → Columns and lives in `workout_blocks.settings` (`tempo`, `time`, `distance`, `rpe`, `load: false`, `percent: false`), read through `columnsOf` in `src/lib/blocks.ts`. Turning a column off hides it and keeps what was typed. A coach plans tempo, distance and RPE, and logs them only while the client is training (see Coaching; otherwise `protect_client_sets` refuses).
- **Cardio:** the library has a Cardio category (Run, Rower, Bike, Ski Erg…). Adding one starts the block counting minutes with a distance and no weight (`cardioSettings` in `src/lib/blocks.ts`: ergs in meters, sleds and pools in yards or meters, runs and rides in miles or kilometers, by the person's unit), so a coach plans a time, a distance or both.
- **Supersets:** consecutive exercise blocks that share `settings.group` show as one card (A1, A2…), open together in Train mode, and move as one when reordering. Pair them from an exercise's ⋯. Every copy (save, repeat, assign, programs) copies `settings`, so supersets and timed exercises come along.
- **Notes:** each exercise has a note (`workout_blocks.notes`) and each workout has one (`workouts.notes`): form cues, tempo, the session's focus. They show above the sets and at the top of the page, and a collapsed exercise with a note shows a note icon. On a workout a coach assigned, the notes are the coach's: the client reads them as "Note from Coach" and replies in the comments (`protect_coach_*_notes` refuses a client's edit). Every copy carries them.
- **1RM calculator:** Exercises → the calculator icon, or an exercise's "Estimate from a set", estimates a 1RM from weight × reps with ten formulas (`src/lib/oneRepMax.ts`), shows their average or the one you pick, and a percentage table rounded to your plates. "Save as max" records it with a note saying where it came from. Records and charts still use Epley (`estimate1RM`, mirrored in SQL as `epley_kg`).
- **Starting:** in Train, a planned workout shows **Start workout** at the bottom. Pressing it sets `status = 'in_progress'` and `started_at`, and the clock runs from then; until it's pressed the set checks are dimmed and tapping one points to Start (`promptStart`), while the weight and rep fields stay editable. Home's Start workout opens the page in Train (`location.state.mode`).
- **Session RPE:** the finish screen asks how hard the workout was, 1–10 (`workouts.rpe`). You can change it from the finished workout's summary, and History shows it. It's part of the trainee's log, so a coach can see it but not set it.
- **Saving:** every edit updates the screen immediately and saves in the background. Text autosaves 500 ms after you stop typing. Deleting a block or set shows an Undo toast.
- **Offline and refused edits:** workout edits (and new workouts and exercises) wait in a line on the device, in localStorage or the apps' native storage, until the server has them (`src/lib/outbox.ts`; what each edit writes and shows is in `src/data/workoutOps.ts`). They go in order, survive a closed app, and are laid over every refetch (`withUnsaved`), so nothing typed disappears. With no connection the line stops and retries. An edit the database turns down stays, along with those that build on it, while the rest go ahead. Only a rule (a client started the workout, say) or a deleted workout drops one, with a message. An edit must be safe to send twice, since an answer can get lost. Other changes (maxes, programs, comments, settings) aren't kept this way.
- **Security:** row-level security restricts every table to its owner. Child rows take their owner from their parent inside the database, so they can't be planted in someone else's workout.

## Design system

The look is "liquid glass" over Spruce by default, a dark theme in the logo's teal-navy with its sage as the accent (Linen is its light counterpart, for System in light mode). Everything is driven by CSS custom properties in `src/styles/`, imported in order by `src/index.css`:

| File | What's in it |
| --- | --- |
| `tokens.css` | Type ramp (`text-display` … `text-micro`), radii, easing, animations, z-index, and the Tailwind names for the theme colours |
| `themes.css` | The seven themes and seven accents, then everything derived from them once (soft tints, the ambient background, the glass light, the heatmap ramp), then the solid fallbacks |
| `materials.css` | The glass classes: `glass-surface` and `glass-panel` (blurred: tab bar, bottom bars, sheets), `glass-card`, `glass-control`, `glass-tint` (the accent gradient on primary buttons and selections), `glass-field`, `glass-lens`, `glass-text` |
| `base.css`, `motion.css`, `vendor.css` | Body and ambient background, page transitions, and the sonner toast overrides (unlayered on purpose) |

`<html>` carries `data-theme` (dark/light), `data-scheme` (the theme), `data-accent` and `data-glass`. `src/lib/theme.ts` sets them from the profile, and an inline script in `index.html` does it before first paint. Only fixed chrome blurs; cards and controls are lit the same way without a blur. Glass off, `prefers-reduced-transparency` and `prefers-contrast: more` swap the glass tokens for solid surfaces.

**Adding a theme:** add a `[data-scheme='id']` block to `themes.css` with every token the others declare, add it to `THEMES` in `src/lib/theme.ts` and to the map in `index.html`. **Adding an accent:** add a dark-page and a light-page block, and the id to `ACCENTS` and `index.html`. `pnpm test` then checks every theme declares the full token set, that the three lists agree, and that text and buttons pass WCAG contrast on every theme × accent.

Components use the semantic names only (`bg-surface`, `text-muted`, `text-accent-text`), never raw colours. `cn()` (`src/ui/cn.ts`) merges classes with tailwind-merge, so a `className` passed to a component replaces its own; new token families go in its config too.

## Project layout

```
supabase/migrations   schema, functions (reorder, duplicate, copy, finish, stats, training summary, records), exercise library, programs, coach planning
supabase/seed.sql     local demo users, history, saved workouts and programs (never pushed)
supabase/tests        pgTAP tests (owner-only, coaching, coach planning, notes and times, programs, program saving, notifications, set columns and coach alerts, live coaching, insights, appearance, account deletion)
supabase/functions    push-dispatch: the edge function that sends queued notifications (APNs, FCM, web push)
src/lib               load math, summaries, progress and calendar helpers, Supabase client, native.ts (everything that differs in the apps)
src/data              TanStack Query hooks (one per resource; useWorkout holds all block/set mutations)
src/styles            design tokens, themes, glass materials (see "Design system")
src/ui                design-system primitives; src/ui/charts holds the rings, heatmap and chart kit
src/features          pages: home, workouts, workout (editor, train mode, templates, coach view), plan (calendar, add sheets), library (saved workouts, programs), exercises, progress, settings, coaching, live (coach live sessions), legal (privacy policy)
sw/sw.ts              service worker (app shell only, data is never cached) and web push
ios, android          native app projects (Capacitor); assets holds the sources for their icons and splash screens, and assets/brand the logo they all come from
```

## Deploying

1. Create a Supabase project, then `pnpm exec supabase link --project-ref <ref>` and `pnpm exec supabase db push`. For every later release with a new migration, run `db push` **before** pushing to `main` or shipping an app build: the new code writes the new columns, and without them its saves are refused.
2. In the Supabase dashboard, set **Auth → URL configuration → Site URL** to your app's URL. Hosted Supabase sends confirmation emails by default, and its built-in mailer only delivers to project members. Either turn off "Confirm email" while it's just you, or add custom SMTP before inviting anyone.
3. Import the repo into Vercel and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (from the Supabase dashboard → Project settings → API keys). `vercel.json` already handles client-side routes.
4. On an iPhone, open the site in Safari → Share → **Add to Home Screen**. The installed app keeps its own sign-in.

Free Supabase projects pause after a week without use and have no automatic backups. Run `pnpm exec supabase db dump` now and then.

## Native apps

The iOS and Android apps are this same web app inside a native shell ([Capacitor](https://capacitorjs.com)). Web code changes go in `src/`, and `pnpm native:sync` copies them into `ios/` and `android/`.

**Setup:** in `.env.production.local`, set `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and `VITE_APP_URL` (the live website's address, which invite links point at). `native:sync` refuses to build unless both URLs are `https://`, so a store build can't ship with dead invite links or pointing at a local database.

**Xcode Cloud:** a clean clone has no `node_modules` (where the Capacitor plugins' Swift packages live) and no built web app, so `ios/App/ci_scripts/ci_post_clone.sh` installs Node and pnpm, runs `pnpm install`, then builds and syncs iOS like `native:sync`. It needs the same values as `.env.production.local`, set in App Store Connect → Xcode Cloud → Manage Workflows → the workflow → Environment → Environment Variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_APP_URL` and `VITE_REVIEW_EMAIL`. Without them the build stops and names the missing ones.

**What differs in the apps** (all in `src/lib/native.ts`):

- The share sheet, clipboard, haptics, keep-awake and status bar use native plugins.
- The sign-in is kept in native storage, not localStorage, which a phone low on space can clear.
- There's no service worker or update prompt. Updates come through the stores, so people can be on an older version for a while: **database changes must keep working for the app versions still in use.**
- Push notifications come through APNs and FCM (`@capacitor/push-notifications`) instead of web push. They need the Push Notifications capability in Xcode and `google-services.json` for Android (see Notifications). Android shows them with `ic_stat_notify`, the dumbbell in white.
- Android's back button closes an open sheet, then goes back a page, then leaves the app.

**Invite links** open the website, where a client can accept and then use the app. In the app, Settings → Join a coach with a code does the same. Opening links straight in the app needs Universal Links and App Links, which aren't set up.

**Limits worth knowing:**

- The app id `com.insideouttraining.app` (`capacitor.config.json`) can't change once an app is published.
- The home screen shows the short name "Inside Out". The store listing's name is set in App Store Connect and Play Console.
- The minimum iOS version is 16.4, because Tailwind v4 needs Safari 16.4. Xcode's "Update to recommended settings" raises it, so check `IPHONEOS_DEPLOYMENT_TARGET` after accepting one.
- The iOS app is iPhone only (`TARGETED_DEVICE_FAMILY = 1`): the layout is a phone-width column, and an iPad build would need its own 13" screenshots. iPads still run it as an iPhone app.
- Every upload to App Store Connect needs a higher build number (`CURRENT_PROJECT_VERSION`, Xcode → App target → General → Build).
- Before Chromium 140, Android's web view can't draw behind the system bars, so older phones show dark bars above and below the page, even on a light theme.

**Before submitting:** fill in `CONTACT_EMAIL` in `src/features/legal/PrivacyPage.tsx` and review that policy. Google Play's deletion link is `<your site>/privacy#delete-account`.

**App review sign-in:** reviewers can't receive an emailed code, so one address signs in with a password. Set `VITE_REVIEW_EMAIL` in `.env.production.local` before `pnpm native:sync` (it refuses to build without one and prints the address it baked in), then create that account in the Supabase dashboard (Authentication → Users → Add user → Create new user, with a password and **Auto Confirm User** on). Typing that address on the sign-in screen shows a password field; every other address still gets a code. Give the email and password to Apple in App Store Connect → App Review Information → Sign-in required. No one else has a password, so the field can't sign anyone else in.

## Account deletion

Settings → Delete account calls `delete_my_account` (`…_delete_account.sql`), which removes the login and everything that cascades from it. Clients keep the workouts a coach assigned. A client's workouts and maxes can point at the coach's custom exercises, so each client gets their own copy of those first, or keeps using one they already have by that name. `delete_account.test.sql` covers this.

## Planning

- **Plan:** Workouts → Plan is your week, a day at a time; tap the dates for the month. A workout sits on its planned date, or on the day it was finished. A missed one offers "Move to today", and on the current week older missed and undated ones are listed too. The week is in the URL, so Back returns to it.
- **Only dated on purpose:** a workout gets a date only when someone picks one: a day's +, Schedule, the date pill, assigning, or a program. Home's +, a blank or Repeated workout, Start now and a live session's copies have none (`dateFor` in `src/data/useWorkouts.ts`); they wait under Unscheduled until a date is picked, and once finished they sit on the day they were done.
- **Saved workouts:** any workout's ⋯ → Save workout keeps a copy in Workouts → Saved. The + on Home, or on a day of the plan, starts from one. A saved workout is a `kind = 'template'` workout, the same row a coach calls a template.
- **Programs:** a program is weeks of days, and each day holds template workouts (`workouts.program_id`, with `program_day` = week × 7 + weekday, Monday = 0). Each week is its own copy, so weeks can progress; "+ Week" copies the last one. Start program puts every day on the calendar from a Monday (`start_program`) and records it as a run (`program_runs`). Days already past are left out. Stopping a run takes off the workouts not yet started; deleting a program leaves what it already scheduled.
- **From the plan:** each workout in the plan has a ⋯ (yours, or a coach's unstarted assignment): take exercises out of a planned workout (with Undo), move it to another day, or take it off the plan (`src/features/plan/PlanRowSheet.tsx`). The same row-level security as the editor decides what goes through. On a workout from their coach, a client can move it or skip it but not take exercises out.
- **Dragging:** press and hold a workout on the week (a mouse just drags) and drop it on another day's section or its date in the week strip (`src/features/plan/useDayDrag.ts`, pointer events with a non-passive `touchmove` to stop the page scrolling under a lifted row, and edge auto-scroll). `useReschedule` moves it in every open calendar at once and puts it back if the database refuses; the toast has Undo.
- **Skipping a day:** a program banner's ⋯ → Skip a day… takes one of the run's planned workouts (that week, or the next ones) off the plan and leaves the run going.
- **Saving programs:** Plan → ⋯ → Save weeks as program copies the workouts on a stretch of weeks into a new program, each on its weekday. Any workout's ⋯ → Add to program puts a copy on a day of a program, on a new week, or in a new program. A running program's ⋯ → Save to my library copies the run as a program of your own, including one a coach assigned. The app works out the days (`create_program_from_workouts`), except for runs, which are dates minus the run's Monday (`save_run_as_program`). When a workout a run put on your calendar is saved, the "Program · Week N" the run added to its subtitle comes off. Only plans are copied.
- **Times:** a planned workout can have a time of day (`scheduled_time`, wall-clock time where the trainee is), set beside its date, in Schedule, or when a coach assigns it. A day's workouts sort by time. Templates and program days have no dates, so no times; a dated copy keeps its source's time. Reminders turn date + time into an instant with the trainee's time zone (see Notifications).
- **Dates:** `scheduled_for` is a local calendar date, and the server never decides what "today" is (its clock is UTC). The app passes the dates, and `src/lib/calendar.ts` does day arithmetic on dates rather than milliseconds, so a daylight-saving change can't move a workout.

## Coaching

Turn on **Settings → Coaching tools**. Home then shows a Personal / Coaching switch. Personal mode doesn't change.

- **Invites:** Clients → invite icon creates a single-use link (and code) that expires in 14 days. The coach sends it however they like. A new person who opens it signs up and lands back on the invite. Either side can end the relationship later.
- **Templates:** a template is a workout page with no dates and no personal maxes, and percentage sets show "auto". A coach's templates are their saved workouts: one library, with programs alongside.
- **Assigning:** Assign → Workout copies a template into each selected client's own journal on a date (`assign_template`). The preview shows each client's load from their own max and rounding. Assign → Program starts a program for several clients from a Monday (`start_program`). Later edits to a template or program, or to another client's copy, never reach an assigned copy.
- **Planning a client's weeks:** the client page shows their calendar. Each day's + adds a template or a blank workout to it.
- **Reviewing:** a coach can read an active client's workouts, maxes and progress, and can record a client's max. Coach and client share a comment thread on each assigned workout.
- **Notes:** a coach writes a note for the whole workout and a cue on each exercise ("Cue for Alex: elbows tucked"). The client sees them labelled with the coach's name and can't change them; they answer in the comments.
- **Before the client starts:** a workout the coach assigned stays theirs to change (title, date and time, notes, blocks and planned sets), and from then on too (below). A coach can take back an assignment the client hasn't started, and stop a program they assigned: its unstarted workouts come off the calendar.
- **While the client trains** (`…_coach_in_workout.sql`): any workout of an active client's that's under way, assigned or their own, is open to the coach the way a live session is. They can change anything in it, the log included, and finish it for the client: `live_edit_ok()` is true for an active coach of the owner while the workout is `in_progress`, which adds the coach's policies and stands the guard triggers aside, and `protect_live_workout` still keeps whose it is, its kind and the coach and program stamps fixed. The coach can't delete it, and nothing changes for the client: on an assigned workout they're still `coach_plan_locked`. Coaching → Training now lists the clients training at the moment (`useClientsTraining`). The client gets a quiet "Casey is updating your workout" toast at most every two minutes, and no "finished" notification reaches a coach who finished it themselves. Once the workout is finished it's read-only to the coach. `coach_in_workout.test.sql` covers it.
- **The client logs, the coach plans:** on a workout from a coach they still have, the client changes only the log (`actual_*`, the done check, the session RPE) and the date and time; the exercises, sets, targets, title and notes are the coach's (`coach_plan_locked()` and the `protect_coach_plan_*` triggers, which refuse with `coach_plan_locked`). In Train each set logs the coach's weight; one without a planned weight takes what was typed. Deleting the whole workout (skipping it) is allowed and tells the coach. Ending coaching hands the plan to the client.
- **Live:** a workout two people share (a coach's, while it's not finished, a client's being watched, or a client's own while they have a coach) is kept in step two ways (`useLiveWorkout` in `src/data/useWorkout.ts`):
  - **Instant, by Broadcast** (`src/data/liveBus.ts`): every edit the app queues (`saveEdit` in `src/data/workoutQueue.ts`) is also sent over a private Realtime Broadcast channel, `workout:<id>`, on the WebSocket the app already has open. The other phone lays it on its screen at once with the same pure `applyEdit` that applies its own edits, and keeps it laid over refetches until the sender says it saved (`settled`) or 15 seconds pass. Who may join is Realtime Authorization: policies on `realtime.messages` let the owner and their active coaches listen (`can_follow_workout`) and those who may edit it send (`can_edit_workout`); a former coach's subscribe fails. No server of our own is involved.
  - **The source of truth, by Postgres Changes:** any change to its blocks or sets touches the workout's `updated_at` once per statement (`touch_workouts_from_*`), so one filtered subscription (`workout-db:<id>`) hears inserts, updates and deletes beneath it, and the page refetches, waiting for its own queued edits to save first; without a connection it polls every 10 seconds. `workouts` and `live_sessions` are in the `supabase_realtime` publication. Locally, `pnpm db:start` runs the Realtime service.
- **Copying waits for saves:** going live, assigning, copying, starting a program and saving to a program copy on the server, so each first waits for the source's queued edits to upload (`ensureSaved` / `ensureProgramSaved`), and offline refuses with "… has changes that haven't uploaded yet" (`NotUploadedError`) instead of copying an old version.
- **Live sessions** (`…_live_sessions.sql`, `src/features/live/`): a coach trains one client or a group at once, in person. Going live (Coaching → Go Live, a template's ⋯, or a client's ⋯) picks a template or a blank page (nothing is preselected, and the template's exercises are listed so the coach can check it) and some clients; `create_live_session` gives each their own undated copy (loads from their own maxes), stamped with `live_session_id` and the coach, and invites them. The copy keeps the template's title; the session's name only names the session (`live_add`). While the session is open and the workout isn't finished, the coach and the client can both change anything in it, log included: `live_edit_ok()` adds the coach's policies and stands the guard triggers aside, and `protect_live_workout` keeps whose it is, which session it's in, and the coach and program stamps fixed. `start_live_session` starts everyone at once; `add_live_participants` brings more in (started, if the session is); `remove_live_participant` takes someone off (their workout goes if nothing's logged, otherwise it stays as an ordinary assignment). `end_live_session` removes whoever logged nothing and finishes everyone else like `finish_workout`, freezing percent loads the coach's app works out from each client's own max, unit and rounding. A coach has one open session at a time (Coaching shows it). The session page follows the session row and its workouts through Realtime (a workout deleted from it touches the session, since Realtime can't filter deletes); `live_sessions` is readable by its host only, and a client's page knows it's live from its own workout. No "assigned", "finished" or "skipped" notifications come from a live workout. `live_sessions.test.sql` covers it.
- **Security:** coach access is extra policies keyed on active `coach_clients` rows (`…_coaching.sql`, `…_coach_planning.sql`). Guard triggers let anyone other than the owner change only the plan, never the log, the status or whose row it is. Security-definer functions run as their owner and are exempt, so assigning can still stamp rows. `coaching.test.sql` and `coach_planning.test.sql` check that strangers and former coaches see nothing, and that a coach can't take back a workout once the client starts it.

## Notifications

Push notifications reach the iOS and Android apps and the website, even when the app is closed. People turn them on in **Settings → Notifications** (or from the "Get a reminder?" offer after giving a workout a time); nothing asks for permission on launch. What they get is set there too, the same on every device:

- **Workout reminders:** a set time before a workout planned at a time (default 30 minutes), and one reminder on the day for workouts without a time (default 8:00).
- **Nudge:** at 10:00 when nothing is planned and nothing was done or planned for a while (3, 5, 7 or 14 days; default 5).
- **From your coach:** a new workout (one per assignment) or program (one per program, not per workout), and an invitation to join when the coach goes live with you (`live_add`, which keeps the "assigned" one out).
- **Comments:** the other side replied on a workout.
- **Client activity** (coaches): a client finished or skipped a workout you assigned, stopped a program you started for them, joined with your invite, or ended coaching. A skip is an `after delete` trigger on planned coach workouts that only fires for the client's own deletes from the app (not inside `stop_program_run`, which sends one message for the whole program) and links to the client's week, since the workout is gone.
- **Planning reminders** (coaches): two weeks before a program you started for a client ends, unless something you planned already comes after it (a shorter program: the first morning it's within two weeks), and the morning after a client's plan from you has run out with nothing else planned. At 9:00 in the coach's time zone.
- **Missed workouts** (coaches): a workout you assigned whose day passed in the client's time zone without being started. One per client and day, the next morning at 9:00.

**How it works** (`…_notifications.sql`): every notification goes through one outbox table, `notifications`. Triggers queue the coaching ones as they happen. A `pg_cron` job runs `run_push_jobs` every minute: `queue_due_reminders` queues the reminders and nudges that have fallen due in each person's time zone, and if anything is waiting, `pg_net` calls the `push-dispatch` edge function. It claims a batch, sends each notification to every device the person has (`push_devices`), and reports back: delivered, retry later, or a dead token to remove. `queue_coach_alerts` does the same for coaches' planning reminders and missed workouts (`…_set_columns_coach_alerts.sql`). Dedupe keys mean a reminder is queued once however often the job runs, and a notification goes with its workout if that's deleted first. Devices register through `register_push_device`, which also records the time zone; signing out removes the device. Preferences live in `notification_prefs`, not on `profiles`, which coaches and clients can read.

### Setting it up

The migration is safe to deploy before any of this: until the dispatcher is configured, notifications just wait (and are tidied away after 30 days).

1. **Apple (iOS):** in the Apple Developer portal → Certificates, IDs & Profiles → **Keys**, create a key with **Apple Push Notifications service (APNs)**. Download the `.p8` file (only once) and note its Key ID and your Team ID. In Xcode, select the App target → Signing & Capabilities → **+ Capability → Push Notifications**.
2. **Android:** in the [Firebase console](https://console.firebase.google.com), create a project and add an Android app with the package name `com.insideouttraining.app`. Download `google-services.json` into `android/app/`. Then Project settings → Service accounts → **Generate new private key** (a JSON file; keep it secret).
3. **Web:** generate a key pair with `pnpm dlx web-push generate-vapid-keys`. Put the public key in Vercel as `VITE_VAPID_PUBLIC_KEY` (and redeploy). Without it the website doesn't offer notifications.
4. **Supabase:** set the function's secrets (see `supabase/functions/.env.example` for each one). `PUSH_DISPATCH_SECRET` is any long random string, e.g. `openssl rand -hex 24`.

   ```sh
   pnpm exec supabase secrets set --env-file supabase/functions/.env.production   # a filled-in copy of .env.example, kept apart from the local .env
   pnpm exec supabase functions deploy push-dispatch --no-verify-jwt
   pnpm exec supabase db push
   ```

   Then, in the dashboard's SQL editor, tell the database where the dispatcher is and the same secret:

   ```sql
   select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/push-dispatch', 'push_dispatch_url');
   select vault.create_secret('<the PUSH_DISPATCH_SECRET>', 'push_dispatch_secret');
   ```

5. **Apps:** ship new store builds (`pnpm native:sync`): native push needs the new plugin and the capability.

**Checking on it:** `select * from notifications order by created_at desc` shows what was queued and any `error`; `select * from cron.job_run_details order by start_time desc` shows the job; `net._http_response` shows the dispatcher's replies.

**Locally:** `db:start` leaves out the edge runtime, so serve the function on its own: `pnpm exec supabase functions serve push-dispatch --env-file supabase/functions/.env`, and store the local Vault values with the URL `http://host.docker.internal:54321/functions/v1/push-dispatch`. Web push needs the service worker, which only runs in a build: `pnpm build && pnpm preview` (that build reads `.env.production.local`; use `vite build --mode development` to keep the local database). An iPhone only gets web push from the site added to its Home Screen. A build run from Xcode uses Apple's development servers; the dispatcher notices and remembers that per device.

Not built yet: custom SMTP for emails, and password reset.
