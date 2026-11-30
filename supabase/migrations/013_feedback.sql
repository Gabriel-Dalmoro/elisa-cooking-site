-- =========================================================
-- 013 — Feedback from the team (« Une idée, un souci ? » at the bottom of every admin page).
-- Run ONCE in Supabase Dashboard > SQL Editor. Additive only, safe to re-run.
-- Needs 012 (businesses). RLS on, no policies: only the server writes and reads.
-- =========================================================

begin;

create table if not exists public.feedback (
    id uuid primary key default gen_random_uuid(),
    business_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.businesses(id) on delete cascade,
    staff_id uuid references public.staff(user_id) on delete set null,
    author_name text,
    author_role text,
    page text,                         -- the admin page they were on
    message text not null,
    user_agent text,                   -- phone or computer, which browser
    is_test boolean not null default false,
    status text not null default 'new' check (status in ('new', 'seen', 'done')),
    created_at timestamptz not null default now()
);
create index if not exists idx_feedback_created on public.feedback(business_id, created_at desc);

alter table public.feedback enable row level security;
revoke all on table public.feedback from anon;

commit;
