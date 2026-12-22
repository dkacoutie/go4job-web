-- Candidature prête : titre de l'offre en casse normale (sans « H/F »), plus de
-- nom de source technique dans le message (« publié sur Adzuna (API/Partner) »),
-- phrase de repli plus naturelle. Fonction d'aide : jobradar_titre_propre.

create or replace function public.jobradar_titre_propre(p_title text)
returns text
language plpgsql
immutable
set search_path to 'public'
as $f$
declare
  t text := trim(coalesce(p_title, ''));
  letters text;
  upper_letters text;
  words text[];
  w text;
  bare text;
  out_words text[] := '{}';
  cap_next boolean := true;
begin
  t := regexp_replace(t, '[\(\[]?\s*\m(H|F)\s*/\s*(F|H)(\s*/\s*[XN])?\M\s*[\)\]]?', ' ', 'gi');
  t := regexp_replace(t, '\s{2,}', ' ', 'g');
  t := trim(both ' -–,;:' from t);
  if t = '' then return null; end if;
  letters := regexp_replace(t, '[^[:alpha:]]', '', 'g');
  upper_letters := regexp_replace(t, '[^[:upper:]]', '', 'g');
  if length(letters) >= 6 and length(upper_letters)::numeric / length(letters) > 0.7 then
    words := regexp_split_to_array(t, '\s+');
    foreach w in array words loop
      bare := regexp_replace(w, '[[:punct:]]', '', 'g');
      if (bare ~ '^[[:upper:][:digit:]]{2,3}$'
            and bare !~ '^(LE|LA|DE|DU|ET|EN|AU|UN|SUR|PAR|THE|AND|FOR|OF|DES|LES|AUX|UNE)$')
         or bare in ('QHSE', 'RSSI', 'SIRH', 'SAAS', 'HSSE') then
        out_words := out_words || w;
      elsif cap_next then
        out_words := out_words || (upper(left(lower(w), 1)) || substr(lower(w), 2));
      else
        out_words := out_words || lower(w);
      end if;
      cap_next := w in ('-', '–', '|', '/');
    end loop;
    t := array_to_string(out_words, ' ');
  end if;
  return t;
end;
$f$;

do $do$
declare
  d text := pg_get_functiondef('public.jobradar_prepare_application(uuid)'::regprocedure);
begin
  if position('v_title text;' in d) > 0 then
    return; -- déjà appliqué
  end if;
  d := replace(d, $q$v_signature text;$q$, $q$v_signature text;
  v_title text;$q$);
  d := replace(d,
    $q$v_subject := 'Candidature au poste de ' || coalesce(nullif(trim(v_job.title), ''), 'votre offre')$q$,
    $q$v_title := coalesce(public.jobradar_titre_propre(v_job.title), 'votre offre');
  v_subject := 'Candidature au poste de ' || v_title$q$);
  d := replace(d, $q$coalesce(nullif(trim(v_job.title), ''), 'votre offre')$q$, $q$v_title$q$);
  d := replace(d, $q$|| coalesce(', publié sur ' || nullif(trim(v_job.source_name), ''), '')$q$, '');
  d := replace(d,
    $q$'Les missions décrites dans votre annonce correspondent à ce que je cherche et à ce que je sais faire.'$q$,
    $q$('Le poste ' || coalesce('chez ' || nullif(trim(v_job.company_name), '') || ' ', '') || 'correspond à ce que je recherche, et je souhaite mettre mes compétences au service de votre équipe.')$q$);
  d := replace(d, $q$v_uid, p_job_id, v_job.title, v_job.company_name$q$,
                  $q$v_uid, p_job_id, coalesce(public.jobradar_titre_propre(v_job.title), v_job.title), v_job.company_name$q$);
  execute d;
end
$do$;
