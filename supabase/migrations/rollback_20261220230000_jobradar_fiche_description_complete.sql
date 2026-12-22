-- Retour arrière de 20261220230000 : la fiche publique renvoie de nouveau
-- description_text (ou official_desc) seulement, comme le 12/12/2026.

begin;

create or replace function public.jobradar_public_job_full(p_id uuid)
 returns table(id uuid, title text, company_name text, location text, country text, country_codes text[], remote_type text, contract_type text, seniority text, salary_min numeric, salary_max numeric, salary_currency text, salary_period text, job_family text, posted_at timestamp with time zone, expires_at timestamp with time zone, updated_at timestamp with time zone, description_text text, apply_url text, source_url text, source_name text)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select j.id, j.title, j.company_name, j.location, j.country, j.country_codes, j.remote_type, j.contract_type, j.seniority,
    j.salary_min, j.salary_max, j.salary_currency, j.salary_period, j.job_family,
    coalesce(j.posted_at, j.created_at) as posted_at,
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

commit;
