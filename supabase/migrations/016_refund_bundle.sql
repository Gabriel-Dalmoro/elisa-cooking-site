-- =========================================================
-- 016 — Grocery refunds, after Elisa's feedback:
--   * several receipts for one session (each with its photo, shop and amount);
--   * several e-mail addresses per refund (husband and wife…), remembered for next time;
--   * the reheating guide sent with it: rules per kind of dish (meat, fish, vegetarian, vegan),
--     and a note per dish that replaces the rule whenever that dish comes back.
-- Run ONCE in Supabase Dashboard > SQL Editor. Additive only, safe to re-run. Needs 014.
-- =========================================================

begin;

-- 1. The receipts of a refund (one or more)
create table if not exists public.grocery_receipts (
    id uuid primary key default gen_random_uuid(),
    refund_id uuid not null references public.grocery_refunds(id) on delete cascade,
    position smallint not null default 0,
    shop text,
    amount numeric(10, 2) not null check (amount >= 0),
    receipt_path text,                 -- photo in the private « receipts » bucket
    created_at timestamptz not null default now()
);
create index if not exists idx_receipts_refund on public.grocery_receipts(refund_id, position);

-- Refunds made before this migration: their one receipt becomes the first of the list
insert into public.grocery_receipts (refund_id, position, shop, amount, receipt_path)
select r.id, 0, r.shop, r.groceries_amount, r.receipt_path
from public.grocery_refunds r
where not exists (select 1 from public.grocery_receipts g where g.refund_id = r.id);

-- 2. Everyone the refund goes to
alter table public.grocery_refunds add column if not exists recipients text[] not null default '{}';
update public.grocery_refunds set recipients = array[client_email]
where cardinality(recipients) = 0 and coalesce(client_email, '') <> '';

-- 3. The reheating guide: the business's rules per kind of dish ({ intro, rules: {viande, …}, outro })
alter table public.businesses add column if not exists reheat_guide jsonb;

--    …and a note per dish (by its name), used instead of the rule each time the dish comes back
create table if not exists public.dish_reheat_notes (
    business_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.businesses(id) on delete cascade,
    dish_key text not null,            -- the dish name, lower case, without accents
    dish_name text not null,
    note text not null,
    updated_at timestamptz not null default now(),
    primary key (business_id, dish_key)
);

alter table public.grocery_receipts enable row level security;
alter table public.dish_reheat_notes enable row level security;
revoke all on table public.grocery_receipts from anon;
revoke all on table public.dish_reheat_notes from anon;

commit;
