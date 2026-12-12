# BabyTracker

BabyTracker is a small, mobile-friendly app for caregivers to record a baby's feeding and diaper changes and look back at the history together. The goal is simple, useful tracking for a household—not medical recommendations or judgments about a baby's feeding. The app is a React/Vite client backed by Supabase Auth and Postgres.

## Where things live

- `src/App.jsx` creates the Supabase client, handles sign-in and navigation, selects the active baby, and contains the feeding and diaper logging flows.
- `src/Analytics.jsx` provides the feeding and diaper day views, including editing and deleting individual entries. `src/FeedingTrends.jsx` groups feeding entries by day, week, or month. Styles live in `src/app.css` and `src/style.css`.
- `src/features/household/` contains household onboarding, settings, and the client wrapper for database functions. `src/features/babies/` manages archiving and restoring babies.
- `supabase/migrations/` is the history of the database schema, permissions, functions, and triggers. Read the migrations in order for the current behavior; the first migrations describe an earlier state, not the complete security model. `supabase/tests/` contains database tests.
- `scripts/prepare-pages.sh` builds the app and prepares the static files in the separate website repository. `vite.config.js` sets the production base path to `/baby/`.

## Product and data model

Users sign in with Google through Supabase Auth. A user belongs to at most one household; household members have equal permissions, and a household can have zero or more babies. A member can create or join a household using a reusable four-character code, rename it, regenerate the code, leave, or remove another member. Database functions enforce these operations; row-level security (RLS) protects household data. Join attempts are rate-limited per account, but that is not a complete defense against distributed guessing.

Babies belong to a household. Archiving hides a baby from the active picker while preserving their history; a database trigger prevents new events for an archived baby. A baby can be restored. The selected active baby is remembered locally per user.

`events` stores both `FEED` and `DIAPER` records with a household, baby, occurrence timestamp, and JSON payload. Feeding methods include direct `breastfeeding`, `breast_milk_bottle`, and `formula`; `bottle` can represent a bottle with unspecified contents. Feeding payloads may include `amount_ml`, `duration_minutes`, and `breasts`. Diaper payloads can include `pee`, `poop`, and `notes`. Historical imports may have missing or mixed details and extra source fields: preserve those fields when editing, and do not assume every record has all the fields entered by the current UI. Event attribution is stored in the database but is not displayed in the interface.

Analytics uses the browser's local calendar day and time zone. The analytics screen shows feeding and diaper entries in separate tabs for the selected day, with editing, deletion, and daily summaries. A separate trends page groups feeding and diaper entries into seven days, eight Sunday–Saturday weeks, or six calendar months. Totals count logged entries, not necessarily distinct feeding occasions; the daily average divides by days with at least one logged feed. Empty days do not prove no feeding occurred. Formula and breast milk bottles are included in bottle totals; unrecognized or missing methods appear as other. Diaper changes are grouped as pee only, poo only, both, empty, or not fully recorded; each change counts once. Current periods are marked in progress. These are descriptive summaries, not clinical guidance.

## Local development

1. Run `npm install` and copy `.env.example` to `.env.local`.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for the intended Supabase project. Use only a publishable (or legacy anon) key in the browser; never use a secret or service-role key. Vite embeds these values in the client at build time.
3. Run `npm run dev -- --host 127.0.0.1 --port 3000 --strictPort` and open `http://localhost:3000/`. The local URL must be allowed in Supabase Auth's redirect settings, and Google sign-in requires a Google OAuth client configured in Supabase.

**The app writes to the Supabase project configured in `.env.local`.** Check the target before testing or importing data, and use a test project or authorized test data. The browser client relies on database RLS and functions for access control; hiding a UI control is not a substitute for database permissions.

## Working on features

When completing a new feature, commit its source and related documentation changes to the BabyTracker repository. Keep unrelated local changes out of the commit. Push each commit to the BabyTracker remote after committing. Publishing the built site is a separate step.

## Build and deployment

The source repository is [helloyifan/BabyTracker](https://github.com/helloyifan/BabyTracker). The live app is hosted at [yifandai.ca/baby/](https://yifandai.ca/baby/) as static files in the separate [helloyifan/yfjd01.github.io](https://github.com/helloyifan/yfjd01.github.io) website repository. Pushing BabyTracker source alone does **not** publish the app. The frontend talks directly to the configured Supabase project; the website repository does not host the database.

1. Check the target Supabase URL and publishable key in `.env.local`; they are baked into the build. Run `npm run build` and relevant checks.
2. Use a clean, up-to-date checkout of the website's published `master` branch, ideally a separate worktree. Run `scripts/prepare-pages.sh /path/to/website-checkout`. It builds for `/baby/`, stages the output, and replaces `baby/` only when the existing directory has the `.babytracker-build` marker. It requires a normal `.git` directory, so it will reject a Git worktree whose `.git` is a file; for such a worktree, build first and carefully copy `dist/` to the marked `baby/` directory, retaining the marker.
3. Review and commit the website's `baby/` changes, then push to the published `master` branch when deployment is authorized. Confirm the live page has picked up the new asset filenames; publishing may take time. Preserve unrelated website changes and make sure the website generator continues to skip the `baby/` directory.

The website repository also contains a legacy CircleCI workflow: a push to `develop` runs the site generator and `deploy.sh`, which force-pushes `develop` to `master`. This is a separate publishing path and can overwrite a direct `master` update if `develop` does not contain it. Inspect the website's current branches and deployment configuration before publishing or changing its generator; do not assume a source push deploys the app.

Database changes are separate from static deployment. Review and apply new Supabase migrations to the intended project before shipping a client that depends on them, and verify the result. Never reset or backfill production data as a routine deployment step. The household migration deliberately stops if a user has multiple memberships; resolve those cases deliberately before retrying. Existing events and nullable legacy attribution are retained.

## Checks

Run `npm run build` for the frontend. Run the SQL tests against a local Supabase instance with `npx supabase test db` (the local stack requires Docker or Podman). For changes to auth, household membership, RLS, or archived babies, exercise the relevant database tests and verify behavior with appropriate test accounts. Check both the day view and trend calculations when changing event formats or date handling.
