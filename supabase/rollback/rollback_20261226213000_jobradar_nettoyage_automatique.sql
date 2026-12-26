-- Retour arrière de 20261226213000_jobradar_nettoyage_automatique.sql
-- Les offres fermées comme doublons ou pages retirées rouvrent à la collecte suivante.
begin;
select cron.unschedule(jobname) from cron.job where jobname in ('jobradar_nettoyage_quotidien', 'jobradar_verifier_pages');
select cron.alter_job(jobid, active := true) from cron.job where jobname = 'heal_expired_jobs_daily';
do $do$
declare r record;
begin
  for r in select distinct on (nom) nom, definition from private.jobradar_versions_fonctions order by nom, garde_le loop
    execute r.definition;
  end loop;
end $do$;
drop trigger if exists trg_tenir_fermee on public.jobs;
drop trigger if exists trg_set_job_expires_at_texte on public.jobs;
drop function if exists public.jobradar_trg_tenir_fermee();
drop function if exists public.jobradar_trg_date_limite_ecrite();
drop function if exists public.jobradar_nettoyage_quotidien();
drop function if exists public.jobradar_nettoyage_garde_dates();
drop function if exists public.jobradar_nettoyage_liberer(text, int);
drop function if exists public.jobradar_nettoyage_signaler(uuid, text, text, int, int);
drop function if exists public.jobradar_offres_a_verifier(int);
drop function if exists public.jobradar_noter_verifications(jsonb);
-- jobradar_dates_lues garde les anciennes dates : ne la retirer qu'après les avoir rendues.
commit;
