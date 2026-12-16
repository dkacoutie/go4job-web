-- JobRadar : cycle de vie des offres closes côté candidat (16/12/2026)
--
-- Problème constaté : la page Candidatures affichait des cartes vides
-- (« Offre / Entreprise non précisée · Lieu non précisé »). Les offres
-- existaient toujours en base, mais la règle d'accès de la table jobs ne
-- montre que les offres actives : la jointure revenait vide dès qu'une
-- offre sauvegardée fermait (97 candidatures sur 98 au 16/12).
--
-- Ce que fait cette migration :
-- 1. jobradar_mes_candidatures() : les candidatures du compte connecté,
--    avec le titre, l'entreprise et le lieu de l'offre même close, et un
--    indicateur offre_disponible calculé avec la même règle que le fil.
-- 2. Archivage automatique : une candidature non envoyée dont l'offre est
--    close depuis plus de 14 jours est archivée (archived_at), elle
--    disparaît de la page. Les candidatures envoyées restent (historique).
--    Une « candidature prête » dont l'offre est close passe en « closed ».
-- 3. Nettoyage de la base : les offres liées à une candidature prête ne
--    sont plus jamais effacées (seule table liée sans clé étrangère).
-- 4. Cycle de vie : une offre « stale » que sa source (toujours vivante)
--    n'a plus montrée depuis 30 jours est close, même si sa date limite
--    annoncée est lointaine (ex. 2030). Sauf offres de recruteurs.
-- 5. jobradar_controle_offres_candidats() : compteurs de contrôle (doivent
--    rester à 0), lisibles par la routine qualité.
--
-- Retour arrière : rollback/rollback_20261216213000_jobradar_offres_closes_candidats.sql

begin;

-- 1. Lecture des candidatures avec l'offre même close --------------------
create or replace function public.jobradar_mes_candidatures()
returns table (
  id bigint,
  job_id uuid,
  status text,
  created_at timestamptz,
  submitted_at timestamptz,
  error_message text,
  title text,
  company_name text,
  location text,
  country text,
  remote_type text,
  apply_url text,
  source_url text,
  offre_disponible boolean,
  offre_close_le timestamptz
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    a.id,
    a.job_id,
    a.status,
    a.created_at,
    a.submitted_at,
    a.error_message,
    j.title,
    j.company_name,
    j.location,
    j.country,
    j.remote_type,
    -- Le lien vers l'employeur n'est donné que si l'offre est encore ouverte.
    case when d.dispo then j.apply_url end,
    case when d.dispo then j.source_url end,
    d.dispo,
    case when d.dispo then null else coalesce(j.job_status_changed_at, j.updated_at) end
  from public.applications a
  join public.jobs j on j.id = a.job_id
  cross join lateral (
    select (coalesce(j.is_active, false)
            and coalesce(j.is_expired, false) = false
            and j.job_status in ('active'::public.job_lifecycle_status, 'stale'::public.job_lifecycle_status)) as dispo
  ) d
  where a.user_id = auth.uid()
    and a.archived_at is null
  order by a.created_at desc nulls last;
$$;

revoke all on function public.jobradar_mes_candidatures() from public, anon;
grant execute on function public.jobradar_mes_candidatures() to authenticated;

-- 2. Archivage automatique des candidatures dont l'offre est close -------
create or replace function public.jobradar_archiver_candidatures_closes(p_delai interval default '14 days')
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_archivees int := 0;
  v_pretes int := 0;
begin
  with cibles as (
    select a.id
    from public.applications a
    join public.jobs j on j.id = a.job_id
    where a.archived_at is null
      and a.status <> 'submitted'
      and not (coalesce(j.is_active, false)
               and coalesce(j.is_expired, false) = false
               and j.job_status in ('active'::public.job_lifecycle_status, 'stale'::public.job_lifecycle_status))
      and coalesce(j.job_status_changed_at, j.updated_at, j.created_at) < now() - p_delai
  ),
  upd as (
    update public.applications a
       set archived_at = now(), updated_at = now()
      from cibles c where a.id = c.id
    returning 1
  )
  select count(*) into v_archivees from upd;

  with upd as (
    update public.jobradar_ready_applications r
       set status = 'closed', updated_at = now()
     where r.status = 'ready'
       and not exists (
         select 1 from public.jobs j
          where j.id = r.job_id
            and coalesce(j.is_active, false)
            and coalesce(j.is_expired, false) = false
            and j.job_status in ('active'::public.job_lifecycle_status, 'stale'::public.job_lifecycle_status)
            )
       and r.updated_at < now() - interval '1 day'
    returning 1
  )
  select count(*) into v_pretes from upd;

  return jsonb_build_object('candidatures_archivees', v_archivees, 'candidatures_pretes_closes', v_pretes);
end;
$$;

revoke all on function public.jobradar_archiver_candidatures_closes(interval) from public, anon, authenticated;

-- 3. Le nettoyage ne touche plus aux offres d'une candidature prête ------
do $$
declare
  v_def text := pg_get_functiondef('public.jobradar_purge_offres_expirees(integer, interval, interval, timestamptz)'::regprocedure);
  v_old text := 'and not exists (select 1 from public.recruteur_offres ro where ro.job_id = j.id)';
  v_new text := 'and not exists (select 1 from public.recruteur_offres ro where ro.job_id = j.id)
      and not exists (select 1 from public.jobradar_ready_applications ra where ra.job_id = j.id)';
begin
  if position('jobradar_ready_applications' in v_def) > 0 then
    raise notice 'purge : déjà protégée';
  elsif position(v_old in v_def) = 0 then
    raise exception 'purge : motif introuvable, rien changé';
  else
    execute replace(v_def, v_old, v_new);
  end if;
end $$;

-- 4. Cycle de vie : 30 jours sans être revue = close ----------------------
do $$
declare
  v_def text := pg_get_functiondef('public.jobradar_job_lifecycle_maintenance(integer)'::regprocedure);
  v_old text := '      and (j.expires_at is null or j.expires_at < v_now)
      and (
        j.job_source_id in (select id from tmp_live_sources)';
  v_new text := '      and (j.expires_at is null or j.expires_at < v_now
           or (coalesce(j.last_seen_at, j.scraped_at, j.created_at) < v_now - interval ''30 days''
               and not exists (select 1 from public.recruteur_offres ro where ro.job_id = j.id)))
      and (
        j.job_source_id in (select id from tmp_live_sources)';
begin
  if position('30 days' in v_def) > 0 then
    raise notice 'cycle de vie : déjà modifié';
  elsif position(v_old in v_def) = 0 then
    raise exception 'cycle de vie : motif introuvable, rien changé';
  else
    execute replace(v_def, v_old, v_new);
  end if;
end $$;

-- 5. Contrôle : tous ces compteurs doivent rester à 0 ---------------------
create or replace function public.jobradar_controle_offres_candidats()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'candidatures_sans_offre',
      (select count(*) from public.applications a where not exists (select 1 from public.jobs j where j.id = a.job_id)),
    'candidatures_pretes_sans_offre_ouvertes',
      (select count(*) from public.jobradar_ready_applications r
        where r.status = 'ready' and not exists (select 1 from public.jobs j where j.id = r.job_id)),
    'candidatures_closes_non_archivees_14j',
      (select count(*) from public.applications a join public.jobs j on j.id = a.job_id
        where a.archived_at is null and a.status <> 'submitted'
          and (not coalesce(j.is_active, false) or coalesce(j.is_expired, false))
          and coalesce(j.job_status_changed_at, j.updated_at) < now() - interval '15 days'),
    'offres_visibles_non_revues_35j',
      (select count(*) from public.jobs j
        where j.is_active and not j.is_expired
          and coalesce(j.last_seen_at, j.scraped_at, j.created_at) < now() - interval '35 days'
          and not exists (select 1 from public.recruteur_offres ro where ro.job_id = j.id)),
    'verifie_le', now()
  );
$$;

revoke all on function public.jobradar_controle_offres_candidats() from public, anon, authenticated;

-- Planification : chaque nuit à 1 h 30 UTC (après le cycle de vie).
do $$
begin
  if exists (select 1 from cron.job where jobname = 'jobradar_archiver_candidatures_closes') then
    perform cron.unschedule('jobradar_archiver_candidatures_closes');
  end if;
  perform cron.schedule('jobradar_archiver_candidatures_closes', '30 1 * * *',
    'select public.jobradar_archiver_candidatures_closes()');
end $$;

commit;
