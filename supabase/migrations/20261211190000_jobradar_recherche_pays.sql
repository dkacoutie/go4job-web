-- JobRadar, 11/12/2026 : recherche publique ouverte a d'autres pays.
-- Ajout pur : une nouvelle fonction de lecture, aucune table, aucune donnee
-- modifiee. L'ancienne jobradar_public_jobs_search reste en place, inchangee.
--
-- Le visiteur choisit un pays dans une liste fermee (Cote d'Ivoire par defaut).
-- jobs.country n'est pas normalise : chaque code est traduit en libelles connus.
-- Pour les gros pays (France, Royaume-Uni), on parcourt l'index
-- (country, date de tri) et on s'arrete au plus tot ; le total est plafonne
-- a 1000, que l'interface affiche "1 000+".
begin;

create or replace function public.jobradar_public_jobs_search_pays(
  p_query text default null,
  p_country text default 'CI',
  p_limit integer default 20,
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
  v_code text := upper(coalesce(nullif(trim(p_country), ''), 'CI'));
  v_labels text[];
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 48);
  v_page integer := least(greatest(coalesce(p_page, 1), 1), 50);
  v_terms text[];
begin
  v_labels := case v_code
    when 'CI' then array['CI', 'Cote d''Ivoire', 'Côte d''Ivoire']
    when 'SN' then array['SN', 'Senegal', 'Sénégal']
    when 'NG' then array['NG', 'Nigeria']
    when 'GH' then array['GH', 'Ghana']
    when 'MA' then array['MA', 'Morocco', 'Maroc']
    when 'FR' then array['France']
    when 'BE' then array['Belgium', 'Belgique']
    when 'CH' then array['Switzerland', 'Suisse']
    when 'CA' then array['Canada']
    when 'GB' then array['United Kingdom']
    when 'US' then array['United States']
    when 'DE' then array['Germany']
    when 'ES' then array['Spain']
    when 'REMOTE' then array['REMOTE']
    else array['CI', 'Cote d''Ivoire', 'Côte d''Ivoire']
  end;

  select coalesce(array_agg('%' || t || '%'), '{}')
    into v_terms
  from unnest(regexp_split_to_array(
         translate(lower(trim(coalesce(left(p_query, 80), ''))), 'àâäéèêëîïôöùûüç', 'aaaeeeeiioouuuc'),
         '\s+')) t
  where length(t) >= 2;

  return query
  with base as (
    select j.id, j.title, j.company_name, j.location, j.country_codes, j.remote_type,
           j.contract_type, j.seniority, j.salary_min, j.salary_max, j.salary_currency,
           j.salary_period, j.job_family, j.posted_at, j.job_source_id,
           coalesce(j.sort_at, j.posted_at, j.created_at) as sort_key
    from jobs j
    where j.is_active = true
      and j.is_expired = false
      and (j.quality_status = 'ok' or j.quality_status is null)
      and j.country = any(v_labels)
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
    order by coalesce(j.sort_at, j.posted_at, j.created_at) desc
    limit 1000
  )
  select b.id, b.title, b.company_name, b.location, b.country_codes, b.remote_type,
         b.contract_type, b.seniority, b.salary_min, b.salary_max, b.salary_currency,
         b.salary_period, b.job_family, b.posted_at, s.name,
         count(*) over () as total_count
  from base b
  left join job_sources s on s.id = b.job_source_id
  order by b.sort_key desc
  limit v_limit
  offset (v_page - 1) * v_limit;
end;
$$;

revoke all on function public.jobradar_public_jobs_search_pays(text, text, integer, integer) from public;
grant execute on function public.jobradar_public_jobs_search_pays(text, text, integer, integer) to anon, authenticated;

commit;
