-- JobRadar « À la une » : 30 jours, garantie de 100 vues, e-mail de confirmation
-- (décision de Dieudonné du 21/12/2026 : 15 000 FCFA les 30 jours, 7 500 FCFA
-- jusqu'au 31/01/2027; le prix lui-même est fixé par la fonction jobradar_recruteur).
begin;

-- 1. Durée enregistrée sur chaque achat (7 jours pour les achats d'avant), vues au
--    départ (pour mesurer les vues gagnées pendant la mise à la une), garantie et
--    e-mail de confirmation envoyés une seule fois.
alter table public.recruteur_a_la_une
  add column if not exists duree_jours integer not null default 7,
  add column if not exists vues_debut integer,
  add column if not exists garantie_prolongee boolean not null default false,
  add column if not exists confirmation_envoyee_at timestamptz;

-- 2. Activation : même contrôle du montant et de la devise, durée lue sur l'achat.
create or replace function public.jobradar_activer_a_la_une(p_reference text, p_montant integer, p_devise text)
returns text
language plpgsql
security definer
set search_path to ''
as $function$
declare
  r public.recruteur_a_la_une;
  v_fin_prec timestamptz;
  v_debut timestamptz;
  v_vues integer;
begin
  select * into r from public.recruteur_a_la_une where paiement_reference = p_reference for update;
  if not found then return 'introuvable'; end if;
  if r.statut in ('active', 'payee', 'terminee') then return 'deja_active'; end if;
  if upper(coalesce(p_devise, '')) <> 'XOF' or coalesce(p_montant, -1) <> r.montant_xof * 100 then
    update public.recruteur_a_la_une set statut = 'annulee', updated_at = now() where id = r.id;
    return 'montant_incorrect';
  end if;
  -- Une offre déjà à la une est prolongée, jamais écrasée.
  select max(fin) into v_fin_prec from public.recruteur_a_la_une
   where offre_id = r.offre_id and statut = 'active' and fin > now() and id <> r.id;
  v_debut := greatest(now(), coalesce(v_fin_prec, now()));
  select vues into v_vues from public.recruteur_offres where id = r.offre_id;
  update public.recruteur_a_la_une
     set statut = 'active', debut = v_debut,
         fin = v_debut + make_interval(days => greatest(coalesce(r.duree_jours, 7), 1)),
         vues_debut = coalesce(v_vues, 0), updated_at = now()
   where id = r.id;
  return 'activee';
end $function$;

-- 3. Entretien quotidien : avant de terminer une mise à la une échue, on applique
--    la garantie (moins de 100 vues gagnées pendant la période : 15 jours de plus,
--    une seule fois, sans frais). Le reste ne change pas.
create or replace function public.jobradar_recruteur_entretien()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_src uuid;
  v_vues int := 0;
  v_fin int := 0;
  v_fermees int := 0;
  v_garanties int := 0;
begin
  select id into v_src from public.job_sources where code = 'jobradar_recruteurs';

  update public.jobs j
     set last_seen_at = now()
   where j.job_source_id = v_src
     and j.is_active
     and (j.expires_at is null or j.expires_at > now());
  get diagnostics v_vues = row_count;

  update public.recruteur_offres o
     set statut = 'fermee', closed_at = now(), updated_at = now()
   where o.statut = 'publiee'
     and o.date_limite is not null
     and o.date_limite < current_date;
  get diagnostics v_fermees = row_count;

  update public.recruteur_a_la_une u
     set fin = u.fin + interval '15 days', garantie_prolongee = true, updated_at = now()
    from public.recruteur_offres o
   where o.id = u.offre_id
     and o.statut = 'publiee'
     and u.statut = 'active'
     and u.fin < now()
     and u.duree_jours >= 30
     and not u.garantie_prolongee
     and u.vues_debut is not null
     and (o.vues - u.vues_debut) < 100;
  get diagnostics v_garanties = row_count;

  update public.recruteur_a_la_une
     set statut = 'terminee', updated_at = now()
   where statut = 'active' and fin < now();
  get diagnostics v_fin = row_count;

  return jsonb_build_object('offres_revues', v_vues, 'offres_fermees', v_fermees,
                            'a_la_une_terminees', v_fin, 'a_la_une_garanties', v_garanties);
end;
$function$;
revoke all on function public.jobradar_recruteur_entretien() from public, anon, authenticated;

commit;
