-- JobRadar, 31/12/2026 : la recherche par pays relisait toutes les offres du pays
-- à chaque visite (12 100 pour la France, environ 15 000 pages de la base), et dépassait
-- les 3 secondes accordées au visiteur dès que la base était froide ou chargée.
-- Un index de recherche sur le texte des offres ouvertes donne maintenant les seules
-- offres qui contiennent un des mots; le filtre d'origine reste appliqué dessus,
-- donc les résultats sont les mêmes, pour tous les pays.
-- À date égale, les offres se suivent dans un ordre fixe (id), pour que les pages
-- suivantes ne répètent ni ne sautent aucune offre.
-- Aucune donnée modifiée. Retour : rollback_20261231014000_jobradar_recherche_pays_index.sql
create index if not exists jobs_recherche_publique_trgm_idx on public.jobs using gin (
  ((translate(lower(coalesce(title, '') || ' ' || coalesce(company_name, '') || ' ' ||
                  coalesce(location, '') || ' ' || coalesce(contract_type, '') || ' ' ||
                  coalesce(job_family, '')), 'àâäéèêëîïôöùûüç', 'aaaeeeeiioouuuc')
           || ' ' || coalesce(titre_norm, ''))) gin_trgm_ops
) with (gin_pending_list_limit = 256)
where is_active = true and is_expired = false;

CREATE OR REPLACE FUNCTION public.jobradar_public_jobs_search_pays(p_query text DEFAULT NULL::text, p_country text DEFAULT 'CI'::text, p_limit integer DEFAULT 20, p_page integer DEFAULT 1)
 RETURNS TABLE(id uuid, title text, company_name text, location text, country_codes text[], remote_type text, contract_type text, seniority text, salary_min numeric, salary_max numeric, salary_currency text, salary_period text, job_family text, posted_at timestamp with time zone, source_name text, total_count bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private'
 SET plan_cache_mode TO 'force_custom_plan'
AS $function$
declare
  v_code text := upper(coalesce(nullif(trim(p_country), ''), 'CI'));
  v_labels text[];
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 48);
  v_page integer := least(greatest(coalesce(p_page, 1), 1), 50);
  v_terms text[];
  v_motifs text[] := '{}';
  v_contrat text[] := '{}';
  v_amorces text[];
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

  if cardinality(v_terms) > 0 then
    v_motifs := private.jobradar_motifs_recherche(p_query);
    -- Un mot de contrat tapé (stage, alternance...) reste exigé avec les équivalents.
    select coalesce(array_agg(c), '{}') into v_contrat
      from unnest(array['stage','alternance','apprenti','interim','cdd','cdi','freelance']) c
     where public.jr_norm(p_query) ~ ('\m' || c);
    -- Premier tri par l'index : le mot le plus long, ou un métier équivalent. Le filtre
    -- complet reste appliqué ensuite, donc le résultat ne change pas. Sans trois signes
    -- à chercher, ou avec un « \ », on relit le pays comme avant (v_amorces reste vide).
    v_amorces := (select t from unnest(v_terms) t order by length(t) desc, t limit 1) || v_motifs;
    if exists (select 1 from unnest(v_amorces) a where a !~ '[a-z0-9]{3}' or position('\' in a) > 0) then
      v_amorces := null;
    end if;
  end if;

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
      and (v_amorces is null or (translate(lower(coalesce(j.title, '') || ' ' || coalesce(j.company_name, '') || ' ' ||
                  coalesce(j.location, '') || ' ' || coalesce(j.contract_type, '') || ' ' ||
                  coalesce(j.job_family, '')), 'àâäéèêëîïôöùûüç', 'aaaeeeeiioouuuc')
           || ' ' || coalesce(j.titre_norm, '')) like any(v_amorces))
      and (
        cardinality(v_terms) = 0
        or (
          select bool_and(
            translate(lower(coalesce(j.title, '') || ' ' || coalesce(j.company_name, '') || ' ' ||
                  coalesce(j.location, '') || ' ' || coalesce(j.contract_type, '') || ' ' ||
                  coalesce(j.job_family, '')), 'àâäéèêëîïôöùûüç', 'aaaeeeeiioouuuc') like term)
          from unnest(v_terms) term
        )
        or (
          cardinality(v_motifs) > 0
          and j.titre_norm like any(v_motifs)
          and (cardinality(v_contrat) = 0 or
               (select bool_and(j.titre_norm || ' ' || lower(coalesce(j.contract_type,'')) like '%' || c || '%') from unnest(v_contrat) c))
        )
      )
    order by coalesce(j.sort_at, j.posted_at, j.created_at) desc, j.id
    limit 1000
  )
  select b.id, b.title, b.company_name, b.location, b.country_codes, b.remote_type,
         b.contract_type, b.seniority, b.salary_min, b.salary_max, b.salary_currency,
         b.salary_period, b.job_family, b.posted_at, s.name,
         count(*) over () as total_count
  from base b
  left join job_sources s on s.id = b.job_source_id
  order by b.sort_key desc, b.id
  limit v_limit
  offset (v_page - 1) * v_limit;
end;
$function$;
