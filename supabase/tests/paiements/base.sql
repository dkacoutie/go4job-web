-- Base d'essai locale des paiements (aucune donnée réelle). Tables réduites aux colonnes utiles;
-- les quatre fonctions sont la copie exacte de celles en ligne le 26/12/2026.
drop schema if exists auth cascade; drop schema public cascade; create schema public; create schema auth;
create function auth.role() returns text language sql as $$ select 'service_role' $$;
create table auth.users (id uuid primary key default gen_random_uuid(), email text);
create table billing_plans (id uuid primary key default gen_random_uuid(), code text unique not null, name text not null, duration_days int not null, is_active boolean not null default true, access_until timestamptz);
create table billing_plan_prices (id uuid primary key default gen_random_uuid(), plan_id uuid not null references billing_plans, currency text not null, amount_minor int not null, country_group text not null default '', payment_method_type text not null default 'any', is_active boolean not null default true);
create table billing_payments (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users, plan_id uuid not null references billing_plans, amount_minor int not null, currency text not null, provider_code text not null, provider_payment_id text, payment_method_type text not null, status text not null, provider_payload jsonb, failure_reason text, paid_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table billing_subscriptions (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users, plan_id uuid not null references billing_plans, source_payment_id uuid references billing_payments, status text not null, starts_at timestamptz not null, ends_at timestamptz not null, activated_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create unique index billing_subscriptions_payment_unique on billing_subscriptions (source_payment_id) where source_payment_id is not null;
create unique index billing_subscriptions_active_unique on billing_subscriptions (user_id) where status = 'active';
create table billing_events (id bigserial primary key, user_id uuid, event_type text not null, payload jsonb not null default '{}', created_at timestamptz not null default now());
create table jobradar_health_events (id bigserial primary key, created_at timestamptz not null default now(), level text not null, code text not null, details jsonb not null default '{}', resolved_at timestamptz);
create table billing_settings (payments_enabled boolean, maintenance_message text);
create table capcarriere_access (user_id uuid primary key references auth.users, plan_code text not null, period_start timestamptz not null, ends_at timestamptz not null, extra_dossiers int not null default 0, updated_at timestamptz not null default now());
create table capcarriere_grants (payment_id uuid primary key references billing_payments, user_id uuid not null, plan_code text not null, created_at timestamptz not null default now());
create table app_settings (key text primary key, value jsonb);
create table notification_prefs (user_id uuid primary key, unsubscribed_at timestamptz);
create table email_suppressions (email_normalized text);
create table profiles (user_id uuid primary key, full_name text);
create table admin_users (user_id uuid primary key, role text);
create table email_unsubscribe_tokens (id uuid primary key default gen_random_uuid(), token uuid not null default gen_random_uuid(), user_id uuid, email text, email_normalized text, email_key text, segment text);
create table email_logs (id uuid primary key default gen_random_uuid(), user_id uuid, email text, email_normalized text, segment text, email_key text, subject text, dry_run boolean, status text, metadata jsonb, sent_at timestamptz, created_at timestamptz not null default now(), unique (email_normalized, email_key));

CREATE OR REPLACE FUNCTION public.billing_apply_payment_update(p_payment_id uuid, p_status text DEFAULT NULL::text, p_failure_reason text DEFAULT NULL::text, p_paid_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_payload_patch jsonb DEFAULT '{}'::jsonb, p_only_if_statuses text[] DEFAULT NULL::text[])
 RETURNS billing_payments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_payment public.billing_payments%rowtype;
  v_next_status text;
  v_should_transition boolean := true;
begin
  if auth.role() <> 'service_role' then
    raise exception 'not_allowed';
  end if;

  select *
  into v_payment
  from public.billing_payments
  where id = p_payment_id
  for update;

  if not found then
    raise exception 'payment_not_found';
  end if;

  v_next_status := nullif(lower(btrim(coalesce(p_status, ''))), '');

  if p_only_if_statuses is not null and array_length(p_only_if_statuses, 1) is not null then
    v_should_transition := lower(v_payment.status) = any (
      array(
        select lower(btrim(value))
        from unnest(p_only_if_statuses) as value
        where nullif(btrim(value), '') is not null
      )
    );
  end if;

  update public.billing_payments
  set status = case
        when v_should_transition and v_next_status is not null then v_next_status
        else v_payment.status
      end,
      failure_reason = case
        when v_should_transition and p_failure_reason is not null then p_failure_reason
        else v_payment.failure_reason
      end,
      paid_at = case
        when v_should_transition and p_paid_at is not null then coalesce(v_payment.paid_at, p_paid_at)
        else v_payment.paid_at
      end,
      provider_payload = coalesce(v_payment.provider_payload, '{}'::jsonb) || coalesce(p_payload_patch, '{}'::jsonb),
      updated_at = now()
  where id = v_payment.id
  returning *
  into v_payment;

  return v_payment;
end;
$function$;

CREATE OR REPLACE FUNCTION public.activate_pass_from_payment(p_payment_id uuid)
 RETURNS billing_subscriptions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_payment public.billing_payments%rowtype;
  v_plan public.billing_plans%rowtype;
  v_now timestamptz := now();
  v_sub public.billing_subscriptions%rowtype;
  v_existing_active public.billing_subscriptions%rowtype;
  v_is_test boolean := false;
  v_new_ends_at timestamptz;
begin
  if auth.role() <> 'service_role' then
    raise exception 'not_allowed';
  end if;

  select * into v_payment
  from public.billing_payments
  where id = p_payment_id
  for update;

  if not found then
    raise exception 'payment_not_found';
  end if;

  if v_payment.status not in ('paid', 'paid_test') then
    raise exception 'payment_not_paid';
  end if;

  v_is_test := v_payment.status = 'paid_test'
    or coalesce((v_payment.provider_payload->>'test_mode')::boolean, false);

  select * into v_plan
  from public.billing_plans
  where id = v_payment.plan_id;

  if not found then
    raise exception 'plan_not_found';
  end if;

  -- Idempotence : ce paiement a deja ete traite (activation initiale ou
  -- extension), on retourne l'abonnement deja lie, sans rien recalculer.
  select * into v_sub
  from public.billing_subscriptions
  where source_payment_id = v_payment.id
  limit 1;

  if found then
    return v_sub;
  end if;

  -- JR-0092 (07/08/2026) : si un pass est deja actif pour cet utilisateur,
  -- ce nouveau paiement PROLONGE ce pass au lieu de l'ecraser ou d'etre
  -- ignore. On verrouille la ligne active existante (contrainte unique
  -- billing_subscriptions_active_unique : au plus une ligne active par
  -- utilisateur) et on ajoute la duree du nouveau plan a sa date de fin.
  -- source_payment_id est repointe vers ce nouveau paiement : c'est ce qui
  -- garantit l'idempotence si ce meme paiement declenche un retry (le test
  -- "source_payment_id = v_payment.id" plus haut le retrouvera alors).
  select * into v_existing_active
  from public.billing_subscriptions
  where user_id = v_payment.user_id
    and status = 'active'
  for update;

  if found and v_existing_active.ends_at > v_now then
    v_new_ends_at := v_existing_active.ends_at + (v_plan.duration_days || ' days')::interval;

    update public.billing_subscriptions
    set ends_at = v_new_ends_at,
        plan_id = v_plan.id,
        source_payment_id = v_payment.id,
        updated_at = v_now
    where id = v_existing_active.id
    returning * into v_sub;

    insert into public.billing_events(user_id, event_type, payload)
    values (
      v_payment.user_id,
      'pass_extended',
      jsonb_build_object(
        'payment_id', v_payment.id,
        'plan_id', v_plan.id,
        'subscription_id', v_sub.id,
        'previous_ends_at', v_existing_active.ends_at,
        'new_ends_at', v_new_ends_at,
        'test_mode', v_is_test
      )
    );

    return v_sub;
  end if;

  -- Pas de pass actif valide : expire toute ligne active residuelle
  -- (ends_at deja depasse mais statut pas encore mis a jour) puis cree
  -- un nouvel abonnement a partir de maintenant. Comportement inchange.
  update public.billing_subscriptions
  set status = 'expired',
      ends_at = least(ends_at, v_now),
      updated_at = v_now
  where user_id = v_payment.user_id
    and status = 'active';

  begin
    insert into public.billing_subscriptions(
      user_id, plan_id, source_payment_id, status,
      starts_at, ends_at, activated_at, created_at, updated_at
    )
    values (
      v_payment.user_id,
      v_payment.plan_id,
      v_payment.id,
      'active',
      v_now,
      v_now + (v_plan.duration_days || ' days')::interval,
      v_now,
      v_now,
      v_now
    )
    returning * into v_sub;
  exception
    when unique_violation then
      select * into v_sub
      from public.billing_subscriptions
      where source_payment_id = v_payment.id
      limit 1;

      if found then
        return v_sub;
      end if;

      select * into v_sub
      from public.billing_subscriptions
      where user_id = v_payment.user_id
        and status = 'active'
      order by created_at desc, id desc
      limit 1;

      if found then
        return v_sub;
      end if;

      raise;
  end;

  insert into public.billing_events(user_id, event_type, payload)
  values (
    v_payment.user_id,
    'pass_activated',
    jsonb_build_object('payment_id', v_payment.id, 'plan_id', v_plan.id, 'test_mode', v_is_test)
  );

  return v_sub;
end;
$function$;

create or replace function public.capcarriere_grant_from_payment(p_payment_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.billing_payments%rowtype;
  v_code text;
  v_days integer;
  v_until timestamptz;
  v_access public.capcarriere_access%rowtype;
  v_now timestamptz := now();
begin
  select * into v_payment from public.billing_payments where id = p_payment_id;
  if not found or v_payment.status not in ('paid', 'paid_test') then return 'not_paid'; end if;

  select code, duration_days, access_until into v_code, v_days, v_until from public.billing_plans where id = v_payment.plan_id;
  if v_code is null or v_code not like 'cc\_%' then return 'not_capcarriere'; end if;

  if exists (select 1 from public.capcarriere_grants where payment_id = p_payment_id) then
    return 'already_applied';
  end if;

  select * into v_access from public.capcarriere_access where user_id = v_payment.user_id for update;
  if found and v_access.ends_at > v_now then
    -- Acces encore actif : la date fixe reste, sinon les jours s'ajoutent.
    update public.capcarriere_access
      set ends_at = case when v_until is null then ends_at + (v_days || ' days')::interval else greatest(ends_at, v_until) end,
          plan_code = v_code,
          updated_at = v_now
      where user_id = v_payment.user_id;
  else
    insert into public.capcarriere_access (user_id, plan_code, period_start, ends_at, extra_dossiers, updated_at)
    values (v_payment.user_id, v_code, v_now,
            case when v_until > v_now then v_until else v_now + (v_days || ' days')::interval end, 0, v_now)
    on conflict (user_id) do update
      set plan_code = excluded.plan_code,
          period_start = excluded.period_start,
          ends_at = excluded.ends_at,
          extra_dossiers = 0,
          updated_at = v_now;
  end if;

  insert into public.capcarriere_grants(payment_id, user_id, plan_code)
  values (p_payment_id, v_payment.user_id, v_code);

  insert into public.billing_events(user_id, event_type, payload)
  values (v_payment.user_id, 'capcarriere_access_granted', jsonb_build_object('payment_id', p_payment_id, 'plan_code', v_code));
  return 'ok';
end;
$$;

create or replace function public.capcarriere_on_subscription_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.source_payment_id is not null then
    perform public.capcarriere_grant_from_payment(new.source_payment_id);
  end if;
  return new;
end;
$$;

create trigger capcarriere_after_subscription_payment after insert or update of source_payment_id on billing_subscriptions for each row execute function capcarriere_on_subscription_payment();
