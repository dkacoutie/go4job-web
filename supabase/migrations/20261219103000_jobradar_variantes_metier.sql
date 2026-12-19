-- Tri des alertes JobRadar : intitulés du même métier ESCO (fr et en).
-- Un intitulé présent dans plusieurs métiers ESCO est ambigu : rien n'est ajouté.
-- Les groupes ROME ne sont pas utilisés (certains mélangent des métiers sans rapport).
create or replace function public.jobradar_variantes_metier(p_metiers text[])
returns table(metier text, libelle text, source text)
language sql stable security definer
set search_path = public
as $$
  with q as (
    select m, public.jr_norm(m) n from unnest(p_metiers) m where coalesce(btrim(m), '') <> ''
  ), g0 as (
    select distinct q.m, j.groupe from q join public.jobradar_metiers j on j.libelle_norm = q.n
    where j.source = 'esco'
  ), g as (
    select m, min(groupe) groupe from g0 group by m having count(*) = 1
  )
  select distinct g.m, j.libelle, j.source
  from g join public.jobradar_metiers j using (groupe)
  where j.source = 'esco';
$$;
revoke all on function public.jobradar_variantes_metier(text[]) from public, anon, authenticated;
grant execute on function public.jobradar_variantes_metier(text[]) to service_role;
