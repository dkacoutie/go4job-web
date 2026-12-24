-- Retour arriere du lot 20261224230000 (pack « Etudier a l'etranger »).
-- Remet les fonctions du 23/12/2026. Les acheteurs gardent la date du
-- 30/09/2027 qui leur a ete promise : elle n'est pas raccourcie.
-- Les tables de suivi et de remboursement ne sont PAS effacees ici : elles
-- peuvent contenir des demandes de clients. Leur suppression se decide a part.
-- A lancer seulement avec l'accord de Dieudonne, apres avoir remis en ligne
-- l'ancienne version du site et des fonctions capcarriere_outil et
-- paystack_initialize.
begin;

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
  v_access public.capcarriere_access%rowtype;
  v_now timestamptz := now();
begin
  select * into v_payment from public.billing_payments where id = p_payment_id;
  if not found or v_payment.status not in ('paid', 'paid_test') then return 'not_paid'; end if;

  select code, duration_days into v_code, v_days from public.billing_plans where id = v_payment.plan_id;
  if v_code is null or v_code not like 'cc\_%' then return 'not_capcarriere'; end if;

  if exists (select 1 from public.capcarriere_grants where payment_id = p_payment_id) then
    return 'already_applied';
  end if;

  select * into v_access from public.capcarriere_access where user_id = v_payment.user_id for update;
  if found and v_access.ends_at > v_now then
    -- Acces encore actif : les nouveaux jours s'ajoutent a la fin.
    update public.capcarriere_access
      set ends_at = ends_at + (v_days || ' days')::interval,
          plan_code = v_code,
          updated_at = v_now
      where user_id = v_payment.user_id;
  else
    insert into public.capcarriere_access (user_id, plan_code, period_start, ends_at, extra_dossiers, updated_at)
    values (v_payment.user_id, v_code, v_now, v_now + (v_days || ' days')::interval, 0, v_now)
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

create or replace function public.capcarriere_take_quota(p_kind text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_access public.capcarriere_access%rowtype;
  v_limit integer;
  v_used integer;
  v_since date;
  v_today date := (now() at time zone 'UTC')::date;
  v_kind text := p_kind;
begin
  if v_user is null then return 'no_plan'; end if;
  if p_kind not in ('analyse', 'dossier', 'entretien', 'retour') then
    raise exception 'kind inconnu';
  end if;

  select * into v_access from public.capcarriere_access where user_id = v_user for update;

  if not found or v_access.ends_at <= now() then
    -- Essai gratuit : seulement l'entretien, une fois par compte.
    if p_kind not in ('entretien', 'retour') then return 'no_plan'; end if;
    v_kind := 'essai_' || p_kind;
    v_limit := case p_kind when 'entretien' then 1 else 5 end;
    perform pg_advisory_xact_lock(hashtext('capcarriere_essai:' || v_user::text));
    select coalesce(sum(n), 0) into v_used from public.capcarriere_usage
      where user_id = v_user and kind = v_kind;
    if v_used >= v_limit then return 'essai_fini'; end if;
    insert into public.capcarriere_usage as u (user_id, day, kind, n)
      values (v_user, v_today, v_kind, 1)
      on conflict (user_id, day, kind) do update set n = u.n + 1;
    return 'essai';
  end if;

  if p_kind in ('dossier', 'entretien') then
    v_limit := case when p_kind = 'dossier' then 12 else 40 end;
    v_since := (public.capcarriere_period_start(v_access.period_start) at time zone 'UTC')::date;
  else
    v_limit := case p_kind when 'analyse' then 15 else 30 end;
    v_since := v_today;
  end if;

  insert into public.capcarriere_usage (user_id, day, kind, n)
    values (v_user, v_today, p_kind, 0)
    on conflict (user_id, day, kind) do nothing;
  perform 1 from public.capcarriere_usage
    where user_id = v_user and day = v_today and kind = p_kind
    for update;
  select coalesce(sum(n), 0) into v_used from public.capcarriere_usage
    where user_id = v_user and kind = p_kind and day >= v_since;

  if v_used >= v_limit then return 'limit'; end if;

  update public.capcarriere_usage set n = n + 1
    where user_id = v_user and day = v_today and kind = p_kind;
  return 'ok';
end;
$$;

create or replace function public.capcarriere_my_access()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'actif', coalesce(a.ends_at > now(), false),
    'plan_code', a.plan_code,
    'ends_at', a.ends_at,
    'essai_utilise', exists (
      select 1 from public.capcarriere_usage u
      where u.user_id = auth.uid() and u.kind = 'essai_entretien' and u.n > 0
    )
  )
  from (select 1) x
  left join public.capcarriere_access a on a.user_id = auth.uid();
$$;

update public.billing_plans set access_until = null, name = 'CapCarriere pack Etudes en France', updated_at = now() where code = 'cc_eef';

drop function if exists public.capcarriere_demander_remboursement();
drop function if exists public.capcarriere_garantie(uuid);
-- La colonne access_until reste, vide : elle ne gene rien.

commit;
