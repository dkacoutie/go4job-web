-- Retour arrière de 20261228234500_jobradar_compte_numero.sql.
-- D'abord dans Supabase : désactiver le fournisseur Phone et retirer le crochet Send SMS. Si le crochet est retiré depuis
-- le tableau de bord, Supabase ôte le droit d'usage du schéma public à supabase_auth_admin : le remettre (ligne plus bas).
-- Les comptes déjà ouverts avec un numéro restent dans la base ; ils ne peuvent plus se connecter tant que Phone est coupé.
begin;
do $$
declare avant text; apres text;
begin
  avant := pg_get_functiondef('private.cron_send_job_alert_digest(integer,boolean)'::regprocedure);
  apres := replace(avant,
    E'where coalesce(u.email, '''') <> '''' -- compte sans adresse : offres sur WhatsApp\n        and (ab.dernier_envoi is null',
    'where (ab.dernier_envoi is null');
  apres := replace(apres, E'\n      and exists (select 1 from auth.users u where u.id = a.user_id and coalesce(u.email, '''') <> '''')', '');
  if apres <> avant then execute apres; end if;
  avant := pg_get_functiondef('public.jobradar_whatsapp_link_start()'::regprocedure);
  apres := regexp_replace(avant, '''text'', case when exists .*? end\)',
    '''text'', ''Bonjour Ama, je veux recevoir mes offres d''''emploi JobRadar ici. Code : '' || code)');
  if apres <> avant then execute apres; end if;
end $$;
drop function if exists public.jobradar_compte_numero_rpc(text, text);
drop function if exists private.jobradar_mdp_demander(text), private.jobradar_mdp_utiliser(text), private.jobradar_mdp_rendre(text),
  private.jobradar_fermer_sessions(uuid);
drop table if exists private.jobradar_mdp_liens, private.jobradar_mdp_demandes;
drop function if exists private.jobradar_numero_complet(text);
drop function if exists public.jobradar_refuser_sms(jsonb);
grant usage on schema public to supabase_auth_admin;
commit;
