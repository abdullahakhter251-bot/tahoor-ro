-- ============================================================
-- Tahoor RO Plant — Database Schema
-- Run this ONCE in Supabase: SQL Editor -> New query -> paste -> Run
-- ============================================================

-- Areas (sub-areas of Scheme 33, editable from the Settings screen)
create table if not exists areas (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

-- Customers
create table if not exists customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  address text,
  area_id uuid references areas(id) on delete set null,
  bottle_rate numeric not null default 100,       -- Rs per bottle
  usual_bottles int not null default 1,           -- bottles normally taken per delivery
  security_deposit numeric not null default 0,    -- Rs deposit for bottles
  delivery_days text[] not null default '{mon,wed,fri}',
  status text not null default 'active',          -- active | paused | left
  lat double precision,
  lng double precision,
  note text,
  created_at timestamptz not null default now()
);

-- Deliveries
create table if not exists deliveries (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references customers(id) on delete cascade,
  date date not null default current_date,
  bottles_delivered int not null default 0,
  empties_collected int not null default 0,
  unit_price numeric not null default 100,        -- price at the time of delivery
  status text not null default 'delivered',       -- delivered | skipped
  note text,
  created_at timestamptz not null default now()
);
create index if not exists deliveries_date_idx on deliveries(date);
create index if not exists deliveries_customer_idx on deliveries(customer_id);

-- Payments
create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references customers(id) on delete cascade,
  date date not null default current_date,
  amount numeric not null,
  method text not null default 'cash',            -- cash | jazzcash | easypaisa | bank
  note text,
  created_at timestamptz not null default now()
);
create index if not exists payments_customer_idx on payments(customer_id);
create index if not exists payments_date_idx on payments(date);

-- Expenses
create table if not exists expenses (
  id uuid primary key default gen_random_uuid(),
  date date not null default current_date,
  category text not null default 'other',         -- electricity | filters | fuel | salary | rent | other
  amount numeric not null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists expenses_date_idx on expenses(date);

-- Plant maintenance log
create table if not exists maintenance (
  id uuid primary key default gen_random_uuid(),
  item text not null,                              -- e.g. membrane, sediment filter, pump
  done_date date not null default current_date,
  next_due date,
  note text,
  created_at timestamptz not null default now()
);

-- Per-customer computed stats (billed, paid, balance, bottles held)
create or replace view customer_stats as
select
  c.id as customer_id,
  coalesce(d.total_billed, 0)   as total_billed,
  coalesce(p.total_paid, 0)     as total_paid,
  coalesce(d.total_billed, 0) - coalesce(p.total_paid, 0) as balance,
  coalesce(d.bottles_held, 0)   as bottles_held,
  d.last_delivery
from customers c
left join (
  select customer_id,
         sum(bottles_delivered * unit_price) filter (where status = 'delivered') as total_billed,
         sum(bottles_delivered - empties_collected) filter (where status = 'delivered') as bottles_held,
         max(date) filter (where status = 'delivered') as last_delivery
  from deliveries group by customer_id
) d on d.customer_id = c.id
left join (
  select customer_id, sum(amount) as total_paid
  from payments group by customer_id
) p on p.customer_id = c.id;

-- ---------- User roles: admin (full access) vs viewer (read only) ----------
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  role text not null default 'viewer',            -- admin | viewer
  created_at timestamptz not null default now()
);

-- Every new signup gets a profile automatically (viewer by default).
create or replace function handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, role)
  values (new.id, new.email, 'viewer')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- Helper: is the current user an admin?
create or replace function is_admin()
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- ---------- Row Level Security ----------
alter table areas enable row level security;
alter table customers enable row level security;
alter table deliveries enable row level security;
alter table payments enable row level security;
alter table expenses enable row level security;
alter table maintenance enable row level security;
alter table profiles enable row level security;

-- Everyone logged in can READ everything.
create policy "read areas"       on areas       for select to authenticated using (true);
create policy "read customers"   on customers   for select to authenticated using (true);
create policy "read deliveries"  on deliveries  for select to authenticated using (true);
create policy "read payments"    on payments    for select to authenticated using (true);
create policy "read expenses"    on expenses    for select to authenticated using (true);
create policy "read maintenance" on maintenance for select to authenticated using (true);

-- Only ADMINS can insert / update / delete.
create policy "write areas"       on areas       for insert to authenticated with check (is_admin());
create policy "update areas"      on areas       for update to authenticated using (is_admin()) with check (is_admin());
create policy "delete areas"      on areas       for delete to authenticated using (is_admin());

create policy "write customers"   on customers   for insert to authenticated with check (is_admin());
create policy "update customers"  on customers   for update to authenticated using (is_admin()) with check (is_admin());
create policy "delete customers"  on customers   for delete to authenticated using (is_admin());

create policy "write deliveries"  on deliveries  for insert to authenticated with check (is_admin());
create policy "update deliveries" on deliveries  for update to authenticated using (is_admin()) with check (is_admin());
create policy "delete deliveries" on deliveries  for delete to authenticated using (is_admin());

create policy "write payments"    on payments    for insert to authenticated with check (is_admin());
create policy "update payments"   on payments    for update to authenticated using (is_admin()) with check (is_admin());
create policy "delete payments"   on payments    for delete to authenticated using (is_admin());

create policy "write expenses"    on expenses    for insert to authenticated with check (is_admin());
create policy "update expenses"   on expenses    for update to authenticated using (is_admin()) with check (is_admin());
create policy "delete expenses"   on expenses    for delete to authenticated using (is_admin());

create policy "write maintenance" on maintenance for insert to authenticated with check (is_admin());
create policy "update maintenance" on maintenance for update to authenticated using (is_admin()) with check (is_admin());
create policy "delete maintenance" on maintenance for delete to authenticated using (is_admin());

-- Profiles: anyone logged in can see who's who; only admins can change roles.
create policy "read profiles"   on profiles for select to authenticated using (true);
create policy "update profiles" on profiles for update to authenticated using (is_admin()) with check (is_admin());

-- ---------- Starter areas (Scheme 33 — edit freely in Settings) ----------
insert into areas (name) values
  ('Incholi Society'),
  ('KU Society'),
  ('Quetta Town'),
  ('PS Society'),
  ('Saadi Town'),
  ('Ahsanabad'),
  ('Safoora'),
  ('Scheme 33 — Other')
on conflict (name) do nothing;
