-- Retour arrière de 20261229003000_jobradar_numero_prouve.sql. À passer avant celui de 20261228234500.
begin;
do $$
declare avant text; apres text;
begin
  avant := pg_get_functiondef('private.jobradar_mdp_demander(text)'::regprocedure);
  apres := regexp_replace(avant, E'  if n = 1 and not private\\.jobradar_numero_est_prouve.*?    n := 0;\n  end if;\n', '');
  if apres <> avant then execute apres; end if;
  avant := pg_get_functiondef('public.jobradar_whatsapp_link_start()'::regprocedure);
  apres := replace(avant, ' or not exists (select 1 from auth.sessions s where s.id::text = auth.jwt()->>''session_id'' and s.user_id = uid)', '');
  if apres <> avant then execute apres; end if;
end $$;
create or replace function public.jobradar_compte_numero_rpc(p_action text, p_valeur text)
returns jsonb language plpgsql volatile security definer set search_path to ''
as $$
begin
  case p_action
    when 'demander' then return private.jobradar_mdp_demander(p_valeur);
    when 'utiliser' then return to_jsonb(private.jobradar_mdp_utiliser(p_valeur));
    when 'rendre' then perform private.jobradar_mdp_rendre(p_valeur); return 'null'::jsonb;
    when 'fermer_sessions' then perform private.jobradar_fermer_sessions(p_valeur::uuid); return 'null'::jsonb;
    else raise exception 'action inconnue';
  end case;
end $$;
drop function if exists private.jobradar_numero_reprendre(uuid), private.jobradar_numero_prouver(text), private.jobradar_numero_est_prouve(uuid, text);
drop table if exists private.jobradar_numeros_prouves;
commit;
