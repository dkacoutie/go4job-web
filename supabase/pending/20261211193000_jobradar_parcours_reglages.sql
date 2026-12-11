-- Parcours Ama : réglages. Le parcours reste ÉTEINT (enabled = false).
-- À appliquer seulement avec l'accord de Dieudonné.
insert into public.app_settings (key, value)
values ('jobradar_parcours', jsonb_build_object(
  'enabled', false,          -- interrupteur général
  'bienvenue', false,        -- true quand la bienvenue d'Ama remplace l'actuelle
  'retour_anciens', false,   -- true après la mise en ligne du nouveau site
  'plafond_jour', 40,
  'plafond_passage', 20,
  'max_30j', 4,
  'telegram', true,
  'hebdo', false             -- e-mail hebdomadaire d'offres, à ouvrir avec son accord
))
on conflict (key) do nothing;

-- Notification dans l'application quand une alerte est activée : accents et voix d'Ama.
create or replace function public.notify_alert_activated()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_alert_name text;
begin
  if new.is_active is not true then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.is_active is true then
    return new;
  end if;

  v_alert_name := coalesce(nullif(btrim(new.name), ''), 'JobRadar');

  insert into public.user_notifications (
    user_id,
    kind,
    title,
    body,
    cta_label,
    cta_path,
    related_id,
    dedupe_key
  )
  values (
    new.user_id,
    'alert_active',
    'Alerte activée',
    format('Ton alerte « %s » est active. Je te préviens dès qu''une offre correspond.', v_alert_name),
    'Voir mon alerte',
    '/jobradar/alerts',
    new.id,
    'alert_active:' || new.id::text
  )
  on conflict (user_id, dedupe_key) do nothing;

  return new;
end;
$$;

revoke all on function public.notify_alert_activated() from public, anon, authenticated;
grant execute on function public.notify_alert_activated() to service_role;
