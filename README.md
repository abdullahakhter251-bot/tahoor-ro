# Tahoor RO Plant — Management System

A free, custom-built management system for **Tahoor RO Plant**, a water delivery business in Scheme 33, Karachi. Replaces paper registers for customers, bottle delivery, bottle tracking, and khata (credit) bookkeeping.

## Setup

### 1. Create a Supabase project (free)

1. Go to [supabase.com](https://supabase.com) and create a free project.
2. In the SQL Editor, paste the contents of `supabase/schema.sql` and click **Run**. This creates all tables, views, RLS policies, and starter data.

### 2. Configure environment

1. Copy `.env.local.example` to `.env.local`.
2. Fill in your Supabase project URL and anon key (found in Supabase → Settings → API).

### 3. Create the first admin user

1. In Supabase → Authentication → Users, click **Add user** and create an account with email + password.
2. A `profiles` row is created automatically with role = `viewer`.
3. Go to Supabase → Table Editor → `profiles`, find that row, and change `role` from `viewer` to `admin`.
4. That account now has full admin access. Additional users can be invited from Settings inside the app.

### 4. Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and sign in.

### 5. Deploy to Vercel (free)

1. Push this repo to GitHub.
2. Go to [vercel.com](https://vercel.com), import the repo, and add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` as environment variables.
3. Deploy — done.

## Roles

- **Admin** — full read/write access to everything.
- **Viewer** — read-only; can see all screens and data but cannot add, edit, or delete anything. Enforced both in the UI and at the database level via Row Level Security.

## Tech stack

- Next.js 14 (App Router, TypeScript)
- Supabase (Postgres + Auth + RLS)
- Tailwind CSS
- Leaflet + OpenStreetMap (no API key needed)
- Recharts for charts
