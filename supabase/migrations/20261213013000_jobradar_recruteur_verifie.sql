-- Badge « Recruteur vérifié » (13/12/2026).
-- Renvoie, parmi les offres demandées, celles qui ont été déposées dans
-- l'espace recruteur par un compte dont l'adresse e-mail a été confirmée
-- par un code (le compte n'existe qu'après ce code, voir la fonction
-- jobradar_recruteur, action verifier_code), compte non bloqué, et dont
-- l'offre a passé le contrôle avant publication (règles fixes ET contrôle
-- IA anti-arnaque). Si le contrôle IA n'a pas tourné, pas de badge.
-- Ajout seul : aucune table modifiée, aucune donnée stockée.
begin;

create or replace function public.jobradar_recruteurs_verifies(p_job_ids uuid[])
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select o.job_id
  from public.recruteur_offres o
  join public.recruteur_comptes c on c.id = o.compte_id
  join public.jobs j on j.id = o.job_id
  where o.job_id = any (p_job_ids[1:100])
    and o.statut = 'publiee'
    and c.statut = 'actif'
    and o.controle ->> 'regles' = 'ok'
    and o.controle ->> 'ia' = 'ok'
    and j.is_active
$$;

revoke all on function public.jobradar_recruteurs_verifies(uuid[]) from public;
grant execute on function public.jobradar_recruteurs_verifies(uuid[]) to anon, authenticated;

commit;
