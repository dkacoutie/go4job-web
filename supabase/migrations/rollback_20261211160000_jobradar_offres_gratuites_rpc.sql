-- Annule 20261211160000_jobradar_offres_gratuites_rpc.sql (aucune donnee touchee).
begin;
drop function if exists public.jobradar_public_jobs_search(text, text[], integer, integer);
drop function if exists public.jobradar_public_job_full(uuid);
commit;
