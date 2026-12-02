-- =========================================================
-- 014 — Grocery refunds (« Demande de remboursement de frais avancés – Courses alimentaires »).
-- Run ONCE in Supabase Dashboard > SQL Editor. Additive only, safe to re-run. Needs 010 and 012.
--
-- After each session Elisa photographs the receipt; the app makes the document (her template,
-- receipt attached) and the e-mail, sent from her Gmail through n8n. One refund per session.
-- =========================================================

begin;

-- 1. Who is asking to be paid back: shown on the document. Per business (the app to come).
alter table public.businesses add column if not exists legal_name text;      -- « ELISA CAMILLE CURTELIN » (bank account holder)
alter table public.businesses add column if not exists signature_name text;  -- « Elisa Curtelin »
alter table public.businesses add column if not exists address text;
alter table public.businesses add column if not exists phone text;
alter table public.businesses add column if not exists contact_email text;
alter table public.businesses add column if not exists iban text;
alter table public.businesses add column if not exists bic text;
alter table public.businesses add column if not exists refund_terms text;    -- payment delay and late-payment wording

-- 2. One refund request per session
create table if not exists public.grocery_refunds (
    id uuid primary key default gen_random_uuid(),
    business_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.businesses(id) on delete cascade,
    session_id text unique references public.cooking_sessions(id) on delete set null,
    client_id text references public.clients(id) on delete set null,
    client_name text not null,
    client_email text,
    session_date date not null,
    shop text,                              -- « Grand Frais »
    groceries_amount numeric(10, 2) not null check (groceries_amount >= 0),
    pastry_amount numeric(10, 2) check (pastry_amount >= 0),   -- « Option pâtisserie », null = Non
    travel_amount numeric(10, 2) check (travel_amount >= 0),   -- « Frais de déplacement », null = Non
    total numeric(10, 2) not null,
    reference text not null,                -- to write on the bank transfer, e.g. COURSES-SIMPSON-0112
    receipt_path text,                      -- photo in the private « receipts » storage bucket
    status text not null default 'draft' check (status in ('draft', 'sent', 'paid')),
    sent_at timestamptz,
    paid_at timestamptz,
    is_test boolean not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index if not exists idx_refunds_date on public.grocery_refunds(business_id, session_date desc);

-- 3. Receipt photos: private bucket, read and written by the server only
insert into storage.buckets (id, name, public) values ('receipts', 'receipts', false)
    on conflict (id) do nothing;

-- 4. RLS: on, no policies (server only), nothing for anonymous visitors
alter table public.grocery_refunds enable row level security;
revoke all on table public.grocery_refunds from anon;

commit;

-- 5. Elisa's details as on her current document (the bank details are typed once in the app)
update public.businesses set
    signature_name = coalesce(signature_name, 'Elisa Curtelin'),
    address = coalesce(address, '37 rue Carnot, 74000'),
    phone = coalesce(phone, '0652077203'),
    contact_email = coalesce(contact_email, 'contactchefelisa@gmail.com')
where id = '00000000-0000-0000-0000-000000000001';

-- 6. When the PDF was last opened / downloaded (shown in the planning: « PDF téléchargé »)
alter table public.grocery_refunds add column if not exists pdf_downloaded_at timestamptz;
