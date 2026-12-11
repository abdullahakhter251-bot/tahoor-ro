# Tahoor RO Plant — Management System

Read this whole file before writing any code. It is the complete brief for this
project, carried over from an earlier planning session. Follow it as the
source of truth; where it's silent, use your judgment and keep things simple
— the end user is a **non-technical business owner**, not a developer.

## What this is

A free, custom-built management system for **Tahoor RO Plant**, a water
delivery (RO/mineral water refill) business in **Scheme 33, Karachi**. It
replaces paper registers for customers, bottle delivery, bottle tracking, and
"khata" (running credit/udhaar) bookkeeping.

## Business facts (from the owner's real flyer — use this branding/data)

- Brand: **Tahoor** — "Premium Drinking Water" / tagline "Pure Water. Pure
  Trust." Logo wordmark "Tahoor" in dark navy with a small red accent mark.
  Brand colors: dark navy (`#0D2E63` / `#103A7A`), a mid blue accent
  (`#1C7FD6`), a red accent (`#D62027`), light blue-tinted backgrounds
  (`#EEF4FB`).
- Product: 19-Liter re-mineralized bottles. **Refill: Rs 90. Bottle (new):
  Rs 0** (i.e. no separate bottle charge shown on the flyer — treat bottle
  price as configurable per customer, default refill rate Rs 90, default
  security deposit Rs 0).
- Contact style: orders via WhatsApp / JazzCash / EasyPaisa, phone
  0331-8411184 (sample only — real contact comes from the data the owner
  enters).
- Area: Scheme 33, Karachi. Customers live in named **societies** within
  Scheme 33: Incholi Society, KU Society, Quetta Town, PS Society, Saadi
  Town, Ahsanabad, Safoora, and others — this list must NOT be hardcoded;
  see "Societies" below.

## Tech stack (all free-tier)

- **Next.js** (App Router, TypeScript) — frontend + API via Supabase client
- **Supabase** (Postgres + Auth + Row Level Security) — free tier, ~500MB,
  plenty for this scale
- **Tailwind CSS** for styling
- **Leaflet + react-leaflet** with OpenStreetMap tiles for the map (free, no
  API key — do NOT use Google Maps, it needs a billing-enabled API key)
- **Recharts** for the dashboard/report charts
- **Vercel** free tier for hosting

The end user does not code. Everything must be editable from the UI — no
config files to hand-edit, no re-deploys needed for ordinary data changes
(adding a society, changing a rate, adding a user, etc).

## Roles — CRITICAL requirement

Two account types. **Both require login** — there is no public/unauthenticated
access to any screen.

1. **Admin** — full read, write, update, delete. Adds/edits customers, marks
   deliveries, receives payments, records expenses, manages users and roles.
2. **Viewer (view-only)** — sees every screen and every number, but every
   button that creates/edits/deletes data is hidden or disabled. This must be
   enforced in **two places**:
   - UI: hide/disable write actions for viewers (already partly built via
     `lib/role.tsx` → `useCanEdit()` / `useRole()` / `<ViewerNotice/>`)
   - **Database**: Postgres Row Level Security policies so a viewer's
     Supabase session is physically rejected on insert/update/delete, even if
     someone bypassed the UI. See `supabase/schema.sql` — this already has a
     `profiles` table (`role: admin|viewer`), an `is_admin()` helper, and RLS
     policies split into read (both roles) vs write (admin only) per table.
     New signups default to `viewer` via a trigger; promote someone to admin
     manually in Supabase (or via a future "Settings → Users" admin-only UI —
     see below).

## Societies — CRITICAL requirement (recently changed, not yet implemented)

Earlier the plan had a fixed list of societies seeded in SQL. **This has
changed.** The owner wants:

- The **society field on the Add/Edit Customer form** is a dropdown of
  whatever societies already exist in the `areas` table, PLUS a final
  option **"＋ Add new society…"**.
- Picking that option reveals an inline text box right there in the form.
  Typing a name and confirming inserts a new row into `areas` immediately
  and selects it for this customer — no navigation away, no separate admin
  screen required.
- This means a non-technical owner never needs to "set up" societies in
  advance — the list grows organically as customers are added, by whoever is
  adding them (any admin).
- **Do NOT put a societies management section in Settings.** This was
  explicitly removed per the owner's instruction. Settings should contain
  **only user/role management** (see below) — nothing about societies/areas.
- The seed list in `supabase/schema.sql` (Incholi, KU, Quetta Town, PS
  Society, Saadi Town, Ahsanabad, Safoora, "Scheme 33 — Other") can stay as
  starter data — that's fine, it just can't be the *only* way to add one, and
  there's no dedicated admin UI to rename/delete societies.

This was the very next piece of code to write when work paused — I had just
started adding `addingArea` / `newAreaName` state to `components/
CustomerForm.tsx` to support the inline "add new society" flow. That edit was
NOT finished — pick it up from there or rewrite the area field cleanly:

```
Society / Area field should be a <select> whose last <option> is
"+ Add new society…". When that's selected, show a text input + a small
"Save" button next to it instead of the dropdown. On save: insert into
`areas` (name), then set the customer form's area_id to the new row's id,
reload the areas list, and go back to showing the dropdown (now including
the new entry, selected).
```

## No plant maintenance module

An earlier plan included a "Plant Maintenance" log (filters/membrane
changes). **This was explicitly removed.** Do not build it, do not reference
it in navigation.

## Dashboard — no "profit"

Earlier drafts showed "this month's profit" (revenue − expenses). **This was
explicitly removed.** Show instead:
- **Total collected** (sum of payments this month)
- **Total udhaar / receivable** (sum of outstanding customer balances)
Do not compute or display a profit/margin figure anywhere on the dashboard.

## Map — tap-to-pin, not geocoding

House numbers in these societies (Incholi, KU, Quetta Town, PS Society, etc.)
are not reliably geocodable by any free service. So:
- Each customer has optional `lat`/`lng` columns.
- On the Add/Edit Customer form, there's a small Leaflet map centered on
  Scheme 33 (`lat 24.9385, lng 67.1245` — see `SCHEME33` const in
  `components/LeafletMap.tsx`). Admin taps the customer's actual house on the
  map to drop a pin. That's the entire "geocoding" step — no address lookup.
- A separate full "Map" screen (`app/map/page.tsx`) shows all pinned
  customers at once, filterable by society, with popups showing balance and
  bottles held, color-coded by payment status.
- A customer with no pin still works everywhere else; they just don't appear
  on the map.

## Features / screens (full list)

Beyond the basic ask (customers, delivery tracking, bottle tracking), the
system also includes, per earlier discussion:

1. **Login** — email/password via Supabase Auth. Both roles log in here.
2. **Dashboard** — today's delivery progress, bottles currently out with
   customers, total udhaar to collect, total collected this month, a 14-day
   bottles-delivered bar chart, a "highest udhaar" list, and an attention
   strip (customers over a threshold, bottles not returned in 30+ days).
3. **Delivery Sheet** — the driver/admin's daily working screen. Pick a date;
   see customers due that day (by their `delivery_days` and/or filtered by
   society); for each, a +/- counter for bottles given and empties collected,
   then "Delivered" or "Skip". Already-marked customers collapse into a done
   state with an "Undo". Mobile-first layout (this is used on a phone in the
   field).
4. **Customers** — searchable/filterable list (by society, by name/phone/
   address), each row shows balance and bottles held, links to detail. "+ Add
   customer" (admin only).
5. **Customer detail** — full stats (balance, bottles held, rate/deposit,
   last delivery), a "Receive payment" quick-entry form (admin only), full
   delivery history table, full payments history, and a one-tap **WhatsApp
   bill reminder** button (`wa.me` link, no API cost, pre-filled Urdu/English
   bilingual message with the balance).
6. **Khata / Payments** — all customers sorted by balance descending, search,
   a "dues only" toggle, per-row quick "Receive" (admin only) and WhatsApp
   reminder buttons, running total of receivables.
7. **Map** — see above.
8. **Expenses** — simple ledger: date, category (electricity, filters/
   membrane, fuel, salary, rent, other), amount, note. Month picker, category
   totals, table, admin-only to add/delete.
9. **Reports** — month picker; stat tiles (bottles delivered, total
   collected, total udhaar, bottles not returned); a 6-month collected-vs-new-
   udhaar bar chart; top customers by bottles; deliveries-by-society bar
   list. This screen is **not yet built** in the code — see "Status" below.
10. **Settings** (admin only, hidden from viewer nav entirely) — **users and
    roles ONLY**: list of accounts with their role (admin/viewer), a way to
    change a user's role, an "+ Invite user" action, and a short explainer of
    what each role can do. **No societies section** (see above). This screen
    is **not yet built** in the code.

## Design / branding

Wireframes for all 11 screens were built and approved-in-principle on a
Claude "Design" canvas artifact, using the real Tahoor brand colors and
wordmark pulled from the owner's flyer (sent as an image). Exported copies:
`Tahoor-Wireframes.pdf` and `Tahoor-Wireframes.html` were delivered to the
owner directly (not necessarily present in this repo — regenerate from the
canvas if needed, or just follow the palette/notes above). Key look-and-feel
notes:
- Wordmark: "Tahoor" in navy + a red period/accent, small caps subtitle
  "PREMIUM DRINKING WATER" underneath.
- Card-based layout, rounded-xl, soft borders (`#e2e8f0`/`#d7e3f0`), light
  blue-tinted page background (`#EEF4FB` / `#f1f5f9`).
- Status colors: green (`#047857`/`#059669`) = paid/good, amber
  (`#b45309`/`#d97706`) = pending udhaar, red (`#D62027`/`#b91c1c`) = overdue/
  alert.
- The current code's `tailwind.config.js` has a generic `brand` blue scale
  (`#1472c4` etc.) — **this should be updated to the real Tahoor navy**
  (`#103A7A` primary, `#0D2E63` dark, `#1C7FD6` accent) to match the approved
  wireframes. This rename/recolor was done on the wireframe canvas but not
  yet back-ported into the actual Next.js Tailwind config/components — do
  that as part of finishing the build.

## Current build status (what's already written, in this folder)

Scaffold complete: `package.json`, `next.config.mjs`, `tsconfig.json`,
`tailwind.config.js`, `postcss.config.js`, `.env.local.example`, `.gitignore`.

Database: `supabase/schema.sql` — complete. Tables: `areas`, `customers`,
`deliveries`, `payments`, `expenses`, `maintenance` (this table exists in SQL
but is now UNUSED/dead per the "no plant maintenance" decision above — fine
to leave in the schema unused, or drop it, your call), `customer_stats`
(view), `profiles` (+ role trigger + `is_admin()` + full RLS policies split
read/write by role).

Lib: `lib/supabase.ts` (client), `lib/format.ts` (currency/date helpers,
WhatsApp link builder, day-of-week helpers), `lib/role.tsx` (role context,
`useRole()`, `useCanEdit()`, `<ViewerNotice/>`).

Components: `components/AppShell.tsx` (sidebar nav + mobile menu + role
badge, already hides Settings link from non-admins), `components/
CustomerForm.tsx` (⚠️ **mid-edit** — area dropdown is still the OLD plain
dropdown, the "add new society inline" feature described above was started
but not finished — `addingArea`/`newAreaName`/`areaBusy` state was just added
to the top of the file and nothing else), `components/LeafletMap.tsx`
(PickerMap + CustomersMap, OpenStreetMap tiles, no API key).

Pages built: `/login`, `/` (dashboard), `/delivery`, `/customers`,
`/customers/new`, `/customers/[id]`, `/customers/[id]/edit`, `/payments`
(khata), `/expenses`, `/map`. Viewer-role gating (hide write buttons /
show `<ViewerNotice/>`) has been applied to `/customers`, `/customers/[id]`,
and `/delivery` already.

**Not yet built:**
- `/reports` page (see spec above — 6-month chart, top customers, etc.)
- `/settings` page (users/roles list ONLY, no societies — see spec above)
- Finishing the inline "add new society" flow in `CustomerForm.tsx`
- Viewer-role gating still needs to be applied to `/payments` (khata) and
  `/expenses` pages (same pattern as the other pages — import `useCanEdit`
  from `lib/role`, hide the add/receive/delete buttons for viewers, show
  `<ViewerNotice/>` when `!canEdit`)
- Rebrand `tailwind.config.js` brand colors to the real Tahoor navy palette
  and apply the wordmark style ("Tahoor" + red accent period) in
  `AppShell.tsx` and `login/page.tsx`, matching the approved wireframes
- Plant maintenance table in schema.sql is dead weight — safe to ignore
- `npm install` has not been run yet in this environment; verify the project
  actually builds (`npm run build`) once dependencies are installed, and fix
  any type/lint errors that come up — nothing has been build-tested yet.

## What "done" looks like

1. All screens above exist and work.
2. Society add/edit is fully self-service from the customer form, no
   hardcoded list dependency, no societies admin screen.
3. Settings is user/role management only.
4. Viewer accounts truly cannot write (test by trying an insert directly
   against Supabase as a viewer — RLS should reject it).
5. `npm run build` succeeds with no errors.
6. A short, plain-language README explains: creating a free Supabase
   project, running `supabase/schema.sql` in its SQL editor, filling in
   `.env.local` from `.env.local.example`, creating the first admin user
   (sign up once, then manually set that profile's `role` to `admin` in the
   Supabase table editor), and deploying to Vercel free tier (or running
   `npm run dev` locally).

Build in the order the screens are listed above if starting fresh work;
otherwise just pick up the "Not yet built" list.
