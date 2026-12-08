-- =========================================================
-- 020 — Client space (« Mon espace »): client accounts, welcome / reset links, dish ratings.
-- Run ONCE in Supabase Dashboard > SQL Editor. Additive only, safe to re-run. Independent of 018.
--
-- Clients sign in with e-mail + password (Supabase Auth). Their auth user carries
-- app_metadata.kind = 'client' (set by the server only), and the middleware keeps those accounts
-- out of the admin. Nobody signs up alone: the chef invites a client, who sets a password from a
-- welcome link. Supabase setting to keep: Authentication > « Allow new users to sign up » OFF.
-- =========================================================

begin;

-- One login per client record (a client of two chefs, later: two rows, same user)
create table if not exists public.client_accounts (
    user_id uuid not null references auth.users(id) on delete cascade,
    client_id text not null references public.clients(id) on delete cascade,
    business_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.businesses(id) on delete cascade,
    email text not null,
    invited_at timestamptz not null default now(),
    invited_by uuid references public.staff(user_id) on delete set null,
    activated_at timestamptz,          -- first password set: from then on the old /choisir link asks to sign in
    last_login_at timestamptz,
    created_at timestamptz not null default now(),
    primary key (user_id, client_id),
    unique (client_id)
);
create index if not exists idx_client_accounts_user on public.client_accounts(user_id);

-- Welcome and « forgotten password » links: only a hash is kept, single use, short life
create table if not exists public.client_auth_links (
    token_hash text primary key,       -- sha256 of the token in the e-mail
    user_id uuid not null references auth.users(id) on delete cascade,
    kind text not null check (kind in ('welcome', 'reset')),
    expires_at timestamptz not null,
    used_at timestamptz,
    created_at timestamptz not null default now()
);
create index if not exists idx_client_auth_links_user on public.client_auth_links(user_id);

-- ♥ « J'adore » / « Pas pour moi », per client and dish (by name, like the reheating notes)
create table if not exists public.dish_ratings (
    client_id text not null references public.clients(id) on delete cascade,
    dish_key text not null,            -- the dish name, lower case, without accents
    dish_name text not null,
    rating text not null check (rating in ('love', 'nope')),
    updated_at timestamptz not null default now(),
    primary key (client_id, dish_key)
);

alter table public.client_accounts enable row level security;
alter table public.client_auth_links enable row level security;
alter table public.dish_ratings enable row level security;
revoke all on table public.client_accounts from anon, authenticated;
revoke all on table public.client_auth_links from anon, authenticated;
revoke all on table public.dish_ratings from anon, authenticated;

commit;
