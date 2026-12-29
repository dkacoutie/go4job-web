-- PAS ENCORE APPLIQUÉE : attend l'accord de Dieudonné (l'outil de la base pose une question avant d'écrire).
-- Allège la lecture et l'écriture disque de la base JobRadar (alerte de l'hébergeur du 29/12/2026).
-- N'efface aucune offre et ne change aucune règle de conservation. Retour : rollback_20261229080000_...
--
-- Mesuré le 29/12/2026 :
--   compactage complet de 5 h 10 : environ 60 000 blocs lus et écrits en une minute, 62 s cette nuit contre
--   27 à 42 s les nuits d'avant, et 7 fiches d'offres refusées aux visiteurs et aux robots pendant ce temps;
--   il ne rend qu'une dizaine de Mo par jour depuis que les offres inchangées ne sont plus réécrites (19/12).
--   tableau de santé interne recalculé 96 fois par jour, contrôle de santé 48 fois, ménage 25 fois.
begin;

-- 1. DÉJÀ APPLIQUÉE le 29/12/2026 à 7 h 41 TU (accord de Dieudonné sur la carte). Mesure : une ligne toutes les 10 minutes, 14 jours gardés. La différence entre deux lignes donne la charge.
create table if not exists private.jobradar_mesure_disque (
  mesure_le timestamptz primary key default now(),
  compteurs jsonb not null
);
alter table private.jobradar_mesure_disque enable row level security;

create or replace function private.jobradar_mesurer_disque() returns void
language plpgsql security definer set search_path to 'public', 'private', 'extensions', 'pg_temp' as $f$
begin
  insert into private.jobradar_mesure_disque (mesure_le, compteurs)
  select now(), jsonb_build_object(
    'lus', (select blks_read from pg_stat_database where datname = current_database()),
    'temp', (select temp_bytes from pg_stat_database where datname = current_database()),
    'journal', (select wal_bytes::bigint from pg_stat_wal),
    'io', (select jsonb_object_agg(k, v) from (
        select backend_type || '/' || context as k,
               jsonb_build_array(sum(coalesce(reads, 0)), sum(coalesce(writes, 0)), sum(coalesce(extends, 0))) as v
        from pg_stat_io where object = 'relation' group by 1
        having sum(coalesce(reads, 0)) + sum(coalesce(writes, 0)) + sum(coalesce(extends, 0)) > 0) x),
    'requetes', (select jsonb_object_agg(q, v) from (
        select queryid::text as q,
               jsonb_build_array(sum(calls), sum(shared_blks_read), sum(shared_blks_dirtied), sum(wal_bytes)::bigint) as v
        from extensions.pg_stat_statements
        where dbid = (select oid from pg_database where datname = current_database()) and queryid is not null
        group by 1 order by sum(shared_blks_read) + sum(shared_blks_dirtied) desc limit 25) y))
  on conflict (mesure_le) do nothing;
  delete from private.jobradar_mesure_disque where mesure_le < now() - interval '14 days';
end $f$;
revoke all on function private.jobradar_mesurer_disque() from public;

-- 2. Compactage complet seulement quand la base en a besoin.
alter table public.jobradar_conservation add column if not exists compactage_mo integer not null default 340;
alter table public.jobradar_capacite_journal add column if not exists compactee boolean;

create or replace function private.jobradar_compactage_decider() returns boolean
language plpgsql security definer set search_path to 'public', 'private', 'pg_temp' as $f$
declare
  v_oui boolean;
begin
  select pg_database_size(current_database()) > c.compactage_mo * 1024::bigint * 1024 into v_oui
  from public.jobradar_conservation c limit 1;
  perform cron.alter_job(job_id := j.jobid, active := coalesce(v_oui, true))
  from cron.job j where j.jobname = 'jobradar_compactage_hebdo';
  return v_oui;
end $f$;
revoke all on function private.jobradar_compactage_decider() from public;

-- Le journal dit si la base vient d'être compactée. Le budget d'offres ne baisse que sur une taille compactée :
-- sans cela, une nuit sans compactage ferait effacer des offres pour rien.
create or replace function public.jobradar_capacite_mesurer()
 returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare v jsonb;
begin
  insert into public.jobradar_capacite_journal as c (jour, mesure_le, taille_mo, offres, offres_france, offres_ci, inscrits, compactee)
  select (now() at time zone 'utc')::date, now(),
         round(pg_database_size(current_database()) / 1048576.0),
         (select count(*) from public.jobs),
         (select count(*) from public.jobs j join public.job_sources s on s.id = j.job_source_id where s.code in ('adzuna_api','france_travail_api')),
         (select count(*) from public.jobs where 'CI' = any(country_codes) or upper(country_codes[1]) = 'CI'),
         (select count(*) from auth.users),
         exists (select 1 from cron.job_run_details d join cron.job j using (jobid)
                 where j.jobname = 'jobradar_compactage_hebdo' and d.status = 'succeeded'
                   and d.start_time > now() - interval '2 hours')
  on conflict (jour) do update set mesure_le = excluded.mesure_le, taille_mo = excluded.taille_mo,
    offres = excluded.offres, offres_france = excluded.offres_france, offres_ci = excluded.offres_ci,
    inscrits = excluded.inscrits, compactee = excluded.compactee;
  perform public.jobradar_conservation_ajuster();
  select to_jsonb(c) into v from public.jobradar_capacite_journal c where jour = (now() at time zone 'utc')::date;
  return v;
end;
$function$;

create or replace function public.jobradar_conservation_ajuster()
 returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare
  v_conf   public.jobradar_conservation;
  v_taille integer;
  v_compactee boolean;
  v_avant  integer;
begin
  select * into v_conf from public.jobradar_conservation limit 1;
  select taille_mo, coalesce(compactee, true) into v_taille, v_compactee
  from public.jobradar_capacite_journal order by jour desc limit 1;
  v_avant := v_conf.budget_offres;
  if v_taille is not null then
    if v_taille > v_conf.cible_mo and v_compactee then
      update public.jobradar_conservation set budget_offres = greatest(budget_min, (budget_offres * 0.85)::int), maj_le = now();
    elsif v_taille < v_conf.cible_mo - 40 then
      update public.jobradar_conservation set budget_offres = least(budget_max, (budget_offres * 1.05)::int), maj_le = now();
    end if;
  end if;
  select * into v_conf from public.jobradar_conservation limit 1;
  update public.jobradar_capacite_journal set budget_offres = v_conf.budget_offres
   where jour = (select max(jour) from public.jobradar_capacite_journal);
  return jsonb_build_object('taille_mo', v_taille, 'compactee', v_compactee, 'budget_avant', v_avant, 'budget_apres', v_conf.budget_offres);
end;
$function$;

-- Le niveau « surveiller » se juge sur la taille compactée, ou sur le seuil de compactage les nuits sans compactage.
do $do$
declare d text; n text;
begin
  d := pg_get_functiondef('public.jobradar_capacite()'::regprocedure);
  n := replace(d, 'coalesce(v_dernier.taille_mo, v_now_mo) > v_conf.cible_mo',
    'coalesce(v_dernier.taille_mo, v_now_mo) > case when coalesce(v_dernier.compactee, true) then v_conf.cible_mo else v_conf.compactage_mo + 20 end');
  if n = d then raise exception 'jobradar_capacite a changé : relire avant d''appliquer'; end if;
  execute n;
end $do$;

-- 3. Rythmes. Rien n'est supprimé, tout tourne encore, moins souvent.
select cron.schedule('jobradar_mesure_disque', '9-59/10 * * * *', 'select private.jobradar_mesurer_disque()');
select cron.schedule('jobradar_compactage_decider', '6 5 * * *', 'select private.jobradar_compactage_decider()');
do $do$
declare r record; v_id bigint;
begin
  for r in select * from (values
      ('jobradar_admin_health_overview_refresh', '5 * * * *'),   -- était 5-59/15 * * * *
      ('jobradar_health_guard',                  '42 * * * *'),  -- était 12,42 * * * *
      ('jobradar_refresh_freshness_window',      '40 4 * * *'),  -- était 10 * * * * (table lue seulement par une reprise manuelle)
      ('jobradar_purge_offres',                  '12 1-4 * * *') -- était 2,12,42,52 1-4 * * *
    ) t(nom, horaire)
  loop
    select jobid into v_id from cron.job where jobname = r.nom;
    if v_id is null then raise exception 'tâche % introuvable', r.nom; end if;
    perform cron.alter_job(job_id := v_id, schedule := r.horaire);
  end loop;
end $do$;
commit;

-- 4. À lancer ensuite, une ligne à la fois, hors transaction : 5 index presque jamais lus sur 43 (lectures depuis
-- la création : 81 en double exact de la contrainte jobs_job_source_id_external_id_key, puis 1, 3, 11 et 9).
-- Chaque offre collectée écrit dans tous les index. Aucune donnée effacée.
-- drop index concurrently if exists public.jobs_unique_source_external_id;
-- drop index concurrently if exists public.jobs_ai_description_status_idx;
-- drop index concurrently if exists public.jobs_desc_source_idx;
-- drop index concurrently if exists public.jobs_quality_status_idx;
-- drop index concurrently if exists public.idx_jobs_posted_at;
