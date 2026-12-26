-- Plan du site des offres : sans les extraits coupés d'Adzuna.
-- À APPLIQUER avec la mise en ligne qui contient la règle MIN_CUT_TEXT_TO_INDEX de
-- src/PublicJobDetailPage.tsx. Retour : supabase/rollback/rollback_20261226210000_*.sql
--
-- Le 26/12/2026, 3 731 des 12 326 fiches annoncées à Google étaient de courts extraits
-- coupés, dont 3 695 d'Adzuna. Leur fiche passe en noindex : le plan du site ne doit
-- plus les annoncer.
--
-- On écarte la source plutôt que de relire chaque texte : relire les textes ajoute
-- plusieurs secondes sur la petite base gratuite, et le rôle public est coupé à 3 s.
begin;

create or replace function public.jobradar_public_sitemap_page(p_after uuid default null::uuid, p_limit integer default 50000)
returns table(id uuid, updated_at timestamptz)
language plpgsql
stable security definer
set search_path to 'public'
as $function$
begin
  return query
  select j.id, j.updated_at
  from jobs j
  where
    j.is_active = true
      and j.is_expired = false
      and (j.quality_status = 'ok' or j.quality_status is null)
      and j.title is not null and btrim(j.title) <> ''
      and j.company_name is not null and btrim(j.company_name) <> ''
      and coalesce(nullif(btrim(j.description_text), ''), nullif(btrim(j.official_desc), '')) is not null
      and coalesce(j.posted_at, j.created_at) is not null
      and (
        nullif(btrim(j.location), '') is not null
        or (
          lower(coalesce(j.remote_type, '')) like '%remote%'
          and lower(coalesce(j.remote_type, '')) not like '%hybrid%'
        )
      )
      and (j.expires_at is null or j.expires_at > now())
      and j.job_source_id is distinct from (select s.id from job_sources s where s.code = 'adzuna_api')
    and (p_after is null or j.id > p_after)
  order by j.id
  limit least(greatest(coalesce(p_limit, 50000), 1), 50000);
end;
$function$;

create or replace function public.jobradar_public_sitemap_chunk_bounds(p_chunk_size integer default 50000)
returns table(after_id uuid)
language plpgsql
stable security definer
set search_path to 'public'
as $function$
begin
  return query
  with numbered as (
    select j.id, row_number() over (order by j.id) as rn
    from jobs j
    where
    j.is_active = true
      and j.is_expired = false
      and (j.quality_status = 'ok' or j.quality_status is null)
      and j.title is not null and btrim(j.title) <> ''
      and j.company_name is not null and btrim(j.company_name) <> ''
      and coalesce(nullif(btrim(j.description_text), ''), nullif(btrim(j.official_desc), '')) is not null
      and j.posted_at is not null
      and (
        nullif(btrim(j.location), '') is not null
        or (
          lower(coalesce(j.remote_type, '')) like '%remote%'
          and lower(coalesce(j.remote_type, '')) not like '%hybrid%'
        )
      )
      and (j.expires_at is null or j.expires_at > now())
      and j.job_source_id is distinct from (select s.id from job_sources s where s.code = 'adzuna_api')
  )
  select numbered.id
  from numbered
  where rn % greatest(coalesce(p_chunk_size, 50000), 1) = 0
  order by numbered.id;
end;
$function$;

commit;
