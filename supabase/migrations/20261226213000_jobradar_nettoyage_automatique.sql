-- Appliquée en production le 26/12/2026 à 20 h 33, accord de Dieudonné à 20 h 27.
-- JobRadar : nettoyage automatique des offres (26/12/2026)
-- Demande de Dieudonné, 26/12 20 h 09 : « mettre en place un système de nettoyage
-- automatique qui agit quand c'est nécessaire ».
--
-- Pour toutes les sources et tous les pays, sans personne et sans coût :
-- 1. À chaque collecte, la date limite écrite dans l'annonce compte
--    (migration 20261226190000), et l'ancienne date est gardée (jobradar_dates_lues).
-- 2. Chaque heure, les offres à la date passée sont fermées (fonction existante).
--    Chaque jour, on ferme aussi les pages retirées chez la source et les doublons
--    certains. On ferme, on n'efface pas ici.
-- 3. Garde-fous : une source en panne ne perd aucune offre; un passage qui veut
--    fermer bien plus que prévu s'arrête pour cette source et prévient.
-- 4. Journal par source et par raison : jobradar_nettoyage_journal.
--
-- Retour arrière : rollback/rollback_20261226213000_jobradar_nettoyage_automatique.sql

begin;

-- ---------------------------------------------------------------- tables
create table if not exists public.jobradar_dates_lues (
  external_id text primary key,
  job_source_id uuid,
  date_lue date not null,
  date_remplacee timestamptz,
  lue_le timestamptz not null default now()
);
comment on table public.jobradar_dates_lues is
  'Date limite lue dans le texte d''une offre et date automatique qu''elle remplace (sert de sauvegarde).';

create table if not exists public.jobradar_sources_garde (
  job_source_id uuid primary key references public.job_sources(id) on delete cascade,
  pris_le timestamptz,
  prevues int not null default 0,
  ouvertes int not null default 0,
  retenue_le timestamptz,
  retenue_nb int,
  liberee_jusqu_a timestamptz,
  lecture_suspendue_le timestamptz
);
comment on table public.jobradar_sources_garde is
  'Garde-fou du nettoyage par source : fermetures prévues pour la journée, retenue en cours, lecture de date suspendue.';

create table if not exists public.jobradar_verifications (
  job_id uuid primary key references public.jobs(id) on delete cascade,
  hote text,
  statut int,
  verifie_le timestamptz not null default now(),
  absences int not null default 0,
  absente_depuis timestamptz
);
comment on table public.jobradar_verifications is
  'Dernière vérification de la page d''origine d''une offre qui n''est plus revue chez sa source.';

create table if not exists public.jobradar_fermetures (
  job_id uuid primary key references public.jobs(id) on delete cascade,
  job_source_id uuid,
  raison text not null check (raison in ('page_retiree', 'doublon')),
  garde_id uuid,
  ferme_le timestamptz not null default now()
);
create index if not exists jobradar_fermetures_source_idx on public.jobradar_fermetures (job_source_id, raison, ferme_le);
comment on table public.jobradar_fermetures is
  'Offres fermées par le nettoyage; une collecte ne les rouvre pas tant que la raison tient.';

create table if not exists public.jobradar_nettoyage_journal (
  id bigint generated always as identity primary key,
  passe_le timestamptz not null default now(),
  source_code text not null,
  raison text not null,
  nb int not null,
  ouvertes int,
  statut text not null default 'fait' check (statut in ('fait', 'reporte', 'retenu', 'passage')),
  note text
);
create index if not exists jobradar_nettoyage_journal_passe_idx on public.jobradar_nettoyage_journal (passe_le desc);
comment on table public.jobradar_nettoyage_journal is
  'Journal du nettoyage : nombre fermé ou corrigé, par source et par raison. Une ligne « passage » par passage.';

do $do$
declare t text;
begin
  foreach t in array array['jobradar_dates_lues','jobradar_sources_garde','jobradar_verifications','jobradar_fermetures','jobradar_nettoyage_journal'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $do$;

-- ------------------------------------------- lecture de la date, avec trace
create or replace function public.jobradar_trg_date_limite_ecrite()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_date date;
  v_fin timestamptz;
begin
  v_date := public.jobradar_date_limite_ecrite(
    coalesce(new.description_text, new.description_html),
    coalesce(new.published_at, new.posted_at, new.created_at, now())::date);
  if v_date is null then return new; end if;
  -- Une offre déposée par un recruteur sur JobRadar : c'est lui qui fixe sa date.
  if exists (select 1 from public.job_sources s where s.id = new.job_source_id and s.code = 'jobradar_recruteurs') then return new; end if;
  -- Lecture suspendue pour cette source par le garde-fou.
  if exists (select 1 from public.jobradar_sources_garde g
             where g.job_source_id = new.job_source_id and g.lecture_suspendue_le is not null) then
    return new;
  end if;
  -- Fin du jour annoncé.
  v_fin := ((v_date + 1)::timestamp at time zone 'UTC') - interval '1 second';
  if new.expires_at is null or v_fin < new.expires_at then
    if new.external_id is not null then
      insert into public.jobradar_dates_lues (external_id, job_source_id, date_lue, date_remplacee)
      values (new.external_id, new.job_source_id, v_date, new.expires_at)
      on conflict (external_id) do update
        set date_lue = excluded.date_lue
        where public.jobradar_dates_lues.date_lue is distinct from excluded.date_lue;
    end if;
    new.expires_at := v_fin;
  end if;
  new.is_expired := new.expires_at <= now();
  return new;
exception when others then
  -- Lire une date ne doit jamais bloquer la collecte.
  return new;
end;
$fn$;

-- L'ordre est alphabétique : après trg_set_job_expires_at, avant trg_sync_is_expired.
drop trigger if exists trg_set_job_expires_at_texte on public.jobs;
create trigger trg_set_job_expires_at_texte
  before insert or update of description_text, description_html, expires_at, published_at, posted_at, scraped_at, created_at, job_source_id
  on public.jobs
  for each row execute function public.jobradar_trg_date_limite_ecrite();

-- ------------------------------- une offre fermée n'est pas rouverte par la collecte
create or replace function public.jobradar_trg_tenir_fermee()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_f public.jobradar_fermetures;
begin
  if not (new.is_active or new.job_status in ('active', 'stale')) then return new; end if;

  -- Date passée et déjà fermée : la collecte ne la remet pas « active » chaque heure.
  if old.job_status = 'expired' and new.expires_at <= now() then
    new.is_active := false; new.is_expired := true; new.job_status := 'expired';
    return new;
  end if;

  select * into v_f from public.jobradar_fermetures where job_id = new.id;
  if not found then return new; end if;
  if (v_f.raison = 'doublon' and exists (
        select 1 from public.jobs k
        where k.id = v_f.garde_id and k.is_active and not k.is_expired))
     or (v_f.raison = 'page_retiree' and coalesce(new.last_seen_at, '-infinity') <= v_f.ferme_le) then
    new.is_active := false; new.is_expired := true; new.job_status := 'expired';
  else
    -- L'autre exemplaire a fermé, ou la source republie l'offre : elle peut rouvrir.
    delete from public.jobradar_fermetures where job_id = new.id;
  end if;
  return new;
exception when others then
  return new;
end;
$fn$;

drop trigger if exists trg_tenir_fermee on public.jobs;
create trigger trg_tenir_fermee
  before update of is_active, is_expired, job_status, expires_at on public.jobs
  for each row execute function public.jobradar_trg_tenir_fermee();

-- --------------------------------------------- signal, une fois par jour et par source
create or replace function public.jobradar_nettoyage_signaler(p_source uuid, p_code text, p_raison text, p_nb int, p_ouvertes int)
returns void
language plpgsql
set search_path to 'public', 'pg_temp'
as $fn$
declare v_source text;
begin
  select code into v_source from public.job_sources where id = p_source;
  if exists (select 1 from public.jobradar_health_events e
             where e.code = p_code and e.details->>'code' = v_source and e.created_at > now() - interval '20 hours') then
    return;
  end if;
  insert into public.jobradar_health_events (level, code, details)
  values ('critical', p_code, jsonb_build_object('code', v_source, 'raison', p_raison, 'offres', p_nb, 'ouvertes', p_ouvertes));
  insert into public.jobradar_nettoyage_journal (source_code, raison, nb, ouvertes, statut, note)
  values (v_source, p_raison, p_nb, p_ouvertes, 'retenu', 'bien plus que prévu : rien fermé, alerte envoyée');
end;
$fn$;

-- Après contrôle, laisse passer une source retenue pendant quelques heures.
create or replace function public.jobradar_nettoyage_liberer(p_source_code text, p_heures int default 24)
returns void
language sql
set search_path to 'public', 'pg_temp'
as $fn$
  update public.jobradar_sources_garde g
  set liberee_jusqu_a = now() + make_interval(hours => p_heures), retenue_le = null, retenue_nb = null
  from public.job_sources s
  where s.id = g.job_source_id and s.code = p_source_code;
$fn$;

-- Garde-fou des dates passées, appelé chaque heure avant la fermeture : une source
-- dont les fermetures dépassent la prévision du matin de plus de 10 % est retenue.
create or replace function public.jobradar_nettoyage_garde_dates()
returns int
language plpgsql
set search_path to 'public', 'pg_temp'
as $fn$
declare r record; v_n int := 0;
begin
  for r in
    with a_fermer as (
      select j.job_source_id, count(*)::int as n
      from public.jobs j
      where j.job_status in ('active', 'stale') and j.is_active
        and j.expires_at < now() and j.expires_at > j.created_at
        and j.created_at < now() - interval '24 hours'
      group by 1
    ), fermees as (
      select j.job_source_id, count(distinct j.id)::int as n
      from public.job_status_transitions t
      join public.jobs j on j.id = t.job_id
      join public.jobradar_sources_garde g on g.job_source_id = j.job_source_id
      where t.reason = 'expiry_signal' and t.triggered_at > g.pris_le
        and j.expires_at > j.created_at and j.created_at < g.pris_le
      group by 1
    )
    select g.*, a.n + coalesce(f.n, 0) as total
    from public.jobradar_sources_garde g
    left join a_fermer a on a.job_source_id = g.job_source_id
    left join fermees f on f.job_source_id = g.job_source_id
  loop
    if r.total > r.prevues + greatest(15, ceil(r.ouvertes * 0.10))
       and r.pris_le > now() - interval '30 hours'
       and coalesce(r.liberee_jusqu_a, '-infinity') < now() then
      update public.jobradar_sources_garde
      set retenue_le = coalesce(retenue_le, now()), retenue_nb = r.total
      where job_source_id = r.job_source_id;
      perform public.jobradar_nettoyage_signaler(r.job_source_id, 'nettoyage_retenu', 'date_passee', r.total, r.ouvertes);
      v_n := v_n + 1;
    elsif r.retenue_le is not null and r.pris_le > now() - interval '30 hours' then
      update public.jobradar_sources_garde set retenue_le = null, retenue_nb = null
      where job_source_id = r.job_source_id;
    end if;
  end loop;
  return v_n;
end;
$fn$;

-- ------------------------------------------------------ le passage de chaque jour
create or replace function public.jobradar_nettoyage_quotidien()
returns jsonb
language plpgsql
set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_now timestamptz := now();
  v_depuis timestamptz;
  v_retirees int := 0;
  v_doublons int := 0;
  v_reportes int := 0;
  v_retenues int := 0;
  v_dates int := 0;
  v_passees int := 0;
  r record;
begin
  -- Un seul passage à la fois.
  if not pg_try_advisory_xact_lock(hashtext('jobradar_nettoyage')) then
    return jsonb_build_object('ok', false, 'raison', 'deja_en_cours');
  end if;
  select coalesce(max(passe_le), v_now - interval '24 hours') into v_depuis
  from public.jobradar_nettoyage_journal where statut = 'passage';

  create temporary table tmp_ouvertes on commit drop as
  select j.job_source_id, count(*)::int as n
  from public.jobs j where j.is_active and not j.is_expired group by 1;

  -- Offres auxquelles quelqu'un tient : jamais fermées par ce passage.
  create temporary table tmp_protegees on commit drop as
  select a.job_id from public.applications a where a.job_id is not null
  union select d.job_id from public.cc_application_drafts d where d.job_id is not null
  union select s.job_id from public.saved_jobs s where s.job_id is not null
  union select ro.job_id from public.recruteur_offres ro where ro.job_id is not null;

  -- 1. Lecture des dates : si la moitié des nouvelles offres d'une source naissent
  --    « passées », c'est notre lecture qui se trompe. On la suspend, on rend les dates.
  for r in
    select j.job_source_id, count(*)::int as neuves,
           count(*) filter (where d.date_lue < v_now::date)::int as passees
    from public.jobs j
    left join public.jobradar_dates_lues d on d.external_id = j.external_id
    where j.created_at > v_now - interval '3 days'
    group by 1
    having count(*) filter (where d.date_lue < v_now::date) >= 10
       and count(*) filter (where d.date_lue < v_now::date) > count(*) * 0.5
  loop
    insert into public.jobradar_sources_garde (job_source_id, lecture_suspendue_le)
    values (r.job_source_id, v_now)
    on conflict (job_source_id) do update set lecture_suspendue_le = excluded.lecture_suspendue_le;
    update public.jobs j
    set expires_at = d.date_remplacee, is_active = true, is_expired = false, job_status = 'active'
    from public.jobradar_dates_lues d
    where d.external_id = j.external_id and j.job_source_id = r.job_source_id
      and d.date_lue < v_now::date and (d.date_remplacee is null or d.date_remplacee > v_now);
    perform public.jobradar_nettoyage_signaler(r.job_source_id, 'nettoyage_lecture_suspendue', 'date_lue', r.passees, r.neuves);
    v_retenues := v_retenues + 1;
  end loop;

  -- 2. Pages retirées : absentes à deux lectures espacées, chez un site qui répond
  --    normalement pour d'autres offres.
  create temporary table tmp_retirees on commit drop as
  with hotes as (
    select hote, count(*) as n, count(*) filter (where statut in (404, 410)) as absents,
           count(*) filter (where statut between 200 and 399) as presents
    from public.jobradar_verifications
    where verifie_le > v_now - interval '8 days' group by 1
  )
  select j.id, j.job_source_id,
         row_number() over (partition by j.job_source_id order by v.absente_depuis, j.id) as rang,
         count(*) over (partition by j.job_source_id) as total
  from public.jobradar_verifications v
  join public.jobs j on j.id = v.job_id
  join hotes h on h.hote = v.hote
  where v.absences >= 2
    and j.is_active and not j.is_expired
    and coalesce(j.last_seen_at, j.scraped_at, j.created_at) < v.absente_depuis
    and h.presents > 0 and h.absents < h.n * 0.6
    and not exists (select 1 from tmp_protegees p where p.job_id = j.id);

  -- 3. Doublons certains : même lien d'origine et même titre. Un lien partagé par
  --    des titres différents est une page générale : on n'y touche pas.
  create temporary table tmp_doublons on commit drop as
  with o as (
    select j.id, j.job_source_id, j.apply_url, j.titre_norm,
           first_value(j.id) over w as garde_id,
           row_number() over w as rang_copie,
           exists (select 1 from tmp_protegees p where p.job_id = j.id) as protegee
    from public.jobs j
    where j.is_active and not j.is_expired
      and j.apply_url ~ '^https?://[^/]+/.{4,}' and coalesce(j.titre_norm, '') <> ''
    window w as (partition by j.apply_url
                 order by exists (select 1 from tmp_protegees p where p.job_id = j.id) desc,
                          coalesce(j.last_seen_at, j.scraped_at, j.created_at) desc,
                          j.created_at desc, j.id)
  ), liens as (
    select apply_url from o group by 1 having count(*) > 1 and count(distinct titre_norm) = 1
  )
  select o.id, o.job_source_id, o.garde_id,
         row_number() over (partition by o.job_source_id order by o.rang_copie desc, o.id) as rang,
         count(*) over (partition by o.job_source_id) as total
  from o join liens l on l.apply_url = o.apply_url
  where o.rang_copie > 1 and not o.protegee
    and not exists (select 1 from tmp_retirees t where t.id = o.id);

  -- Pages retirées : 10 % au plus d'une source par jour; au-delà de 30 %, on s'arrête.
  for r in
    select t.job_source_id, max(t.total)::int as total, max(o.n) as ouvertes,
           greatest(5, ceil(max(o.n) * 0.10))::int
             - (select count(*)::int from public.jobradar_fermetures f
                where f.job_source_id = t.job_source_id and f.raison = 'page_retiree'
                  and f.ferme_le > v_now - interval '20 hours') as place,
           (select g.liberee_jusqu_a from public.jobradar_sources_garde g where g.job_source_id = t.job_source_id) as liberee
    from tmp_retirees t join tmp_ouvertes o on o.job_source_id = t.job_source_id
    group by 1
  loop
    if r.total > greatest(15, r.ouvertes * 0.30) and coalesce(r.liberee, '-infinity') < v_now then
      delete from tmp_retirees where job_source_id = r.job_source_id;
      perform public.jobradar_nettoyage_signaler(r.job_source_id, 'nettoyage_retenu', 'page_retiree', r.total, r.ouvertes);
      v_retenues := v_retenues + 1;
    elsif r.total > greatest(r.place, 0) then
      delete from tmp_retirees where job_source_id = r.job_source_id and rang > greatest(r.place, 0);
      insert into public.jobradar_nettoyage_journal (passe_le, source_code, raison, nb, ouvertes, statut, note)
      select v_now, s.code, 'page_retiree', r.total - greatest(r.place, 0), r.ouvertes, 'reporte', 'suite au prochain passage'
      from public.job_sources s where s.id = r.job_source_id;
      v_reportes := v_reportes + r.total - greatest(r.place, 0);
    end if;
  end loop;

  -- Doublons : un exemplaire reste toujours ouvert; 25 % au plus d'une source par jour.
  for r in
    select t.job_source_id, max(t.total)::int as total, max(o.n) as ouvertes,
           greatest(5, ceil(max(o.n) * 0.25))::int
             - (select count(*)::int from public.jobradar_fermetures f
                where f.job_source_id = t.job_source_id and f.raison = 'doublon'
                  and f.ferme_le > v_now - interval '20 hours') as place
    from tmp_doublons t join tmp_ouvertes o on o.job_source_id = t.job_source_id
    group by 1
  loop
    if r.total > greatest(r.place, 0) then
      delete from tmp_doublons where job_source_id = r.job_source_id and rang > greatest(r.place, 0);
      insert into public.jobradar_nettoyage_journal (passe_le, source_code, raison, nb, ouvertes, statut, note)
      select v_now, s.code, 'doublon', r.total - greatest(r.place, 0), r.ouvertes, 'reporte', 'suite au prochain passage'
      from public.job_sources s where s.id = r.job_source_id;
      v_reportes := v_reportes + r.total - greatest(r.place, 0);
    end if;
  end loop;

  -- 4. Fermer. Rien n'est effacé.
  insert into public.jobradar_fermetures (job_id, job_source_id, raison, garde_id, ferme_le)
  select id, job_source_id, 'page_retiree', null::uuid, v_now from tmp_retirees
  union all
  select id, job_source_id, 'doublon', garde_id, v_now from tmp_doublons
  on conflict (job_id) do update set raison = excluded.raison, garde_id = excluded.garde_id, ferme_le = excluded.ferme_le;

  insert into public.job_status_transitions (job_id, from_status, to_status, reason, triggered_at)
  select j.id, j.job_status, 'expired'::public.job_lifecycle_status, 'nettoyage_' || f.raison, v_now
  from public.jobradar_fermetures f join public.jobs j on j.id = f.job_id
  where f.ferme_le = v_now;

  update public.jobs j
  set is_active = false, is_expired = true, job_status = 'expired',
      job_status_changed_at = v_now, updated_at = v_now
  from public.jobradar_fermetures f
  where f.job_id = j.id and f.ferme_le = v_now;

  -- 5. Journal, par source et par raison, depuis le passage précédent.
  insert into public.jobradar_nettoyage_journal (passe_le, source_code, raison, nb, ouvertes)
  select v_now, s.code, x.raison, x.n, o.n
  from (
    select f.job_source_id, f.raison, count(*)::int as n
    from public.jobradar_fermetures f where f.ferme_le = v_now group by 1, 2
    union all
    select j.job_source_id, 'date_passee', count(distinct j.id)::int
    from public.job_status_transitions t join public.jobs j on j.id = t.job_id
    where t.reason = 'expiry_signal' and t.triggered_at > v_depuis
      and j.expires_at > j.created_at and j.job_status = 'expired'
    group by 1
    union all
    select d.job_source_id, 'date_corrigee', count(*)::int
    from public.jobradar_dates_lues d
    where d.lue_le > v_depuis and d.date_lue >= v_now::date group by 1
  ) x
  join public.job_sources s on s.id = x.job_source_id
  left join tmp_ouvertes o on o.job_source_id = x.job_source_id;

  select coalesce(sum(nb) filter (where raison = 'page_retiree'), 0),
         coalesce(sum(nb) filter (where raison = 'doublon'), 0),
         coalesce(sum(nb) filter (where raison = 'date_passee'), 0),
         coalesce(sum(nb) filter (where raison = 'date_corrigee'), 0)
    into v_retirees, v_doublons, v_passees, v_dates
  from public.jobradar_nettoyage_journal where passe_le = v_now and statut = 'fait';

  -- 6. Prévision des fermetures du jour, base du garde-fou des dates. Les offres
  --    dont la date est déjà passée n'y sont pas : elles restent à expliquer.
  insert into public.jobradar_sources_garde (job_source_id, pris_le, prevues, ouvertes)
  select j.job_source_id, v_now,
         count(*) filter (where j.expires_at between v_now and v_now + interval '25 hours'),
         count(*)
  from public.jobs j where j.is_active and not j.is_expired group by 1
  on conflict (job_source_id) do update
    set pris_le = excluded.pris_le, prevues = excluded.prevues, ouvertes = excluded.ouvertes;

  -- 7. Garder les tables petites.
  delete from public.jobradar_dates_lues d
  where d.lue_le < v_now - interval '2 days'
    and not exists (select 1 from public.jobs j where j.external_id = d.external_id);
  delete from public.jobradar_nettoyage_journal where passe_le < v_now - interval '120 days';

  insert into public.jobradar_nettoyage_journal (passe_le, source_code, raison, nb, ouvertes, statut, note)
  values (v_now, 'toutes', 'passage', v_retirees + v_doublons + v_passees,
          (select count(*)::int from public.jobs where is_active and not is_expired), 'passage',
          format('dates passées %s, pages retirées %s, doublons %s, dates corrigées %s, reportées %s, sources retenues %s',
                 v_passees, v_retirees, v_doublons, v_dates, v_reportes, v_retenues));

  return jsonb_build_object('ok', true, 'dates_passees', v_passees, 'pages_retirees', v_retirees,
    'doublons', v_doublons, 'dates_corrigees', v_dates, 'reportees', v_reportes, 'sources_retenues', v_retenues);
end;
$fn$;

-- ----------------------------------- vérification des pages d'origine (fonction serveur)
create or replace function public.jobradar_offres_a_verifier(p_limite int default 30)
returns table (id uuid, url text)
language sql
set search_path to 'public', 'pg_temp'
as $fn$
  with c as (
    select j.id, coalesce(nullif(j.source_url, ''), j.apply_url) as url,
           coalesce(v.absences, 0) as absences,
           coalesce(j.last_seen_at, j.scraped_at, j.created_at) as vue
    from public.jobs j
    join public.job_sources s on s.id = j.job_source_id
    left join public.jobradar_verifications v on v.job_id = j.id
    where j.is_active and not j.is_expired
      and s.code not in ('adzuna_api', 'jobradar_recruteurs')  -- Adzuna : sa liste est relue en entier
      and coalesce(j.last_seen_at, j.scraped_at, j.created_at) < now() - interval '36 hours'
      and (v.job_id is null
           or (v.absences = 1 and v.verifie_le < now() - interval '20 hours')
           or (v.absences = 0 and v.verifie_le < now() - interval '4 days'))
  ), r as (
    select c.*, row_number() over (partition by split_part(split_part(c.url, '://', 2), '/', 1)
                                   order by c.absences desc, c.vue) as rang
    from c where c.url ~* '^https?://[a-z0-9.-]+\.[a-z]{2,}/'
  )
  select r.id, r.url from r where r.rang <= 3
  order by r.absences desc, r.rang, r.vue
  limit least(greatest(p_limite, 1), 40);
$fn$;

create or replace function public.jobradar_noter_verifications(p_resultats jsonb)
returns int
language sql
set search_path to 'public', 'pg_temp'
as $fn$
  with x as (
    select (e->>'id')::uuid as id, left(e->>'hote', 200) as hote, (e->>'statut')::int as statut
    from jsonb_array_elements(p_resultats) e
  ), ecrites as (
    insert into public.jobradar_verifications as v (job_id, hote, statut, verifie_le, absences, absente_depuis)
    select x.id, x.hote, x.statut, now(),
           case when x.statut in (404, 410) then 1 else 0 end,
           case when x.statut in (404, 410) then now() end
    from x join public.jobs j on j.id = x.id
    on conflict (job_id) do update set
      hote = excluded.hote, statut = excluded.statut, verifie_le = excluded.verifie_le,
      -- Un blocage ou une panne du site (403, 429, 5xx, 0) ne dit rien sur l'offre.
      absences = case when excluded.statut in (404, 410) then v.absences + 1
                      when excluded.statut between 200 and 399 then 0 else v.absences end,
      absente_depuis = case when excluded.statut in (404, 410) then coalesce(v.absente_depuis, now())
                            when excluded.statut between 200 and 399 then null else v.absente_depuis end
    returning 1
  )
  select count(*)::int from ecrites;
$fn$;

do $do$
declare f text;
begin
  foreach f in array array[
    'jobradar_nettoyage_signaler(uuid,text,text,int,int)', 'jobradar_nettoyage_liberer(text,int)',
    'jobradar_nettoyage_garde_dates()', 'jobradar_nettoyage_quotidien()',
    'jobradar_offres_a_verifier(int)', 'jobradar_noter_verifications(jsonb)',
    'jobradar_trg_date_limite_ecrite()', 'jobradar_trg_tenir_fermee()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $do$;

-- Point de départ du journal : le premier passage compte à partir d'ici.
insert into public.jobradar_nettoyage_journal (source_code, raison, nb, statut, note)
values ('toutes', 'passage', 0, 'passage', 'installation');

-- ------------------------------------------ fonctions existantes, deux retouches
create table if not exists private.jobradar_versions_fonctions (
  nom text not null, definition text not null, garde_le timestamptz not null default now()
);
insert into private.jobradar_versions_fonctions (nom, definition)
select p.proname, pg_get_functiondef(p.oid) from pg_proc p
where p.pronamespace = 'public'::regnamespace
  and p.proname in ('jobradar_job_lifecycle_maintenance', 'jobradar_purge_offres_expirees');

do $do$
declare v text; a text; b text;
begin
  -- a) Fermeture de chaque heure : le garde-fou passe d'abord, une source retenue
  --    attend; une source « vivante » est une source qui rapporte des offres.
  v := replace(pg_get_functiondef('public.jobradar_job_lifecycle_maintenance(integer)'::regprocedure), chr(13), '');
  a := v;
  v := replace(v, '  -- 1. Signal d''expiration explicite.
', '  -- 0. Garde-fou du nettoyage (26/12/2026).
  perform public.jobradar_nettoyage_garde_dates();

  -- 1. Signal d''expiration explicite.
');
  if v = a then raise exception 'retouche a1 impossible'; end if; b := v;
  v := replace(v, 'where j.job_status <> ''expired''::public.job_lifecycle_status
', 'where j.job_status <> ''expired''::public.job_lifecycle_status
      and not exists (select 1 from public.jobradar_sources_garde g
                      where g.job_source_id = j.job_source_id and g.retenue_le is not null)
');
  if v = b then raise exception 'retouche a2 impossible'; end if; b := v;
  v := replace(v, 'and coalesce(r.ok, r.status = ''success'')
', 'and coalesce(r.ok, r.status = ''success'')
    and coalesce(r.fetched_count, 0) > 0
');
  if v = b then raise exception 'retouche a3 impossible'; end if;
  execute v;

  -- b) Ménage de la base : le silence d'une source en panne ne compte pas. Le délai
  --    « plus revue » repart quand elle revient (leçon du 9 novembre). Au bout de
  --    21 jours sans retour, l'offre peut partir.
  v := replace(pg_get_functiondef('public.jobradar_purge_offres_expirees(integer,interval,interval,timestamptz)'::regprocedure), chr(13), '');
  a := v;
  v := replace(v, '  rangs as (
', '  passages as (
    select r.job_source_id, r.started_at,
           lag(r.started_at) over (partition by r.job_source_id order by r.started_at) as avant
    from public.job_source_runs r
    where r.run_kind = ''ingest'' and coalesce(r.ok, r.status = ''success'')
      and coalesce(r.fetched_count, 0) > 0
      and r.started_at > now() - interval ''28 days''
  ),
  sante as (
    select job_source_id,
           case when max(started_at) < now() - interval ''24 hours'' then now()
                else max(started_at) filter (where started_at - avant > interval ''24 hours'') end as reprise
    from passages group by 1
  ),
  rangs as (
');
  if v = a then raise exception 'retouche b1 impossible'; end if; b := v;
  v := replace(v, '    left join rangs r on r.id = j.id
', '    left join rangs r on r.id = j.id
    left join sante h on h.job_source_id = j.job_source_id
');
  if v = b then raise exception 'retouche b2 impossible'; end if; b := v;
  v := replace(v, 'else greatest(coalesce(j.last_seen_at, j.scraped_at, j.updated_at, j.created_at), v_reprise)
', 'else greatest(coalesce(j.last_seen_at, j.scraped_at, j.updated_at, j.created_at), v_reprise,
                                case when h.job_source_id is not null and h.reprise is null then null
                                     else least(coalesce(h.reprise, now()),
                                                coalesce(j.last_seen_at, j.scraped_at, j.updated_at, j.created_at) + interval ''21 days'') end)
');
  if v = b then raise exception 'retouche b3 impossible'; end if; b := v;
  v := replace(v, 'and not exists (select 1 from protegees p where p.job_id = j.id)
', 'and not exists (select 1 from protegees p where p.job_id = j.id)
      and not exists (select 1 from public.jobradar_sources_garde g
                      where g.job_source_id = j.job_source_id and g.retenue_le is not null)
      and not exists (select 1 from public.jobradar_dates_lues d
                      where d.external_id = j.external_id and d.lue_le > now() - interval ''1 day'')
');
  if v = b then raise exception 'retouche b4 impossible'; end if;
  execute v;
end $do$;

-- ------------------------------------------------------------ tâches planifiées
-- 5 h 35 (temps universel), avant l'envoi des alertes du matin.
select cron.schedule('jobradar_nettoyage_quotidien', '35 5 * * *', 'select public.jobradar_nettoyage_quotidien();');
-- heal_expired_jobs_daily fermait sans garde-fou : en pause, pas supprimée.
select cron.alter_job(jobid, active := false) from cron.job where jobname = 'heal_expired_jobs_daily';
-- Lecture des pages d'origine, toutes les 10 minutes.
select cron.schedule('jobradar_verifier_pages', '6-59/10 * * * *', $cron$
  select net.http_post(
    url := 'https://fygsoucyzmfainnbdpvw.supabase.co/functions/v1/jobradar_verifier_pages',
    headers := jsonb_build_object('Content-Type', 'application/json',
                 'x-cron-secret', (select value from private.app_secrets where key = 'CRON_SECRET')),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000);
$cron$);

commit;
