-- JobRadar, 11/12/2026 : offres gratuites et sans compte (audit du 11/12, action 2).
-- Ajout pur : deux fonctions de lecture, aucune table, aucune donnee modifiee.
-- Le visiteur anonyme lit l'offre complete et le lien pour postuler ;
-- la recherche publique se fait dans un pays (Cote d'Ivoire par defaut).
begin;

create or replace function public.jobradar_public_job_full(p_id uuid)
returns table(
  id uuid, title text, company_name text, location text, country text,
  country_codes text[], remote_type text, contract_type text, seniority text,
  salary_min numeric, salary_max numeric, salary_currency text, salary_period text,
  job_family text, posted_at timestamptz, expires_at timestamptz, updated_at timestamptz,
  description_text text, apply_url text, source_url text, source_name text
)
language sql stable security definer
set search_path to 'public'
as $$
  select
    j.id, j.title, j.company_name, j.location, j.country, j.country_codes,
    j.remote_type, j.contract_type, j.seniority, j.salary_min, j.salary_max,
    j.salary_currency, j.salary_period, j.job_family, j.posted_at, j.expires_at,
    j.updated_at,
    nullif(left(coalesce(j.description_text, j.official_desc, ''), 15000), '') as description_text,
    case when j.apply_url ~* '^https?://' then j.apply_url end as apply_url,
    case when j.source_url ~* '^https?://' then j.source_url end as source_url,
    s.name as source_name
  from jobs j
  left join job_sources s on s.id = j.job_source_id
  where j.id = p_id
    and j.is_active = true
    and j.is_expired = false
    and (j.quality_status = 'ok' or j.quality_status is null)
  limit 1;
$$;

create or replace function public.jobradar_public_jobs_search(
  p_query text default null,
  p_countries text[] default array['CI'],
  p_limit integer default 24,
  p_page integer default 1
)
returns table(
  id uuid, title text, company_name text, location text, country_codes text[],
  remote_type text, contract_type text, seniority text, salary_min numeric,
  salary_max numeric, salary_currency text, salary_period text, job_family text,
  posted_at timestamptz, source_name text, total_count bigint
)
language plpgsql stable security definer
set search_path to 'public'
as $$
declare
  v_countries text[] := coalesce(nullif(p_countries, '{}'), array['CI']);
  v_limit integer := least(greatest(coalesce(p_limit, 24), 1), 48);
  v_page integer := least(greatest(coalesce(p_page, 1), 1), 50);
  v_terms text[];
begin
  -- Un pays est toujours impose : la recherche ne parcourt jamais toute la base.
  -- Seuls les pays a petit volume sont cherchables ici (France, Royaume-Uni et
  -- Etats-Unis feraient balayer des centaines de milliers de lignes).
  v_countries := array(
    select distinct c from unnest(v_countries) c
    where c in ('CI','SN','BF','ML','TG','BJ','GN','NE','CM','GA','CD','CG','GH','NG','MA','TN')
    limit 3
  );
  if cardinality(v_countries) = 0 then
    v_countries := array['CI'];
  end if;
  -- jobs.country n'est pas normalise : on ajoute les libelles en toutes lettres.
  if 'CI' = any(v_countries) then
    v_countries := v_countries || array['Cote d''Ivoire', 'Côte d''Ivoire'];
  end if;
  if 'SN' = any(v_countries) then
    v_countries := v_countries || array['Senegal', 'Sénégal'];
  end if;

  select coalesce(array_agg('%' || t || '%'), '{}')
    into v_terms
  from unnest(regexp_split_to_array(
         translate(lower(trim(coalesce(left(p_query, 80), ''))), 'àâäéèêëîïôöùûüç', 'aaaeeeeiioouuuc'),
         '\s+')) t
  where length(t) >= 2;

  return query
  with base as (
    select j.*
    from jobs j
    where j.is_active = true
      and j.is_expired = false
      and (j.quality_status = 'ok' or j.quality_status is null)
      and j.country = any(v_countries)
      and (
        cardinality(v_terms) = 0
        or (
          select bool_and(
            translate(lower(coalesce(j.title, '') || ' ' || coalesce(j.company_name, '') || ' ' ||
                  coalesce(j.location, '') || ' ' || coalesce(j.contract_type, '') || ' ' ||
                  coalesce(j.job_family, '')), 'àâäéèêëîïôöùûüç', 'aaaeeeeiioouuuc') like term)
          from unnest(v_terms) term
        )
      )
    limit 5000
  )
  select b.id, b.title, b.company_name, b.location, b.country_codes, b.remote_type,
         b.contract_type, b.seniority, b.salary_min, b.salary_max, b.salary_currency,
         b.salary_period, b.job_family, b.posted_at, s.name,
         count(*) over () as total_count
  from base b
  left join job_sources s on s.id = b.job_source_id
  order by coalesce(b.sort_at, b.posted_at, b.created_at) desc
  limit v_limit
  offset (v_page - 1) * v_limit;
end;
$$;

revoke all on function public.jobradar_public_job_full(uuid) from public;
revoke all on function public.jobradar_public_jobs_search(text, text[], integer, integer) from public;
grant execute on function public.jobradar_public_job_full(uuid) to anon, authenticated;
grant execute on function public.jobradar_public_jobs_search(text, text[], integer, integer) to anon, authenticated;

commit;
