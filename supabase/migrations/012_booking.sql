-- =========================================================
-- 012 — Booking in the app: leads, chef availability and time off, held slots.
-- Run ONCE in Supabase Dashboard > SQL Editor. Additive only, safe to re-run,
-- safe to run before the matching code is deployed (nothing else reads these tables).
--
-- Every new table carries business_id: one business today (Elisa Batch Cooking), many once the
-- app is offered to other chefs. RLS on, no policies: only the server (service role) reads and
-- writes, and checks who is asking on every route.
-- =========================================================

begin;

-- 1. Businesses (one row for now)
create table if not exists public.businesses (
    id uuid primary key,
    name text not null,
    slug text not null unique,
    owner_email text,                 -- receives « nouveau lead » / « nouvelle réservation »
    created_at timestamptz not null default now()
);
insert into public.businesses (id, name, slug, owner_email)
values ('00000000-0000-0000-0000-000000000001', 'Elisa Batch Cooking', 'elisa', 'contactchefelisa@gmail.com')
on conflict (id) do nothing;

-- 2. Leads: every price simulation sent from the website (also still sent to n8n / the Sheet)
create table if not exists public.leads (
    id uuid primary key default gen_random_uuid(),
    business_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.businesses(id) on delete cascade,
    token text not null unique,       -- private booking link: /reserver/{token}
    status text not null default 'new' check (status in ('new', 'slot_held', 'confirmed', 'expired', 'lost')),
    name text not null,
    email text,
    phone text,
    address text,
    distance_km numeric(6, 2),
    dish_count integer,
    person_count integer,
    is_subscribed boolean not null default false,
    frequency text not null default 'once' check (frequency in ('once', 'weekly', 'biweekly', 'monthly')),
    frequency_label text,
    price_client text,                -- what the client pays (« 63.75€ »), as shown by the simulator
    price_billed text,                -- invoice total before the URSSAF half
    urssaf_share text,
    avance_immediate boolean,
    promo text,
    gift_card_code text,
    message text,
    consents jsonb not null default '{}'::jsonb,
    raw jsonb not null default '{}'::jsonb,   -- the full simulator payload, as sent
    client_id text references public.clients(id) on delete set null,
    notes text,                       -- Elisa's own notes on the lead
    is_test boolean not null default false,   -- created from a preview: test data, deletable in one click
    status_changed_at timestamptz not null default now(),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index if not exists idx_leads_business_status on public.leads(business_id, status, created_at desc);
-- (for a database where an earlier version of this migration already ran)
alter table public.leads add column if not exists is_test boolean not null default false;

-- 3. When each person cooks: one row per weekday (1 = Monday … 7 = Sunday) and slot they work
create table if not exists public.chef_availability (
    business_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.businesses(id) on delete cascade,
    staff_id uuid not null references public.staff(user_id) on delete cascade,
    weekday smallint not null check (weekday between 1 and 7),
    time_slot text not null check (time_slot in ('Matin', 'Après-midi')),
    primary key (staff_id, weekday, time_slot)
);

-- 4. Time off (replaces the « Bloc » events in Google Calendar). time_slot null = the whole day.
create table if not exists public.chef_time_off (
    id uuid primary key default gen_random_uuid(),
    business_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.businesses(id) on delete cascade,
    staff_id uuid not null references public.staff(user_id) on delete cascade,
    date date not null,
    time_slot text check (time_slot in ('Matin', 'Après-midi')),
    note text,
    created_at timestamptz not null default now()
);
create index if not exists idx_time_off_date on public.chef_time_off(date);

-- 5. A slot held by a lead for 24 h, until Elisa confirms it (or it expires)
create table if not exists public.booking_holds (
    id uuid primary key default gen_random_uuid(),
    business_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.businesses(id) on delete cascade,
    lead_id uuid not null references public.leads(id) on delete cascade,
    date date not null,
    time_slot text not null check (time_slot in ('Matin', 'Après-midi')),
    every_weeks smallint check (every_weeks in (1, 2, 4)),   -- null = once
    avance_immediate boolean not null default false,
    status text not null default 'held' check (status in ('held', 'confirmed', 'released')),
    expires_at timestamptz not null,
    paid_at timestamptz,
    confirmed_at timestamptz,
    released_at timestamptz,
    created_at timestamptz not null default now()
);
create index if not exists idx_holds_slot on public.booking_holds(date, time_slot) where status = 'held';
create index if not exists idx_holds_lead on public.booking_holds(lead_id);

-- 6. Each person's own choices in the admin: « Mes raccourcis » on the home page and phone bar
--    (saved with the account, so they follow from phone to computer). null = the defaults.
create table if not exists public.staff_preferences (
    staff_id uuid primary key references public.staff(user_id) on delete cascade,
    shortcuts text[],
    updated_at timestamptz not null default now()
);

-- RLS: on, no policies (server only), and nothing for anonymous visitors
alter table public.businesses enable row level security;
alter table public.leads enable row level security;
alter table public.chef_availability enable row level security;
alter table public.chef_time_off enable row level security;
alter table public.booking_holds enable row level security;
alter table public.staff_preferences enable row level security;
revoke all on table public.businesses from anon;
revoke all on table public.leads from anon;
revoke all on table public.chef_availability from anon;
revoke all on table public.chef_time_off from anon;
revoke all on table public.booking_holds from anon;
revoke all on table public.staff_preferences from anon;

commit;
