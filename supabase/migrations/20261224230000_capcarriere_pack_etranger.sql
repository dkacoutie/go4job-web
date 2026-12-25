-- CapCarriere : pack « Etudier a l'etranger » (oui de Dieudonne au prix, a la
-- duree et a la garantie le 24/12/2026, 21 h 40). A APPLIQUER AVEC SON ACCORD.
-- Un seul lot. Retour arriere : docs/capcarriere/retour-arriere-pack-etranger.sql
--
-- Ne touche ni au prix, ni aux pass JobRadar, ni a activate_pass_from_payment
-- (la version en production prolonge deja un pass en cours ; la copie du depot
-- du 11/03/2026 est plus ancienne : ne jamais la relancer).
--
-- 1) cc_eef : acces jusqu'au 30/09/2027 au lieu de 30 jours. JobRadar reste
--    compris 30 jours (duration_days ne change pas).
-- 2) Limites pour tout le pack : 20 textes, 40 seances d'entretien.
-- 3) Garantie de 7 jours calculee ici, jamais a l'ecran.
-- 4) Suivi du dossier dans le compte (choix, pieces, dates), effacable.

begin;

-- 1) Date de fin fixe ------------------------------------------------------------
alter table public.billing_plans add column if not exists access_until timestamptz;
comment on column public.billing_plans.access_until is 'Fin d''acces fixe d''un pack CapCarriere. Vide : la duree en jours s''applique.';

update public.billing_plans
  set access_until = '2027-09-30 23:59:00+00',
      name = 'CapCarriere pack Etudier a l''etranger',
      updated_at = now()
  where code = 'cc_eef';

-- Tout acheteur de l'ancienne version recoit la nouvelle duree.
update public.capcarriere_access a
  set ends_at = p.access_until, updated_at = now()
  from public.billing_plans p
  where p.code = a.plan_code and p.access_until is not null and a.ends_at < p.access_until;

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
revoke all on function public.capcarriere_grant_from_payment(uuid) from public, anon, authenticated;

-- 2) Demandes de remboursement -----------------------------------------------------
create table if not exists public.capcarriere_remboursements (
  payment_id uuid primary key references public.billing_payments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  demande_le timestamptz not null default now(),
  rendu_le timestamptz
);
alter table public.capcarriere_remboursements enable row level security;
revoke all on public.capcarriere_remboursements from anon, authenticated;
-- Aucune politique : seules les fonctions ci-dessous lisent et ecrivent.

-- Etat de la garantie d'une personne. Heure et compteurs du serveur.
create or replace function public.capcarriere_garantie(p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_access public.capcarriere_access%rowtype;
  v_grant record;
  v_textes integer;
  v_retours integer;
  v_jusqua timestamptz;
begin
  select * into v_access from public.capcarriere_access where user_id = p_user and ends_at > now();
  if not found then return jsonb_build_object('possible', false); end if;
  select g.payment_id, coalesce(b.paid_at, g.created_at) as paye_le into v_grant
    from public.capcarriere_grants g join public.billing_payments b on b.id = g.payment_id
    where g.user_id = p_user order by g.created_at desc limit 1;
  if not found then return jsonb_build_object('possible', false); end if;
  if exists (select 1 from public.capcarriere_remboursements where payment_id = v_grant.payment_id) then
    return jsonb_build_object('possible', false, 'demandee', true);
  end if;
  select coalesce(sum(n) filter (where kind = 'dossier'), 0), coalesce(sum(n) filter (where kind = 'retour'), 0)
    into v_textes, v_retours
    from public.capcarriere_usage
    where user_id = p_user and day >= (v_grant.paye_le at time zone 'UTC')::date;
  v_jusqua := v_grant.paye_le + interval '168 hours';
  return jsonb_build_object(
    'possible', now() < v_jusqua and v_textes = 0 and v_retours < 5,
    'jusqua', v_jusqua, 'textes', v_textes, 'retours', v_retours, 'payment_id', v_grant.payment_id);
end;
$$;
revoke all on function public.capcarriere_garantie(uuid) from public, anon, authenticated;

create or replace function public.capcarriere_demander_remboursement()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_g jsonb;
  v_p public.billing_payments%rowtype;
begin
  if v_user is null then return jsonb_build_object('etat', 'refuse'); end if;
  -- Verrou : une preparation lancee au meme moment passe avant ou apres, jamais entre les deux.
  perform 1 from public.capcarriere_access where user_id = v_user for update;
  v_g := public.capcarriere_garantie(v_user);
  if (v_g->>'demandee')::boolean is true then return jsonb_build_object('etat', 'deja'); end if;
  if (v_g->>'possible')::boolean is not true then return jsonb_build_object('etat', 'refuse'); end if;
  select * into v_p from public.billing_payments where id = (v_g->>'payment_id')::uuid;
  insert into public.capcarriere_remboursements (payment_id, user_id) values (v_p.id, v_user) on conflict do nothing;
  insert into public.billing_events(user_id, event_type, payload)
    values (v_user, 'capcarriere_refund_requested', jsonb_build_object('payment_id', v_p.id));
  return jsonb_build_object('etat', 'demande', 'reference', v_p.provider_payment_id, 'montant', v_p.amount_minor, 'devise', v_p.currency);
end;
$$;
revoke all on function public.capcarriere_demander_remboursement() from public, anon;
grant execute on function public.capcarriere_demander_remboursement() to authenticated;

-- A lancer apres le remboursement fait dans Paystack : ferme l'acces.
create or replace function public.capcarriere_marquer_rembourse(p_payment_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid;
begin
  update public.capcarriere_remboursements set rendu_le = now()
    where payment_id = p_payment_id and rendu_le is null returning user_id into v_user;
  if v_user is null then return 'introuvable'; end if;
  update public.capcarriere_access set ends_at = now(), updated_at = now() where user_id = v_user and ends_at > now();
  return 'ok';
end;
$$;
revoke all on function public.capcarriere_marquer_rembourse(uuid) from public, anon, authenticated;
grant execute on function public.capcarriere_marquer_rembourse(uuid) to service_role;

-- 3) Limites -----------------------------------------------------------------------
create or replace function public.capcarriere_take_quota(p_kind text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_access public.capcarriere_access%rowtype;
  v_fixe boolean;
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

  -- Remboursement demande : plus de preparation en attendant.
  if exists (select 1 from public.capcarriere_remboursements where user_id = v_user and rendu_le is null) then
    return 'refund';
  end if;

  select access_until is not null into v_fixe from public.billing_plans where code = v_access.plan_code;
  if p_kind in ('dossier', 'entretien') then
    if v_fixe then
      -- Pack a date fixe : un total pour tout le pack, sans remise a zero.
      v_limit := case when p_kind = 'dossier' then 20 else 40 end;
      v_since := (v_access.period_start at time zone 'UTC')::date;
    else
      v_limit := case when p_kind = 'dossier' then 12 else 40 end;
      v_since := (public.capcarriere_period_start(v_access.period_start) at time zone 'UTC')::date;
    end if;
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

-- Etat affiche dans l'espace. Les champs d'avant ne changent pas : l'ancienne
-- page continue de marcher tant que la nouvelle n'est pas en ligne.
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
    ),
    'textes_restants', greatest(0, 20 - (select coalesce(sum(u.n), 0) from public.capcarriere_usage u
      where u.user_id = auth.uid() and u.kind = 'dossier' and u.day >= (a.period_start at time zone 'UTC')::date)),
    'seances_restantes', greatest(0, 40 - (select coalesce(sum(u.n), 0) from public.capcarriere_usage u
      where u.user_id = auth.uid() and u.kind = 'entretien' and u.day >= (a.period_start at time zone 'UTC')::date)),
    'garantie', public.capcarriere_garantie(auth.uid()) - 'payment_id'
  )
  from (select 1) x
  left join public.capcarriere_access a on a.user_id = auth.uid();
$$;
revoke all on function public.capcarriere_my_access() from public, anon;
grant execute on function public.capcarriere_my_access() to authenticated;

-- 4) Suivi du dossier dans le compte --------------------------------------------------
-- Choix, etat des pieces, dates de depot, reponses des ecoles. Jamais les
-- textes, le CV, la moyenne ni la nationalite : ils restent sur l'appareil.
create table if not exists public.capcarriere_suivi (
  user_id uuid primary key references auth.users(id) on delete cascade,
  donnees jsonb not null check (jsonb_typeof(donnees) = 'object' and octet_length(donnees::text) <= 40000),
  maj timestamptz not null default now()
);
alter table public.capcarriere_suivi enable row level security;
drop policy if exists capcarriere_suivi_proprietaire on public.capcarriere_suivi;
create policy capcarriere_suivi_proprietaire on public.capcarriere_suivi
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.capcarriere_suivi from anon, authenticated;
grant select, insert, update, delete on public.capcarriere_suivi to authenticated;

commit;
