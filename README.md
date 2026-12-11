# BabyTracker

A React and Supabase prototype for tracking baby care events.

## Local development

Install dependencies with `npm install`, copy `.env.example` to `.env.local`, and fill in the Supabase project URL and publishable key from the project dashboard. Use only a publishable (or legacy anon) key in the browser; never use a secret or service-role key.

Start the app with `npm run dev -- --host 127.0.0.1 --port 3000 --strictPort` and open `http://localhost:3000/`. The local address must be allowed in Supabase Auth's redirect settings. Google sign-in also requires a Google OAuth client configured in Supabase.

The current test screen writes to whichever Supabase project is configured. Use test data only. Database access policies have not yet been fully tested across users.

## Prepare files for the existing website

Run `scripts/prepare-pages.sh /path/to/yfjd01.github.io` to build the app for `/baby/` and copy it into the website checkout. The script prepares files only; it does not commit or publish them. Configure `.env.local` with the intended Supabase project first. The website generator must preserve the `baby` directory. Check the site's deployment process and Supabase Auth redirect settings before publishing.
