-- CapCarrière : rendre une préparation comptée quand l'IA n'a rien produit.
-- Appelée seulement par la fonction capcarriere_outil (clé de service) :
-- un candidat ne peut pas l'appeler lui-même pour gagner des séances.
begin;

create or replace function public.capcarriere_give_back_quota(p_user uuid, p_kind text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_kind not in ('analyse', 'dossier', 'entretien', 'retour', 'essai_entretien', 'essai_retour') then
    raise exception 'kind inconnu';
  end if;
  update public.capcarriere_usage
    set n = greatest(n - 1, 0)
    where user_id = p_user
      and kind = p_kind
      and day = (now() at time zone 'UTC')::date;
end;
$$;

revoke all on function public.capcarriere_give_back_quota(uuid, text) from public, anon, authenticated;
grant execute on function public.capcarriere_give_back_quota(uuid, text) to service_role;

commit;
