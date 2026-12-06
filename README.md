# Music Lessons by NXD

Website and online school platform for Music Lessons by NXD — guitar, piano and vocal lessons.

- YouTube: https://www.youtube.com/channel/UCEenfAl8MxUJ3vQEqyCmXCA
- LinkedIn: https://in.linkedin.com/company/music-lessons-by-nxd
- Site: https://nxdtribe.com/

## Stack

Next.js 16 (App Router, TypeScript strict, Cache Components) · Supabase (Postgres, Auth, Storage) · Vercel.

## Run it locally

```bash
cp .env.example .env.local   # fill in the Supabase URL and publishable key
npm install
npm run dev                  # http://localhost:3000
```

| Command | What it does |
| --- | --- |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript, no emit |
| `npm test` | Unit tests (Vitest) |
| `npm run test:db` | Applies all migrations to a scratch Postgres and runs the SQL tests in `supabase/tests` (needs `DATABASE_URL`) |
| `npm run build` | Production build |

CI runs all of these on every pull request.

## Deploying (Vercel)

The Vercel project imports this repo at the root with the Next.js preset. Every pull request gets a preview URL; `main` deploys to production.

1. Vercel > Project Settings > Environment Variables (Production and Preview): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `NEXT_PUBLIC_SITE_URL` for production only.
2. Supabase > Authentication > URL Configuration: set the Site URL to the production URL, and add `https://<production-domain>/**` and `https://*-<vercel-team>.vercel.app/**` to Redirect URLs so email links and Google sign-in can return to previews.
3. Supabase > Authentication > Providers > Google: turn it on with a Google Cloud OAuth client whose redirect URI is `https://<project-ref>.supabase.co/auth/v1/callback`.

## How it is organised

```
src/
  app/
    (site)/        public pages: home, pricing, team, showcase, book a trial, contact,
                   policies, blog and store placeholders, log in, sign up, password reset
    portal/        student portal (free and paid students)
    admin/         admin area (approved admins only)
    auth/          email-link and Google sign-in callbacks
  components/      ui/ (design system), layout/, site/ (public sections), auth/, admin/
  lib/
    auth/          access rules, server-only data access layer, server actions
    public/        cached readers for website content, pricing rules, trial/contact forms
    supabase/      browser, server and proxy clients, generated database types
  proxy.ts         refreshes the session and keeps signed-out visitors out of /portal and /admin
supabase/
  migrations/      schema, applied in filename order
  tests/           SQL tests for row level security and account linking
```

## Public website content

Plans, prices, teachers, reviews, showcase videos and contact settings come from the database, so admins change them without a deploy. Pages are cached and refresh within minutes; admin actions refresh the affected section immediately (`revalidateTag`). A section with no data yet shows a friendly empty state, and a failed read shows a fallback instead of breaking the page.

## Roles and access

- **Visitor:** public pages.
- **Free student:** portal; paid-only pages show an upgrade prompt.
- **Paid student:** the family has an active non-free subscription, or a student whose status is `active` or `payment_pending`.
- **Admin:** only emails on the admin allowlist (managed at `/admin/access`).

Every signed-in check runs on the server (`src/lib/auth/dal.ts`); row level security in the database is the final guard. When someone verifies their email, the database links them to the imported family whose student contact email matches. See `supabase/README.md`.

## Planned scope

**Public site:** welcome + WhatsApp CTA, client feedback & videos, meet the team, store, contact form, blog, Instagram & YouTube feeds, student showcase, WhatsApp group, subscriptions (Free, Batch monthly, 1-on-1 × 4, 1-on-1 × 8), signup/login.

**Client portal:** getting-started lessons (guitar/piano/vocals), profile & student info, payments, subscription, calendar with Google Meet links (read-only for free accounts), lesson list, assignments, progress and class videos.

**Admin:** payments, scheduling, classes, curriculum & lesson plans, feedback, pricing/beta pricing/discounts, website content, blog writing & scheduled publishing, per-student monthly lesson and payment tracking.
