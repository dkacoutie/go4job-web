-- E-mails de connexion JobRadar (mot de passe oublié, adresse à confirmer) envoyés par la fonction jobradar_email_connexion.
-- Cette migration ne change rien aux envois : le crochet « Send Email » reste éteint tant qu'il n'est pas activé dans
-- Supabase > Authentication > Hooks, en choisissant public.jobradar_email_connexion.
-- Retour en arrière : éteindre ce crochet, Supabase reprend son envoi intégré.

create table if not exists private.jobradar_emails_connexion (
  id bigint generated always as identity primary key,
  type text not null,
  demande_le timestamptz not null default now(),
  resultat text
);
comment on table private.jobradar_emails_connexion is
  'Compteur des e-mails de connexion : type, heure et résultat. Jamais d''adresse, de lien ni de code.';
create index if not exists jobradar_emails_connexion_demande_le_idx on private.jobradar_emails_connexion (demande_le);

create or replace function public.jobradar_email_connexion(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
  v_id bigint;
begin
  select value into v_secret from private.app_secrets where key = 'CRON_SECRET';
  if coalesce(v_secret, '') = '' then
    return jsonb_build_object('error', jsonb_build_object('http_code', 500, 'message', 'email_non_configure'));
  end if;
  -- Garde-fou de l'offre gratuite (300 par jour, partagés) : 30 par heure, 100 par jour. Au-delà, le site dit de réessayer.
  if (select count(*) filter (where demande_le > now() - interval '1 hour') >= 30 or count(*) >= 100
        from private.jobradar_emails_connexion where demande_le > now() - interval '1 day') then
    return jsonb_build_object('error', jsonb_build_object('http_code', 429, 'message', 'trop_d_emails'));
  end if;

  delete from private.jobradar_emails_connexion where demande_le < now() - interval '90 days';
  insert into private.jobradar_emails_connexion (type)
  values (coalesce(event -> 'email_data' ->> 'email_action_type', 'inconnu')) returning id into v_id;

  perform net.http_post(
    url := 'https://fygsoucyzmfainnbdpvw.supabase.co/functions/v1/jobradar_email_connexion',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
    body := jsonb_build_object('id', v_id, 'event', jsonb_build_object(
      'user', jsonb_build_object('email', event -> 'user' ->> 'email', 'new_email', event -> 'user' ->> 'new_email'),
      'email_data', event -> 'email_data')),
    timeout_milliseconds := 20000
  );
  return '{}'::jsonb;
end $$;
revoke all on function public.jobradar_email_connexion(jsonb) from public, anon, authenticated;
grant execute on function public.jobradar_email_connexion(jsonb) to supabase_auth_admin;

create or replace function public.jobradar_email_connexion_resultat(p_id bigint, p_resultat text)
returns void
language sql
security definer
set search_path = ''
as $$
  update private.jobradar_emails_connexion set resultat = left(p_resultat, 40) where id = p_id and resultat is null;
$$;
revoke all on function public.jobradar_email_connexion_resultat(bigint, text) from public, anon, authenticated;
grant execute on function public.jobradar_email_connexion_resultat(bigint, text) to service_role;
