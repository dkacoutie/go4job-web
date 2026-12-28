-- JobRadar : ouvrir un compte et se connecter avec un numéro de téléphone (28/12/2026), même principe que Facturion.
-- Retour arrière : rollback_20261228234500_jobradar_compte_numero.sql
--
-- Numéro et mot de passe, sans SMS ni code payant. Le numéro est confirmé quand la personne écrit elle-même à Ama
-- depuis WhatsApp (code JR- de jobradar_whatsapp_link_start). Mot de passe oublié : elle écrit à Ama, qui répond avec un
-- lien valable 15 minutes, seulement si le numéro qui écrit est celui du compte.
--
-- À régler ensuite une fois dans Supabase (Authentication), avant de mettre le site en ligne :
--   1. Hooks > Send SMS : fonction public.jobradar_refuser_sms ;
--   2. Sign In / Providers > Phone : activé, « Enable phone confirmations » désactivé.
begin;

-- 1. Aucun SMS ne part jamais : toute demande d'envoi est refusée.
create or replace function public.jobradar_refuser_sms(event jsonb)
returns jsonb language plpgsql stable security invoker set search_path to ''
as $$
begin
  return jsonb_build_object('error', jsonb_build_object('http_code', 400, 'message', 'sms_disabled'));
end $$;
revoke all on function public.jobradar_refuser_sms(jsonb) from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.jobradar_refuser_sms(jsonb) to supabase_auth_admin;

-- 2. Deux écritures d'un même numéro donnent la même forme complète (même règle que supabase/functions/_shared/telephone.ts).
create or replace function private.jobradar_numero_complet(p_numero text)
returns text language sql immutable set search_path to ''
as $$
  select case
    when d ~ '^225[0-9]{8}$' then '225' || case when substr(d, 5, 1) <= '3' then '01' when substr(d, 5, 1) <= '6' then '05' else '07' end || substr(d, 4)
    when d ~ '^229[0-9]{8}$' then '22901' || substr(d, 4)
    when d ~ '^521[0-9]{10}$' then '52' || substr(d, 4)
    when d ~ '^54[0-9]{10}$' then '549' || substr(d, 3)
    when d ~ '^55[0-9]{2}[6-9][0-9]{7}$' then left(d, 4) || '9' || substr(d, 5)
    else d end
  from (select regexp_replace(coalesce(p_numero, ''), '[^0-9]', '', 'g') as d) s
$$;

-- 3. Liens de nouveau mot de passe : seule l'empreinte du lien est gardée, jamais le lien. Demandes sans numéro lisible.
create table if not exists private.jobradar_mdp_liens (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  empreinte text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);
create index if not exists jobradar_mdp_liens_user on private.jobradar_mdp_liens (user_id);
create table if not exists private.jobradar_mdp_demandes (
  id bigint generated always as identity primary key,
  numero_empreinte text not null,
  issue text not null,
  created_at timestamptz not null default now()
);
create index if not exists jobradar_mdp_demandes_numero on private.jobradar_mdp_demandes (numero_empreinte, created_at);
alter table private.jobradar_mdp_liens enable row level security;
alter table private.jobradar_mdp_demandes enable row level security;
revoke all on private.jobradar_mdp_liens, private.jobradar_mdp_demandes from public, anon, authenticated;

-- Demande d'un lien : issue = lien, inconnu, limite (3 par numéro et par jour, dit une fois) ou silence.
create or replace function private.jobradar_mdp_demander(p_numero text)
returns jsonb language plpgsql volatile security definer set search_path to ''
as $$
declare
  cle text := private.jobradar_numero_complet(p_numero);
  h text;
  uid uuid;
  n integer;
  jeton text := '';
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if length(cle) < 7 then return jsonb_build_object('issue', 'silence'); end if;
  h := encode(extensions.digest(cle, 'sha256'), 'hex');
  perform pg_advisory_xact_lock(hashtext(h));
  delete from private.jobradar_mdp_demandes where created_at < now() - interval '30 days';
  delete from private.jobradar_mdp_liens where expires_at < now() - interval '7 days';

  if (select count(*) from private.jobradar_mdp_demandes
       where numero_empreinte = h and issue <> 'limite' and created_at > now() - interval '1 day') >= 3 then
    if exists (select 1 from private.jobradar_mdp_demandes
                where numero_empreinte = h and issue = 'limite' and created_at > now() - interval '1 day') then
      return jsonb_build_object('issue', 'silence');
    end if;
    insert into private.jobradar_mdp_demandes (numero_empreinte, issue) values (h, 'limite');
    return jsonb_build_object('issue', 'limite');
  end if;

  select count(*), min(u.id::text)::uuid into n, uid
    from auth.users u
   where coalesce(u.phone, '') <> '' and u.deleted_at is null and private.jobradar_numero_complet(u.phone) = cle;
  if n <> 1 then
    insert into private.jobradar_mdp_demandes (numero_empreinte, issue) values (h, 'inconnu');
    return jsonb_build_object('issue', 'inconnu');
  end if;

  -- 16 signes sur 32 : 80 bits tirés au hasard, pour un lien court dans le message.
  for i in 1..16 loop
    jeton := jeton || substr(alphabet, 1 + (get_byte(extensions.gen_random_bytes(1), 0) % 32), 1);
  end loop;
  update private.jobradar_mdp_liens set used_at = now() where user_id = uid and used_at is null;
  insert into private.jobradar_mdp_liens (user_id, empreinte, expires_at)
    values (uid, encode(extensions.digest(jeton, 'sha256'), 'hex'), now() + interval '15 minutes');
  insert into private.jobradar_mdp_demandes (numero_empreinte, issue) values (h, 'lien');
  return jsonb_build_object('issue', 'lien', 'jeton', jeton, 'user_id', uid);
end $$;

-- Lien ouvert : une seule fois, même si deux appels arrivent ensemble.
create or replace function private.jobradar_mdp_utiliser(p_jeton text)
returns uuid language plpgsql volatile security definer set search_path to ''
as $$
declare uid uuid;
begin
  if p_jeton is null or p_jeton !~ '^[A-Z0-9]{16}$' then return null; end if;
  update private.jobradar_mdp_liens set used_at = now()
   where empreinte = encode(extensions.digest(p_jeton, 'sha256'), 'hex') and used_at is null and expires_at > now()
  returning user_id into uid;
  return uid;
end $$;

-- Le mot de passe a été refusé par Supabase : le lien resservira. Sinon, les autres appareils sont déconnectés.
create or replace function private.jobradar_mdp_rendre(p_jeton text)
returns void language sql volatile security definer set search_path to ''
as $$
  update private.jobradar_mdp_liens set used_at = null
   where empreinte = encode(extensions.digest(p_jeton, 'sha256'), 'hex')
     and expires_at > now() and used_at > now() - interval '1 minute';
$$;
create or replace function private.jobradar_fermer_sessions(p_user uuid)
returns void language sql volatile security definer set search_path to ''
as $$ delete from auth.sessions where user_id = p_user; $$;

revoke all on function private.jobradar_numero_complet(text), private.jobradar_mdp_demander(text), private.jobradar_mdp_utiliser(text),
  private.jobradar_mdp_rendre(text), private.jobradar_fermer_sessions(uuid) from public, anon, authenticated;

-- Seule porte d'entrée, pour les fonctions serveur (rôle service). Personne d'autre ne peut l'appeler.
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
revoke all on function public.jobradar_compte_numero_rpc(text, text) from public, anon, authenticated;
grant execute on function public.jobradar_compte_numero_rpc(text, text) to service_role;

-- 4. L'alerte du matin par e-mail passe les comptes sans adresse : leurs offres partent sur WhatsApp. Sans cela, chaque
--    compte ouvert avec un numéro prendrait trois essais par jour et déclencherait l'alarme « sans e-mail depuis 48 h ».
--    La fonction en place est reprise telle quelle, avec deux conditions en plus ; un texte différent arrête tout.
do $$
declare
  avant text := pg_get_functiondef('private.cron_send_job_alert_digest(integer,boolean)'::regprocedure);
  apres text;
begin
  if position('compte sans adresse' in avant) > 0 then return; end if;
  apres := replace(avant,
    'where (ab.dernier_envoi is null',
    E'where coalesce(u.email, '''') <> '''' -- compte sans adresse : offres sur WhatsApp\n        and (ab.dernier_envoi is null');
  if apres = avant then raise exception 'cron_send_job_alert_digest : premier passage introuvable'; end if;
  avant := apres;
  apres := regexp_replace(avant,
    '(as tout_weekly\s+from public\.alerts a\s+where a\.is_active)(\s+group by a\.user_id\s+having)',
    E'\\1\n      and exists (select 1 from auth.users u where u.id = a.user_id and coalesce(u.email, '''') <> '''')\\2');
  if apres = avant then raise exception 'cron_send_job_alert_digest : second passage introuvable'; end if;
  execute apres;
end $$;

-- 5. Message déjà écrit pour Ama : un compte ouvert avec un numéro confirme son compte, les autres demandent leurs offres.
--    Seule la dernière phrase change ; le mot JobRadar reste, il sert à la passerelle.
do $$
declare
  avant text := pg_get_functiondef('public.jobradar_whatsapp_link_start()'::regprocedure);
  apres text;
begin
  if position('je confirme mon compte' in avant) > 0 then return; end if;
  apres := replace(avant,
    '''text'', ''Bonjour Ama, je veux recevoir mes offres d''''emploi JobRadar ici. Code : '' || code)',
    '''text'', case when exists (select 1 from auth.users u where u.id = uid and coalesce(u.phone, '''') <> '''' and coalesce(u.email, '''') = '''')'
    || E'\n      then ''Bonjour Ama, je confirme mon compte JobRadar. Code : '' || code'
    || E'\n      else ''Bonjour Ama, je veux recevoir mes offres d''''emploi JobRadar ici. Code : '' || code end)');
  if apres = avant then raise exception 'jobradar_whatsapp_link_start : texte introuvable'; end if;
  execute apres;
end $$;

commit;
