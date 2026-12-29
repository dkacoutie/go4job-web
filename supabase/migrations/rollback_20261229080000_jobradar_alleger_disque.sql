-- Retour en arrière de 20261229080000_jobradar_alleger_disque.sql (rythmes et compactage d'avant le 29/12/2026).
begin;
select cron.unschedule('jobradar_compactage_decider');
select cron.alter_job(job_id := (select jobid from cron.job where jobname = 'jobradar_compactage_hebdo'), active := true);
select cron.alter_job(job_id := (select jobid from cron.job where jobname = 'jobradar_admin_health_overview_refresh'), schedule := '5-59/15 * * * *');
select cron.alter_job(job_id := (select jobid from cron.job where jobname = 'jobradar_health_guard'), schedule := '12,42 * * * *');
select cron.alter_job(job_id := (select jobid from cron.job where jobname = 'jobradar_refresh_freshness_window'), schedule := '10 * * * *');
select cron.alter_job(job_id := (select jobid from cron.job where jobname = 'jobradar_purge_offres'), schedule := '2,12,42,52 1-4 * * *');
commit;
-- Compactage actif chaque nuit : « compactee » vaut toujours vrai, les fonctions retouchées se comportent comme avant.
-- Index (une ligne à la fois, hors transaction) :
-- create unique index concurrently jobs_unique_source_external_id on public.jobs using btree (job_source_id, external_id) where ((job_source_id is not null) and (external_id is not null));
-- create index concurrently jobs_ai_description_status_idx on public.jobs using btree (ai_description_status);
-- create index concurrently jobs_desc_source_idx on public.jobs using btree (desc_source);
-- create index concurrently jobs_quality_status_idx on public.jobs using btree (quality_status);
-- create index concurrently idx_jobs_posted_at on public.jobs using btree (posted_at);
