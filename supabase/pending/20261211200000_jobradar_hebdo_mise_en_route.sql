-- Mise en route de l'e-mail hebdomadaire d'offres (ama_hebdo), accord de Dieudonné le 11/12/2026.
-- Seul ama_hebdo peut partir (réglage "seulement"). Le reste du parcours reste éteint.
-- Appliqué à la main le 11/12/2026.
begin;

insert into public.app_settings (key, value)
values ('jobradar_parcours', jsonb_build_object(
  'enabled', true, 'bienvenue', false, 'retour_anciens', false,
  'plafond_jour', 60, 'plafond_passage', 30, 'max_30j', 4,
  'telegram', true, 'hebdo', true, 'seulement', jsonb_build_array('ama_hebdo')
))
on conflict (key) do update set value = excluded.value;

create or replace function private.cron_jobradar_parcours()
returns bigint
language sql
security definer
set search_path = public, private
as $$
  select net.http_post(
    url := 'https://fygsoucyzmfainnbdpvw.supabase.co/functions/v1/jobradar_parcours',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select value from private.app_secrets where key = 'CRON_SECRET'),
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_service_role_key')
    ),
    body := '{"mode":"run","confirm":"ENVOYER"}'::jsonb,
    timeout_milliseconds := 150000
  );
$$;
revoke all on function private.cron_jobradar_parcours() from public, anon, authenticated;

-- Du lundi au vendredi, 9 h et 11 h (heure d'Abidjan = UTC).
select cron.schedule('jobradar_parcours_hebdo_9h', '0 9 * * 1-5', 'select private.cron_jobradar_parcours();');
select cron.schedule('jobradar_parcours_hebdo_11h', '0 11 * * 1-5', 'select private.cron_jobradar_parcours();');

commit;
