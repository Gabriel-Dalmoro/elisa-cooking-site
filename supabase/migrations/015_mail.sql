-- =========================================================
-- 015 — E-mail in the app (replaces n8n's Gmail nodes, one workflow at a time).
-- Run ONCE in Supabase Dashboard > SQL Editor. Additive only, safe to re-run. Needs 012.
--
-- mail_accounts: the Gmail account a business sends from (« Connecter Gmail »). Only a refresh
--   token is kept, encrypted by the app (MAIL_TOKEN_KEY): the database alone can't send anything.
-- outbound_messages: the outbox. Every e-mail is saved first, then sent, with its status, tries
--   and error: what n8n's execution list gave, inside the app (and retried by itself).
-- =========================================================

begin;

create table if not exists public.mail_accounts (
    business_id uuid primary key default '00000000-0000-0000-0000-000000000001' references public.businesses(id) on delete cascade,
    provider text not null default 'gmail' check (provider in ('gmail')),
    email text not null,
    refresh_token_enc text not null,   -- AES-256-GCM, key in the MAIL_TOKEN_KEY environment variable
    scope text,
    connected_by uuid references public.staff(user_id) on delete set null,
    connected_at timestamptz not null default now(),
    last_error text,                    -- e.g. access revoked in the Google account
    updated_at timestamptz not null default now()
);

create table if not exists public.outbound_messages (
    id uuid primary key default gen_random_uuid(),
    business_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.businesses(id) on delete cascade,
    kind text not null,                 -- 'grocery_refund', 'test', … (what it is about)
    related_id text,                    -- e.g. the refund's id
    to_email text not null,
    to_name text,
    reply_to text,
    subject text not null,
    html text not null,
    text_body text,
    attachments jsonb not null default '[]'::jsonb,   -- [{ fileName, mimeType, path }] in the private « mail » bucket
    status text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'failed', 'test')),
    attempts integer not null default 0,
    last_error text,
    next_attempt_at timestamptz,
    provider_message_id text,
    from_email text,
    is_test boolean not null default false,
    created_by uuid references public.staff(user_id) on delete set null,
    created_at timestamptz not null default now(),
    sent_at timestamptz,
    updated_at timestamptz not null default now()
);
create index if not exists idx_outbox_created on public.outbound_messages(business_id, created_at desc);
create index if not exists idx_outbox_retry on public.outbound_messages(next_attempt_at) where status = 'failed';
create index if not exists idx_outbox_related on public.outbound_messages(kind, related_id);

insert into storage.buckets (id, name, public) values ('mail', 'mail', false)
    on conflict (id) do nothing;

alter table public.mail_accounts enable row level security;
alter table public.outbound_messages enable row level security;
revoke all on table public.mail_accounts from anon;
revoke all on table public.outbound_messages from anon;

commit;
