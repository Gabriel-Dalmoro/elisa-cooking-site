-- =========================================================
-- 019 — Alpha test insights: what the team does and what goes wrong (developer page /admin/usage).
-- Run ONCE in Supabase Dashboard > SQL Editor. Additive only, safe to re-run. Needs 017.
--
-- One row per action (a save, a send, a delete…), per error the person hit (a failed save, a page
-- crash) and per slow load. Recorded for Elisa and the chefs on the live site only (they agreed).
-- Never what they type: only which action, on which page, its result and how long it took.
-- =========================================================

begin;

create table if not exists public.app_events (
    id uuid primary key default gen_random_uuid(),
    business_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.businesses(id) on delete cascade,
    staff_id uuid references public.staff(user_id) on delete set null,
    staff_name text,
    kind text not null check (kind in ('action', 'error', 'slow')),
    page text,              -- the admin page it happened on (« /admin/leads »)
    target text,            -- what was called (« PATCH /api/admin/leads/[id] »)
    action text,            -- the action asked, when there is one (« confirm »)
    status integer,         -- the answer (200, 400, 500…), 0 = no answer (network)
    ms integer,             -- how long it took
    message text,           -- for errors: the error shown (cut to 300 characters)
    device text,
    created_at timestamptz not null default now()
);
create index if not exists idx_app_events_created on public.app_events(created_at desc);

alter table public.app_events enable row level security;
revoke all on table public.app_events from anon;

commit;
