-- =========================================================
-- 021 — Which chef an invoice belongs to (Elisa's feedback « Split who belongs that facture »).
-- Run ONCE in Supabase Dashboard > SQL Editor. Additive only, safe to re-run.
-- chef_id null = Elisa. Set automatically from who cooked the sessions, changeable on the invoice.
-- =========================================================
alter table public.invoices add column if not exists chef_id uuid references public.staff(user_id) on delete set null;
create index if not exists idx_invoices_chef on public.invoices(chef_id);
