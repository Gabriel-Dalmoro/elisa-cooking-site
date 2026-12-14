-- =========================================================
-- 023 — Each chef's own details on the documents (« Après la séance »).
-- A chef who advances the groceries is paid back on their own account: their name, phone and bank
-- details go on the refund request, still under the business's brand (Elisa Batch Cooking).
-- Run ONCE in Supabase Dashboard > SQL Editor. Additive only, safe to re-run.
-- =========================================================

begin;

alter table public.staff add column if not exists document_details jsonb;
-- { signatureName, legalName, phone, contactEmail, address, iban, bic }

commit;
