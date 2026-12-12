-- BROUILLON, NON APPLIQUE. A passer en migration seulement au lancement de
-- CapCarriere, avec l'accord de Dieudonne (base de production).
--
-- Acces a la formule CapCarriere et limites de l'outil IA (grille du 12/12) :
--   preparation de dossier : 10 par semaine (lundi a dimanche, heure d'Abidjan)
--   seance d'entretien     : 10 par semaine
--   analyse d'offre        : 15 par jour (etape gratuite avant la preparation)
--   retour sur une reponse : 30 par jour
-- Formules : 1 semaine (7 j), 1 mois (30 j), 3 mois (90 j), sans renouvellement.
-- Le dossier a l'unite (1 000 FCFA) donne un credit de 1 preparation.

begin;

create table if not exists public.capcarriere_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  ends_at timestamptz,                -- fin de la formule (7, 30 ou 90 jours)
  dossier_credits integer not null default 0 check (dossier_credits >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.capcarriere_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default (now() at time zone 'UTC')::date,
  kind text not null check (kind in ('analyse', 'dossier', 'entretien', 'retour')),
  n integer not null default 0,
  primary key (user_id, day, kind)
);

alter table public.capcarriere_access enable row level security;
alter table public.capcarriere_usage enable row level security;

create policy capcarriere_access_read_own on public.capcarriere_access
  for select to authenticated using (user_id = (select auth.uid()));
create policy capcarriere_usage_read_own on public.capcarriere_usage
  for select to authenticated using (user_id = (select auth.uid()));
-- Aucune ecriture directe : seules la fonction ci-dessous et le webhook de
-- paiement (service_role) ecrivent.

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
  v_active boolean;
  v_limit integer;
  v_used integer;
  v_week_start date := date_trunc('week', now() at time zone 'Africa/Abidjan')::date;
  v_weekly boolean := p_kind in ('dossier', 'entretien');
begin
  if v_user is null then
    return 'no_plan';
  end if;
  if p_kind not in ('analyse', 'dossier', 'entretien', 'retour') then
    raise exception 'kind inconnu';
  end if;

  select * into v_access from public.capcarriere_access where user_id = v_user for update;
  v_active := coalesce(v_access.ends_at > now(), false);

  if not v_active then
    -- Sans formule : analyse et preparation possibles avec un credit d'achat a l'unite.
    if p_kind = 'dossier' and coalesce(v_access.dossier_credits, 0) > 0 then
      update public.capcarriere_access
        set dossier_credits = dossier_credits - 1, updated_at = now()
        where user_id = v_user;
      return 'ok';
    elsif p_kind = 'analyse' and coalesce(v_access.dossier_credits, 0) > 0 then
      null; -- on laisse passer, la limite du jour s'applique plus bas
    else
      return 'no_plan';
    end if;
  end if;

  v_limit := case p_kind when 'dossier' then 10 when 'entretien' then 10 when 'analyse' then 15 else 30 end;

  insert into public.capcarriere_usage as u (user_id, kind, n)
    values (v_user, p_kind, 0)
    on conflict (user_id, day, kind) do nothing;

  -- Verrou sur la ligne du jour, puis total de la semaine pour dossier et entretien.
  perform 1 from public.capcarriere_usage
    where user_id = v_user and day = (now() at time zone 'UTC')::date and kind = p_kind
    for update;
  select coalesce(sum(n), 0) into v_used from public.capcarriere_usage
    where user_id = v_user and kind = p_kind
      and day >= case when v_weekly then v_week_start else (now() at time zone 'UTC')::date end;

  if v_used >= v_limit then
    return 'limit';
  end if;

  update public.capcarriere_usage set n = n + 1
    where user_id = v_user and day = (now() at time zone 'UTC')::date and kind = p_kind;
  return 'ok';
end;
$$;

revoke all on function public.capcarriere_take_quota(text) from public, anon;
grant execute on function public.capcarriere_take_quota(text) to authenticated;

commit;
