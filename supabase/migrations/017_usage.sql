-- =========================================================
-- 017 — Which admin pages the team really uses (to keep only what's useful).
-- Run ONCE in Supabase Dashboard > SQL Editor. Additive only, safe to re-run.
--
-- One row per page opened by Elisa or a chef, on the live site only (never on previews, never for
-- the e-mails listed in ANALYTICS_EXCLUDE_EMAILS): which page, when, on what, for how long.
-- Nothing typed on the page is recorded. Seen in the admin by the developer login only (/admin/usage, DEVELOPER_EMAILS).
-- =========================================================

begin;

create table if not exists public.page_views (
    id uuid primary key,
    business_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.businesses(id) on delete cascade,
    staff_id uuid references public.staff(user_id) on delete set null,
    staff_name text,
    role text,
    path text not null,          -- as opened, without the query (« /admin/cuisine/abc »)
    page text not null,          -- the page it is (« /admin/cuisine/[id] »)
    device text,                 -- phone / computer
    started_at timestamptz not null default now(),
    seconds integer              -- time on the page (visible), filled when leaving it
);
create index if not exists idx_page_views_started on public.page_views(started_at desc);

alter table public.page_views enable row level security;
revoke all on table public.page_views from anon;

commit;
