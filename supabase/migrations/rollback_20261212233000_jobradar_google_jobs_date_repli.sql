-- Retour arriere de 20261212233000_jobradar_google_jobs_date_repli.sql : remet posted_at brut.
begin;

create or replace function public.jobradar_public_job_full(p_id uuid)
 returns table(id uuid, title text, company_name text, location text, country text, country_codes text[], remote_type text, contract_type text, seniority text, salary_min numeric, salary_max numeric, salary_currency text, salary_period text, job_family text, posted_at timestamp with time zone, expires_at timestamp with time zone, updated_at timestamp with time zone, description_text text, apply_url text, source_url text, source_name text)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select j.id, j.title, j.company_name, j.location, j.country, j.country_codes, j.remote_type, j.contract_type, j.seniority,
    j.salary_min, j.salary_max, j.salary_currency, j.salary_period, j.job_family,
    j.posted_at,
    j.expires_at, j.updated_at,
    nullif(left(coalesce(j.description_text, j.official_desc, ''), 15000), '') as description_text,
    case when j.apply_url ~* '^https?://' then j.apply_url
         when j.desc_source = 'recruteur' and j.apply_url ~* '^mailto:[^@\s]+@[^@\s]+$' then j.apply_url end as apply_url,
    case when j.source_url ~* '^https?://' then j.source_url end as source_url,
    s.name as source_name
  from jobs j left join job_sources s on s.id = j.job_source_id
  where j.id = p_id and j.is_active = true and j.is_expired = false and (j.quality_status = 'ok' or j.quality_status is null)
  limit 1;
$function$;

create or replace function public.jobradar_public_sitemap_page(p_after uuid default null::uuid, p_limit integer default 50000)
 returns table(id uuid, updated_at timestamp with time zone)
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
begin
  return query
  select j.id, j.updated_at
  from jobs j
  where j.is_active = true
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
    and (p_after is null or j.id > p_after)
  order by j.id
  limit least(greatest(coalesce(p_limit, 50000), 1), 50000);
end;
$function$;

commit;
