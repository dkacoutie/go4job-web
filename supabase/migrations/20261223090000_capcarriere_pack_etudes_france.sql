-- CapCarriere : pack Etudes en France (oui de Dieudonne le 22/12/2026, 9 900 FCFA).
-- A appliquer avec son accord (base de production). Sans suppression.
--
-- Plan cc_eef : 9 900 FCFA, 30 jours. Contenu : projet d'etudes, textes de
-- motivation pour les voeux (jusqu'a 7), CV au format francais, entrainement
-- a l'entretien. Limites sur les 30 jours : 12 dossiers (voeux et projet),
-- 40 seances d'entretien. Limites du jour : 15 lectures de formation,
-- 30 retours sur une reponse. Paiement unique, rien ne se renouvelle seul.
-- JobRadar est compris pour les 30 jours : activate_pass_from_payment cree ou
-- prolonge le pass, comme pour tout plan.
--
-- Essai gratuit, sans formule : une seance d'entretien (5 questions) et
-- 5 retours sur des reponses, une seule fois par compte.
--
-- Activation : paystack_webhook et paystack_verify appellent deja
-- activate_pass_from_payment, qui ecrit billing_subscriptions.source_payment_id.
-- Un declencheur sur billing_subscriptions donne alors l'acces CapCarriere
-- quand le plan paye commence par cc_. Aucune fonction de paiement a changer
-- pour l'activation.

begin;

-- 1) Plan et prix -------------------------------------------------------------
insert into public.billing_plans (code, name, duration_days, is_active, sort_order)
values ('cc_eef', 'CapCarriere pack Etudes en France', 30, true, 150)
on conflict (code) do nothing;

insert into public.billing_plan_prices (plan_id, currency, amount_minor, country_group, payment_method_type, is_active)
select p.id, 'XOF', 9900, 'WAEMU', 'mobile_money', true
from public.billing_plans p
where p.code = 'cc_eef'
  and not exists (
    select 1 from public.billing_plan_prices x
    where x.plan_id = p.id and x.currency = 'XOF'
  );

-- 2) Droits CapCarriere -------------------------------------------------------
create table if not exists public.capcarriere_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan_code text not null check (plan_code like 'cc\_%'),
  period_start timestamptz not null,
  ends_at timestamptz not null,
  extra_dossiers integer not null default 0 check (extra_dossiers >= 0),
  updated_at timestamptz not null default now()
);

-- Un paiement n'est applique qu'une fois.
create table if not exists public.capcarriere_grants (
  payment_id uuid primary key references public.billing_payments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_code text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.capcarriere_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default (now() at time zone 'UTC')::date,
  kind text not null check (kind in ('analyse', 'dossier', 'entretien', 'retour', 'dossier_recharge', 'essai_entretien', 'essai_retour')),
  n integer not null default 0,
  primary key (user_id, day, kind)
);

alter table public.capcarriere_access enable row level security;
alter table public.capcarriere_grants enable row level security;
alter table public.capcarriere_usage enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'capcarriere_access' and policyname = 'capcarriere_access_read_own') then
    create policy capcarriere_access_read_own on public.capcarriere_access
      for select to authenticated using (user_id = (select auth.uid()));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'capcarriere_usage' and policyname = 'capcarriere_usage_read_own') then
    create policy capcarriere_usage_read_own on public.capcarriere_usage
      for select to authenticated using (user_id = (select auth.uid()));
  end if;
end $$;
-- Aucune ecriture directe : seules les fonctions ci-dessous ecrivent.

-- Debut de la periode de 30 jours en cours.
create or replace function public.capcarriere_period_start(p_start timestamptz)
returns timestamptz
language sql
stable
as $$
  select p_start + floor(greatest(extract(epoch from (now() - p_start)), 0) / (30 * 86400)) * interval '30 days';
$$;

-- 3) Acces apres paiement -----------------------------------------------------
-- Appelee par le declencheur ci-dessous, jamais par un client.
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

revoke all on function public.capcarriere_grant_from_payment(uuid) from public, anon, authenticated;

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

revoke all on function public.capcarriere_on_subscription_payment() from public, anon, authenticated;

drop trigger if exists capcarriere_after_subscription_payment on public.billing_subscriptions;
create trigger capcarriere_after_subscription_payment
  after insert or update of source_payment_id on public.billing_subscriptions
  for each row execute function public.capcarriere_on_subscription_payment();

-- 4) Limites et essai gratuit ---------------------------------------------------
-- Rend 'ok', 'essai', 'essai_fini', 'no_plan' ou 'limit', et compte l'usage.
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

revoke all on function public.capcarriere_take_quota(text) from public, anon;
grant execute on function public.capcarriere_take_quota(text) to authenticated;

-- Etat affiche dans l'espace du candidat.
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

revoke all on function public.capcarriere_my_access() from public, anon;
grant execute on function public.capcarriere_my_access() to authenticated;

commit;
