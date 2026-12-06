-- =========================================================
-- 018 — Booking goes live: zones, requests answered by Elisa, the n8n bridge.
-- Run ONCE in Supabase Dashboard > SQL Editor. Additive only, safe to re-run. Needs 012.
--
-- Every booking is a REQUEST that Elisa accepts or refuses (never automatic).
-- - businesses.usual_zone_km: « within our usual zone » or not, shown to the client (never blocks).
-- - staff zone: each chef's starting point and how far they go. Only shown to Elisa when she picks
--   who cooks (Lucas has no car). Client coordinates are saved on the lead to measure it.
-- - booking_holds: Elisa's refusal, and the Google Calendar event that hands over to n8n (invoice).
-- =========================================================

begin;

alter table public.businesses add column if not exists usual_zone_km numeric(5, 1) not null default 7.5;
alter table public.businesses add column if not exists base_lat double precision;
alter table public.businesses add column if not exists base_lon double precision;

alter table public.staff add column if not exists base_address text;
alter table public.staff add column if not exists base_lat double precision;
alter table public.staff add column if not exists base_lon double precision;
alter table public.staff add column if not exists max_km numeric(5, 1);   -- null = no limit

alter table public.leads add column if not exists lat double precision;
alter table public.leads add column if not exists lon double precision;

alter table public.booking_holds add column if not exists refused_at timestamptz;
alter table public.booking_holds add column if not exists gcal_event_id text;   -- the event that starts n8n's invoice flow

commit;

-- Elisa's starting point (her current one for the simulator), set once
update public.businesses set base_lat = coalesce(base_lat, 45.9023929269181), base_lon = coalesce(base_lon, 6.124958650165817)
where id = '00000000-0000-0000-0000-000000000001';
