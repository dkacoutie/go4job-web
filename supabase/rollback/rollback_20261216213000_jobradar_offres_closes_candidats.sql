-- Retour arrière de 20261216213000_jobradar_offres_closes_candidats.sql
-- Les candidatures archivées par la tâche de nuit restent archivées
-- (archived_at rempli) : pour les faire réapparaître, vider archived_at.
begin;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'jobradar_archiver_candidatures_closes') then
    perform cron.unschedule('jobradar_archiver_candidatures_closes');
  end if;
end $$;

drop function if exists public.jobradar_controle_offres_candidats();
drop function if exists public.jobradar_archiver_candidatures_closes(interval);
drop function if exists public.jobradar_mes_candidatures();

do $$
declare
  v_def text := pg_get_functiondef('public.jobradar_purge_offres_expirees(integer, interval, interval, timestamptz)'::regprocedure);
begin
  execute replace(v_def, 'and not exists (select 1 from public.recruteur_offres ro where ro.job_id = j.id)
      and not exists (select 1 from public.jobradar_ready_applications ra where ra.job_id = j.id)',
    'and not exists (select 1 from public.recruteur_offres ro where ro.job_id = j.id)');
end $$;

do $$
declare
  v_def text := pg_get_functiondef('public.jobradar_job_lifecycle_maintenance(integer)'::regprocedure);
begin
  execute replace(v_def, '      and (j.expires_at is null or j.expires_at < v_now
           or (coalesce(j.last_seen_at, j.scraped_at, j.created_at) < v_now - interval ''30 days''
               and not exists (select 1 from public.recruteur_offres ro where ro.job_id = j.id)))',
    '      and (j.expires_at is null or j.expires_at < v_now)');
end $$;

commit;
