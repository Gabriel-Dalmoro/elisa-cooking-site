-- =========================================================
-- 024 — ♥ on dishes, from the client's choice link (/choisir).
-- A client taps the heart on a dish they love; Elisa sees their ♥ dishes on the client's profile.
-- Dishes are kept by name (lower case, no accents), like the reheating notes, so a ♥ follows the
-- dish when it comes back on a later menu.
-- Run ONCE in Supabase Dashboard > SQL Editor. Additive only, safe to re-run.
-- RLS on, no policies: only the server reads and writes.
-- =========================================================

begin;

create table if not exists public.client_hearts (
    client_id text not null references public.clients(id) on delete cascade,
    dish_key text not null,            -- the dish name, lower case, without accents
    dish_name text not null,           -- as shown to the client
    created_at timestamptz not null default now(),
    primary key (client_id, dish_key)
);

alter table public.client_hearts enable row level security;
revoke all on table public.client_hearts from anon, authenticated;

commit;
