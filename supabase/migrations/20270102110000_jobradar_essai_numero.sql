-- Essai « numéro avant de partir vers l'offre » (02/01/2027).
-- Le site demande ici si l'essai est ouvert. Il se ferme seul :
--   * après le 31/01/2027 ;
--   * dès que, sur au moins 40 personnes du groupe b, plus de 15 % ne sont ni
--     parties vers l'offre, ni arrivées au compte.
-- Fermé, tout le monde retrouve « Postuler » comme avant, sans nouvelle publication du site.
-- Pour l'arrêter à la main : remplacer le corps par « select false ».
create or replace function public.jobradar_essai_numero_ouvert()
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  with b as (
    select coalesce(sum(m.n) filter (where m.source = 'essai_num_b_clic'), 0) as clics,
           coalesce(sum(m.n) filter (where m.source in ('essai_num_b_depart', 'essai_num_b_compte')), 0) as arrives
    from public.jobradar_mesure_jour m
    where m.jour >= date '2027-01-02' and m.etape = 'visite_offre'
  )
  select (now() at time zone 'utc')::date <= date '2027-01-31'
     and (b.clics < 40 or b.arrives >= b.clics * 0.85)
  from b;
$$;

revoke all on function public.jobradar_essai_numero_ouvert() from public;
grant execute on function public.jobradar_essai_numero_ouvert() to anon, authenticated;
