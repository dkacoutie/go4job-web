-- BROUILLON, NON APPLIQUE. A passer en migration seulement au lancement de
-- CapCarriere, avec l'accord de Dieudonne (base de production).
--
-- Grille choisie par Dieudonne le 12/12/2026 (15 h 09) :
--   cc_7d       semaine  2 900 FCFA : 10 dossiers et 10 entrainements pour les 7 jours
--   cc_30d      mois     6 900 FCFA : 40 dossiers et 40 entrainements par periode de 30 jours
--   cc_90d      3 mois  16 900 FCFA : 40 dossiers et 40 entrainements par periode de 30 jours
--   cc_recharge recharge 1 000 FCFA : 10 dossiers de plus, seulement pour un abonne
--               qui a tout utilise, valables jusqu'a la fin de sa formule
-- Plus de dossier vendu a l'unite. Aucune formule ne se renouvelle seule.
-- Limites du jour gardees : analyse d'offre 15 par jour, retour sur une reponse 30 par jour.
--
-- Tout JobRadar est compris : une formule cc_* passe par
-- activate_pass_from_payment, qui cree ou prolonge la ligne active de
-- billing_subscriptions ; has_active_pass ne regarde pas le code du plan, donc
-- JobRadar voit un pass actif pour la meme duree. Les pages de prix JobRadar
-- n'affichent pas les plans cc_* (filtre dans PricingPage et PricingPlansBlock).
--
-- A brancher au lancement (fonctions deployees, pas dans ce fichier) :
--   paystack_webhook et paystack_verify appellent capcarriere_activate_from_payment
--   au lieu de activate_pass_from_payment quand le code du plan commence par cc_.
--   Le site CapCarriere remplace ses liens WhatsApp par paystack_initialize (plan_code cc_*).
--   paystack_initialize refuse cc_recharge si capcarriere_recharge_allowed() est faux.

begin;

-- 1) Plans et prix ------------------------------------------------------------
insert into public.billing_plans (code, name, duration_days, is_active, sort_order)
values
  ('cc_7d', 'CapCarriere semaine', 7, true, 110),
  ('cc_30d', 'CapCarriere mois', 30, true, 120),
  ('cc_90d', 'CapCarriere 3 mois', 90, true, 130),
  ('cc_recharge', 'CapCarriere recharge 10 dossiers', 0, true, 140)
on conflict (code) do nothing;

-- Prix en euros arrondis a l'euro superieur de la parite fixe (a confirmer).
insert into public.billing_plan_prices (plan_id, currency, amount_minor, country_group, payment_method_type, is_active)
select p.id, v.currency, v.amount, v.grp, v.method, true
from (values
  ('cc_7d', 'XOF', 2900, 'WAEMU', 'mobile_money'),
  ('cc_30d', 'XOF', 6900, 'WAEMU', 'mobile_money'),
  ('cc_90d', 'XOF', 16900, 'WAEMU', 'mobile_money'),
  ('cc_recharge', 'XOF', 1000, 'WAEMU', 'mobile_money'),
  ('cc_7d', 'EUR', 500, 'GLOBAL', 'card'),
  ('cc_30d', 'EUR', 1100, 'GLOBAL', 'card'),
  ('cc_90d', 'EUR', 2600, 'GLOBAL', 'card'),
  ('cc_recharge', 'EUR', 200, 'GLOBAL', 'card')
) as v(code, currency, amount, grp, method)
join public.billing_plans p on p.code = v.code
where not exists (
  select 1 from public.billing_plan_prices x
  where x.plan_id = p.id and x.currency = v.currency and x.country_group = v.grp
);

-- 2) Droits CapCarriere -------------------------------------------------------
create table if not exists public.capcarriere_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan_code text not null check (plan_code in ('cc_7d', 'cc_30d', 'cc_90d')),
  period_start timestamptz not null,   -- debut des periodes de 30 jours
  ends_at timestamptz not null,        -- fin de la formule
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
  kind text not null check (kind in ('analyse', 'dossier', 'entretien', 'retour', 'dossier_recharge')),
  n integer not null default 0,
  primary key (user_id, day, kind)
);

alter table public.capcarriere_access enable row level security;
alter table public.capcarriere_grants enable row level security;
alter table public.capcarriere_usage enable row level security;

create policy capcarriere_access_read_own on public.capcarriere_access
  for select to authenticated using (user_id = (select auth.uid()));
create policy capcarriere_usage_read_own on public.capcarriere_usage
  for select to authenticated using (user_id = (select auth.uid()));
-- Aucune ecriture directe : seules les fonctions ci-dessous ecrivent.

-- Debut de la periode en cours : toute la formule pour cc_7d, sinon le
-- dernier multiple de 30 jours depuis period_start.
create or replace function public.capcarriere_period_start(p_plan text, p_start timestamptz)
returns timestamptz
language sql
stable
as $$
  select case
    when p_plan = 'cc_7d' then p_start
    else p_start + floor(extract(epoch from (now() - p_start)) / (30 * 86400)) * interval '30 days'
  end;
$$;

-- 3) Activation apres paiement (service_role) -------------------------------
create or replace function public.capcarriere_activate_from_payment(p_payment_id uuid)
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
  v_active boolean;
  v_now timestamptz := now();
begin
  if auth.role() <> 'service_role' then
    raise exception 'not_allowed';
  end if;

  select * into v_payment from public.billing_payments where id = p_payment_id for update;
  if not found then raise exception 'payment_not_found'; end if;
  if v_payment.status not in ('paid', 'paid_test') then raise exception 'payment_not_paid'; end if;

  select code, duration_days into v_code, v_days from public.billing_plans where id = v_payment.plan_id;
  if v_code is null or v_code not like 'cc\_%' then raise exception 'not_a_capcarriere_plan'; end if;

  if exists (select 1 from public.capcarriere_grants where payment_id = p_payment_id) then
    return 'already_applied';
  end if;

  select * into v_access from public.capcarriere_access where user_id = v_payment.user_id for update;
  v_active := found and v_access.ends_at > v_now;

  if v_code = 'cc_recharge' then
    if not v_active then
      -- Paye sans formule active : rien a crediter, a rembourser a la main.
      insert into public.billing_events(user_id, event_type, payload)
      values (v_payment.user_id, 'capcarriere_recharge_without_plan', jsonb_build_object('payment_id', p_payment_id));
      return 'recharge_without_plan';
    end if;
    update public.capcarriere_access
      set extra_dossiers = extra_dossiers + 10, updated_at = v_now
      where user_id = v_payment.user_id;
  else
    -- Tout JobRadar pour la meme duree (cree ou prolonge le pass).
    perform public.activate_pass_from_payment(p_payment_id);

    if v_active then
      -- Formule encore active : la nouvelle s'ajoute a la fin. Une semaine
      -- ne remplace pas un mois ; un mois pris apres une semaine ouvre les
      -- periodes de 30 jours a partir de maintenant.
      update public.capcarriere_access
        set ends_at = ends_at + (v_days || ' days')::interval,
            plan_code = case when plan_code = 'cc_7d' then v_code else plan_code end,
            period_start = case when plan_code = 'cc_7d' and v_code <> 'cc_7d' then v_now else period_start end,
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
  end if;

  insert into public.capcarriere_grants(payment_id, user_id, plan_code)
  values (p_payment_id, v_payment.user_id, v_code);
  return 'ok';
end;
$$;

revoke all on function public.capcarriere_activate_from_payment(uuid) from public, anon, authenticated;

-- 4) Limites ------------------------------------------------------------------
-- La recharge n'est proposee qu'a un abonne qui a utilise tous ses dossiers.
-- Un compte connecte ne peut interroger que son propre droit.
create or replace function public.capcarriere_recharge_allowed(p_user uuid default null)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user uuid := case when auth.role() = 'service_role' then coalesce(p_user, auth.uid()) else auth.uid() end;
  v_access public.capcarriere_access%rowtype;
  v_used integer;
  v_limit integer;
begin
  select * into v_access from public.capcarriere_access where user_id = v_user;
  if not found or v_access.ends_at <= now() then return false; end if;
  if v_access.extra_dossiers > 0 then return false; end if;
  v_limit := case when v_access.plan_code = 'cc_7d' then 10 else 40 end;
  select coalesce(sum(n), 0) into v_used from public.capcarriere_usage
    where user_id = v_user and kind = 'dossier'
      and day >= (public.capcarriere_period_start(v_access.plan_code, v_access.period_start) at time zone 'UTC')::date;
  return v_used >= v_limit;
end;
$$;

-- Rend 'ok', 'no_plan' ou 'limit', et compte l'usage quand c'est 'ok'.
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
  v_periodic boolean := p_kind in ('dossier', 'entretien');
begin
  if v_user is null then return 'no_plan'; end if;
  if p_kind not in ('analyse', 'dossier', 'entretien', 'retour') then
    raise exception 'kind inconnu';
  end if;

  select * into v_access from public.capcarriere_access where user_id = v_user for update;
  if not found or v_access.ends_at <= now() then return 'no_plan'; end if;

  if v_periodic then
    v_limit := case when v_access.plan_code = 'cc_7d' then 10 else 40 end;
    v_since := (public.capcarriere_period_start(v_access.plan_code, v_access.period_start) at time zone 'UTC')::date;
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

  if v_used >= v_limit then
    -- Dossier au-dela de la formule : on prend sur la recharge s'il en reste.
    if p_kind = 'dossier' and v_access.extra_dossiers > 0 then
      update public.capcarriere_access
        set extra_dossiers = extra_dossiers - 1, updated_at = now()
        where user_id = v_user;
      insert into public.capcarriere_usage as u (user_id, day, kind, n)
        values (v_user, v_today, 'dossier_recharge', 1)
        on conflict (user_id, day, kind) do update set n = u.n + 1;
      return 'ok';
    end if;
    return 'limit';
  end if;

  update public.capcarriere_usage set n = n + 1
    where user_id = v_user and day = v_today and kind = p_kind;
  return 'ok';
end;
$$;

revoke all on function public.capcarriere_take_quota(text) from public, anon;
grant execute on function public.capcarriere_take_quota(text) to authenticated;
revoke all on function public.capcarriere_recharge_allowed(uuid) from public, anon;
grant execute on function public.capcarriere_recharge_allowed(uuid) to authenticated, service_role;

commit;
