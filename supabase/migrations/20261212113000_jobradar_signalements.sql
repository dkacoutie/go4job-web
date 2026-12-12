-- Signalement d'une offre par les candidats (12/12/2026).
-- Traitement automatique, sans relecture humaine : la fonction
-- jobradar_signalement retire l'offre quand le contrôle par l'IA confirme
-- une arnaque, ou quand assez de personnes différentes la signalent.

create table if not exists public.job_signalements (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  motif text not null check (motif in ('argent', 'fausse_offre', 'plus_disponible', 'infos_fausses', 'autre')),
  commentaire text,
  empreinte text not null,
  decision text,
  created_at timestamptz not null default now(),
  unique (job_id, empreinte)
);
create index if not exists job_signalements_job_idx on public.job_signalements (job_id, created_at desc);
create index if not exists job_signalements_empreinte_idx on public.job_signalements (empreinte, created_at desc);

alter table public.job_signalements enable row level security;
-- Aucune règle d'accès : seule la fonction (clé de service) lit et écrit.
revoke all on public.job_signalements from anon, authenticated;

-- Les offres envoyées par e-mail (espace recruteur) gardent leur bouton
-- Postuler : le lien mailto: n'était pas renvoyé.
create or replace function public.jobradar_public_job_full(p_id uuid)
returns table(id uuid, title text, company_name text, location text, country text, country_codes text[], remote_type text, contract_type text, seniority text, salary_min numeric, salary_max numeric, salary_currency text, salary_period text, job_family text, posted_at timestamp with time zone, expires_at timestamp with time zone, updated_at timestamp with time zone, description_text text, apply_url text, source_url text, source_name text)
language sql stable security definer set search_path to 'public'
as $function$
  select j.id, j.title, j.company_name, j.location, j.country, j.country_codes, j.remote_type, j.contract_type, j.seniority,
    j.salary_min, j.salary_max, j.salary_currency, j.salary_period, j.job_family, j.posted_at, j.expires_at, j.updated_at,
    nullif(left(coalesce(j.description_text, j.official_desc, ''), 15000), '') as description_text,
    case when j.apply_url ~* '^https?://' then j.apply_url
         when j.desc_source = 'recruteur' and j.apply_url ~* '^mailto:[^@\s]+@[^@\s]+$' then j.apply_url end as apply_url,
    case when j.source_url ~* '^https?://' then j.source_url end as source_url,
    s.name as source_name
  from jobs j left join job_sources s on s.id = j.job_source_id
  where j.id = p_id and j.is_active = true and j.is_expired = false and (j.quality_status = 'ok' or j.quality_status is null)
  limit 1;
$function$;
