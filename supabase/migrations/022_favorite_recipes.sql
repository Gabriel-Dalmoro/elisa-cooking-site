-- =========================================================
-- 022 — Elisa's favourite recipes (a star in the recipe bank and on each dish of the week).
-- Run ONCE in Supabase Dashboard > SQL Editor. Additive only, safe to re-run.
-- For the chef only: clients never see it.
-- =========================================================
alter table public.recipe_vault add column if not exists favorite boolean not null default false;
create index if not exists idx_recipe_vault_favorite on public.recipe_vault(favorite) where favorite;
