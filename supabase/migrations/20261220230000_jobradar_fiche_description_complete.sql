-- 20/12/2026 : fiche publique d'une offre avec la description complète.
-- Constat (offres actives) : plusieurs sources gardent dans description_html le
-- texte entier de l'annonce, mais description_text ne contient que le court
-- résumé du flux (Projobivoire : ~390 caractères contre ~10 800 en HTML, coupé
-- au milieu d'une phrase ; Himalayas : 3 848 offres sans aucun texte affiché).
-- Correctif : la fonction renvoie le HTML d'origine quand il est nettement plus
-- riche que le texte (30 % et 200 caractères de plus une fois les balises
-- retirées), sinon le texte comme avant. Même signature, même colonne : la page
-- reconnaît déjà le HTML et le nettoie à l'affichage. La table ne change pas.
-- Complément (même soir) : HTML aussi quand il est structuré et le texte à plat.
-- Retour arrière : rollback_20261220230000_jobradar_fiche_description_complete.sql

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
    case
      when length(btrim(regexp_replace(regexp_replace(coalesce(j.description_html, ''), '<[^>]+>', ' ', 'g'), '\s+', ' ', 'g')))
           > greatest(length(coalesce(j.description_text, j.official_desc, '')) * 1.3,
                      length(coalesce(j.description_text, j.official_desc, '')) + 200)
        then left(j.description_html, 40000)
      -- Même longueur, mais le HTML a des intitulés ou des listes et le texte
      -- n'a plus aucun retour à la ligne (Jobicy, RemoteYeah…) : le HTML se lit mieux.
      when j.description_html ~* '<(h[1-6]|li)[\s>]'
           and coalesce(j.description_text, j.official_desc, '') !~ '\n'
           and length(btrim(regexp_replace(regexp_replace(coalesce(j.description_html, ''), '<[^>]+>', ' ', 'g'), '\s+', ' ', 'g')))
               >= length(coalesce(j.description_text, j.official_desc, '')) * 0.8
        then left(j.description_html, 40000)
      else nullif(left(coalesce(j.description_text, j.official_desc, ''), 15000), '')
    end as description_text,
    case when j.apply_url ~* '^https?://' then j.apply_url
         when j.desc_source = 'recruteur' and j.apply_url ~* '^mailto:[^@\s]+@[^@\s]+$' then j.apply_url end as apply_url,
    case when j.source_url ~* '^https?://' then j.source_url end as source_url,
    s.name as source_name
  from jobs j left join job_sources s on s.id = j.job_source_id
  where j.id = p_id and j.is_active = true and j.is_expired = false and (j.quality_status = 'ok' or j.quality_status is null)
  limit 1;
$function$;

commit;
