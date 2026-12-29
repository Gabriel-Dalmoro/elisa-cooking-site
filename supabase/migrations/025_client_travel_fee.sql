-- =========================================================
-- 025 — A client's usual « Frais de déplacement ».
-- Set once (on the client's profile, or while adding a grocery receipt), then filled in by itself
-- on each new grocery refund of that client. Empty = no travel fee.
-- Run ONCE in Supabase Dashboard > SQL Editor. Additive only, safe to re-run.
-- =========================================================

alter table public.clients
    add column if not exists travel_fee numeric(10, 2) check (travel_fee >= 0);
