-- Mesure de l'entonnoir JobRadar (19/12/2026) : visite d'une page d'offres,
-- clic sur « Créer mon alerte », compte créé, alerte créée. Compteurs par jour,
-- étape et source (meta, google, whatsapp, direct...), sans aucune donnée
-- personnelle : pas d'identifiant, pas d'adresse IP, pas de cookie. L'agent
-- qualité lit private.jobradar_entonnoir(jours).
begin;

create table if not exists public.jobradar_mesure_jour (
  jour date not null default (now() at time zone 'utc')::date,
  etape text not null,
  source text not null default 'direct',
  n integer not null default 0,
  primary key (jour, etape, source)
);

alter table public.jobradar_mesure_jour enable row level security;
revoke all on public.jobradar_mesure_jour from anon, authenticated;

create or replace function public.jobradar_mesure(p_etape text, p_source text default 'direct')
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_etape text := lower(btrim(coalesce(p_etape, '')));
  v_source text := left(regexp_replace(lower(coalesce(nullif(btrim(p_source), ''), 'direct')), '[^a-z0-9_-]', '', 'g'), 24);
begin
  if v_etape not in ('visite_offres', 'visite_offre', 'clic_alerte', 'page_inscription', 'compte_cree', 'alerte_creee') then
    return;
  end if;
  if v_source = '' then
    v_source := 'direct';
  end if;
  insert into public.jobradar_mesure_jour as m (jour, etape, source, n)
  values ((now() at time zone 'utc')::date, v_etape, v_source, 1)
  on conflict (jour, etape, source) do update set n = m.n + 1
  where m.n < 1000000;
end;
$$;

revoke all on function public.jobradar_mesure(text, text) from public;
grant execute on function public.jobradar_mesure(text, text) to anon, authenticated;

create schema if not exists private;

-- Entonnoir par jour et par source, avec les comptes réellement créés
-- (auth.users) pour recouper les compteurs du navigateur.
create or replace function private.jobradar_entonnoir(p_jours integer default 7)
returns table (
  jour date,
  source text,
  visites integer,
  clics_alerte integer,
  pages_inscription integer,
  comptes_navigateur integer,
  alertes_creees integer,
  comptes_base integer,
  taux_visite_compte_pct numeric
)
language sql
security definer
set search_path to 'public'
as $$
  with m as (
    select jour, source,
      sum(n) filter (where etape in ('visite_offres', 'visite_offre'))::int as visites,
      sum(n) filter (where etape = 'clic_alerte')::int as clics_alerte,
      sum(n) filter (where etape = 'page_inscription')::int as pages_inscription,
      sum(n) filter (where etape = 'compte_cree')::int as comptes_navigateur,
      sum(n) filter (where etape = 'alerte_creee')::int as alertes_creees
    from public.jobradar_mesure_jour
    where jour >= (now() at time zone 'utc')::date - greatest(p_jours, 1)
    group by jour, source
  ),
  u as (
    select (created_at at time zone 'utc')::date as jour, count(*)::int as comptes_base
    from auth.users
    where created_at >= now() - make_interval(days => greatest(p_jours, 1) + 1)
    group by 1
  )
  select m.jour, m.source,
    coalesce(m.visites, 0), coalesce(m.clics_alerte, 0), coalesce(m.pages_inscription, 0),
    coalesce(m.comptes_navigateur, 0), coalesce(m.alertes_creees, 0),
    u.comptes_base,
    case when coalesce(m.visites, 0) > 0
      then round(100.0 * coalesce(m.comptes_navigateur, 0) / m.visites, 1) end
  from m left join u on u.jour = m.jour
  order by m.jour desc, m.source;
$$;

revoke all on function private.jobradar_entonnoir(integer) from public, anon, authenticated;

commit;
