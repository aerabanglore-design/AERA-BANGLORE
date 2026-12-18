# ScentDesk

Subscription, renewal, billing, stock, payroll and accounts for an air‑freshener / fragrance‑diffuser service business (Kerala, INR, GST).

Built with **Next.js 16 (App Router)**, **React 19** and **Supabase** (Postgres + Auth). Super Admin only.

---

## Quick start

```bash
nvm use            # Node 22 (any Node ≥ 20.9 works)
npm install
cp .env.example .env.local   # fill in the Supabase URL + publishable key
npm run dev                  # http://localhost:3000
```

No database yet? Run with sample data in the browser only:

```bash
npm run dev:demo
```

| Script | What it does |
|---|---|
| `npm run dev` / `dev:demo` | Dev server (live / demo data) |
| `npm run build` · `npm start` | Production build and server |
| `npm run lint` | ESLint (Next.js core‑web‑vitals rules) |
| `npm test` | Unit tests (Vitest): sync engine, books balance, GST, routes |
| `npm run test:e2e` | Browser smoke test against a running **demo** build on port 3210 |
| `npm run check` | lint + test + build (what CI runs) |

## Folder structure

```
src/
  app/                         Next.js routes (App Router)
    layout.js                  <html>, metadata, global CSS
    page.js                    / → /dashboard
    login/  reset-password/    Public auth pages
    auth/callback/route.js     Email-confirm / reset links (PKCE code → session cookie)
    (erp)/layout.js            Wraps every ERP screen in ErpProvider
    (erp)/[screen]/page.js     One static route per screen (/bills, /renewals, /stock …)
    not-found.js  global-error.js  icon.svg  globals.css
  proxy.js                     Next 16 proxy (ex-middleware): refresh session, redirect to /login
  components/
    ui/                        Design-system pieces: Btn, Field, DataTable, Modal, Drawer, charts …
    shell/
      ErpProvider.jsx          Admin check → load company file → first-run setup
      AppShell.jsx             Sidebar, top bar, search, notifications, app context (useApp)
      registry.jsx             Screen key → component, drawers, modals
  features/                    One folder per business area (screens, drawers, forms)
    dashboard  renewals  jobs (installations)  customers  sites  finance (bills, payments, dues, expenses)
    banking (cash & bank, day book, supplier dues)  stock (purchases, suppliers, items)
    staff  payroll  accounts (P&L, balance sheet, cash flow, GST, journal)  settings  auth
  lib/
    routes.js                  Sidebar, URL slugs, hrefFor()/paramsFrom()
    env.js                     Public env vars, demo flag
    domain/                    Pure business logic, no React
      util.js                  Dates (IST), money, ids
      engine.js                Bills, payments, credit notes, GST type, jobs
      renewals.js              Monthly renewal jobs, completing a visit
      accounts.js              Double-entry ledger built from operational records
      seed.js                  Sample data (buildSeed) and empty company (buildFresh)
      lookups.js               Name lookups, option lists
    sync/
      sync.js                  In-memory company file ⇄ one DB row per record; diff + retry + merge
      supabase-adapter.js      Supabase storage + auth/admin calls
    supabase/                  Browser, server and proxy clients (@supabase/ssr)
supabase/
  migrations/                  Database schema, RLS, triggers (already applied to project "ScentDesk")
  set-setup-code.sql           One-time first-admin code for a new project
tests/                         Vitest unit tests
e2e/smoke.cjs                  Playwright smoke test (demo mode)
.github/workflows/ci.yml       Lint, test, build on every push / PR
```

### How data flows

1. `ErpProvider` checks the user is an admin (`is_admin()` RPC) and loads every row of `records` into one in‑memory object (`db`).
2. Screens read `db` via `useApp()` and change it only through `act((draft) => { … }, 'Toast message')`.
3. `act` hands the new object to the sync engine, which saves only the rows that changed ~0.35 s later, retries every 5 s if offline, and shows **Saved / Saving… / Retrying** in the top bar.
4. Every 30 s (and on tab focus) it pulls changes made by other admins.
5. Reports (P&L, balance sheet, GST, day book) are computed from the operational records, so they always match the bills, payments and purchases.

### Security

- Row‑level security: only users in `admins` can read or write anything. Anonymous access is revoked.
- First admin needs a one‑time setup code (stored hashed). Later admins are invited by email from **Settings → Logins** and must confirm their email.
- Every update and delete is copied to `records_history`.
- Security headers (CSP, HSTS, frame‑deny, etc.) are set in `next.config.mjs`.
- The Supabase **publishable** key is public by design. Never put the `service_role` key in this app.

## Deploy (Vercel)

1. Push this folder to a private GitHub repo → **vercel.com/new** → import it (framework is detected).
2. Environment variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
3. Supabase → **Authentication → URL Configuration**: Site URL = your Vercel URL; add `https://<your-domain>/auth/callback` to Redirect URLs.
4. Open the site → **Create a login** → confirm email → enter the setup code → **Start fresh**.

Netlify and any Node host (`npm run build && npm start`) also work.

### New Supabase project (e.g. a second client)

Apply `supabase/migrations/*.sql` in order (Supabase CLI `supabase db push`, or paste into the SQL editor), then run `supabase/set-setup-code.sql` with your own code.

## Conventions

- Business rules live in `src/lib/domain` and have no React imports, so they can be unit‑tested and later moved to the server.
- Screens never mutate `db` directly; always `act()`.
- Add a screen: create the component in `src/features/<area>`, export it in that file's `PAGES`, add it to `NAV` (or `EXTRA`) in `src/lib/routes.js`. The route is generated automatically.
- Dates are `YYYY-MM-DD` strings in India time (`TODAY`).

## Known limits and next steps

- **Storage model**: the whole company file is loaded into the browser. That's fine for one business (a few thousand records a year). Before many users or a staff mobile app, move hot collections (bills, payments, jobs) to their own tables with server‑side writes.
- **Concurrent edits**: two admins editing the *same* record at the same moment → last save wins. New record numbers are allocated in the browser, so two admins creating bills in the same second could clash.
- **Date**: `TODAY` is fixed when the page loads; reload after midnight.
- **Lint warnings**: 19 React‑Compiler‑style warnings remain in ported screens (no errors). Fix them gradually.
- **Messages**: WhatsApp/email reminders are queued in the app but not sent; connect a provider (e.g. WhatsApp Cloud API) via a server route.
- **Backups**: enable daily backups / PITR on a paid Supabase plan before going live.
- **HSN/SAC codes and GST rates** in Settings are samples; confirm with the accountant.
