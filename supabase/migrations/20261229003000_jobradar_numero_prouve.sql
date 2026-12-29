-- JobRadar : un numéro tapé par quelqu'un d'autre ne lui laisse aucun accès (29/12/2026). Suite de 20261228234500.
-- Retour arrière : rollback_20261229003000_jobradar_numero_prouve.sql
--
-- Un numéro est « prouvé » pour un compte quand son propriétaire a écrit à Ama depuis WhatsApp : message de confirmation,
-- ou nouveau mot de passe choisi avec le lien reçu. Tant qu'il ne l'est pas :
--   - compte avec une adresse e-mail : le numéro est retiré du compte et redevient libre, l'adresse garde le compte ;
--   - compte sans adresse : le propriétaire du numéro le reprend, et tout ce que l'autre personne y avait branché
--     (adresse ajoutée ou en attente, Google, WhatsApp, Telegram) est retiré avec ses connexions.
begin;

create table if not exists private.jobradar_numeros_prouves (
  user_id uuid primary key references auth.users (id) on delete cascade,
  numero text not null,
  prouve_le timestamptz not null default now()
);
alter table private.jobradar_numeros_prouves enable row level security;
revoke all on private.jobradar_numeros_prouves from public, anon, authenticated;

create or replace function private.jobradar_numero_est_prouve(p_user uuid, p_numero text)
returns boolean language sql stable security definer set search_path to ''
as $$
  select exists (select 1 from private.jobradar_numeros_prouves
                  where user_id = p_user and numero = private.jobradar_numero_complet(p_numero));
$$;

-- p_valeur : « compte numéro », écrit par la fonction serveur quand la personne confirme depuis WhatsApp.
create or replace function private.jobradar_numero_prouver(p_valeur text)
returns void language sql volatile security definer set search_path to ''
as $$
  insert into private.jobradar_numeros_prouves (user_id, numero)
  values (split_part(p_valeur, ' ', 1)::uuid, private.jobradar_numero_complet(split_part(p_valeur, ' ', 2)))
  on conflict (user_id) do update set numero = excluded.numero, prouve_le = now();
$$;

-- Fin d'un nouveau mot de passe : connexions fermées, puis, si le numéro n'était pas prouvé, tout autre accès retiré.
create or replace function private.jobradar_numero_reprendre(p_user uuid)
returns void language plpgsql volatile security definer set search_path to ''
as $$
declare tel text;
begin
  delete from auth.sessions where user_id = p_user;
  select phone into tel from auth.users where id = p_user for update;
  if coalesce(tel, '') = '' or private.jobradar_numero_est_prouve(p_user, tel) then return; end if;
  delete from auth.one_time_tokens where user_id = p_user;
  delete from auth.identities where user_id = p_user and provider <> 'phone';
  delete from auth.mfa_factors where user_id = p_user;
  update auth.users set email = null, email_confirmed_at = null, email_change = '', email_change_token_new = '',
         email_change_token_current = '', email_change_confirm_status = 0, phone_change = '', phone_change_token = '',
         recovery_token = '', confirmation_token = ''
   where id = p_user;
  update public.jobradar_whatsapp_links set wa_phone = null, next_send_at = null, link_code = null,
         link_code_expires_at = null, updated_at = now()
   where user_id = p_user;
  update public.profiles set telegram_chat_id = null, telegram_link_code = null, telegram_link_code_expires_at = null
   where user_id = p_user;
  perform private.jobradar_numero_prouver(p_user::text || ' ' || tel);
end $$;

-- Demande d'un lien : même règle qu'avant, plus le numéro jamais prouvé sur un compte qui a une adresse.
do $$
declare
  avant text := pg_get_functiondef('private.jobradar_mdp_demander(text)'::regprocedure);
  apres text;
begin
  if position('jobradar_numero_est_prouve' in avant) > 0 then return; end if;
  apres := replace(avant, E'  if n <> 1 then\n',
    E'  if n = 1 and not private.jobradar_numero_est_prouve(uid, cle)\n'
    || E'     and exists (select 1 from auth.users u where u.id = uid and coalesce(u.email, '''') <> '''') then\n'
    || E'    -- Tapé sans preuve sur le compte d''une adresse e-mail : le numéro redevient libre, l''adresse garde son compte.\n'
    || E'    delete from auth.identities where user_id = uid and provider = ''phone'';\n'
    || E'    update auth.users set phone = null, phone_confirmed_at = null, phone_change = '''', phone_change_token = '''' where id = uid;\n'
    || E'    n := 0;\n'
    || E'  end if;\n'
    || E'  if n <> 1 then\n');
  if apres = avant then raise exception 'jobradar_mdp_demander : passage introuvable'; end if;
  execute apres;
end $$;

-- Un code WhatsApp demande une connexion encore ouverte : une ancienne connexion fermée ne peut plus relier un numéro.
do $$
declare
  avant text := pg_get_functiondef('public.jobradar_whatsapp_link_start()'::regprocedure);
  apres text;
begin
  if position('auth.sessions' in avant) > 0 then return; end if;
  apres := replace(avant, E'  if uid is null then\n',
    E'  if uid is null or not exists (select 1 from auth.sessions s where s.id::text = auth.jwt()->>''session_id'' and s.user_id = uid) then\n');
  if apres = avant then raise exception 'jobradar_whatsapp_link_start : passage introuvable'; end if;
  execute apres;
end $$;

create or replace function public.jobradar_compte_numero_rpc(p_action text, p_valeur text)
returns jsonb language plpgsql volatile security definer set search_path to ''
as $$
begin
  case p_action
    when 'demander' then return private.jobradar_mdp_demander(p_valeur);
    when 'utiliser' then return to_jsonb(private.jobradar_mdp_utiliser(p_valeur));
    when 'rendre' then perform private.jobradar_mdp_rendre(p_valeur); return 'null'::jsonb;
    when 'fermer_sessions' then perform private.jobradar_numero_reprendre(p_valeur::uuid); return 'null'::jsonb;
    when 'prouver' then perform private.jobradar_numero_prouver(p_valeur); return 'null'::jsonb;
    else raise exception 'action inconnue';
  end case;
end $$;

revoke all on function private.jobradar_numero_est_prouve(uuid, text), private.jobradar_numero_prouver(text),
  private.jobradar_numero_reprendre(uuid) from public, anon, authenticated;

commit;
