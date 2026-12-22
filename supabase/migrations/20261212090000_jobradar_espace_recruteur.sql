-- JobRadar : espace recruteur (dépôt d'offre gratuit, aide à la rédaction, « À la une »).
--
-- Tout est additif : nouvelles tables, une source « offres déposées par le
-- recruteur », trois fonctions. Rien de ce qui tourne aujourd'hui n'est modifié.
--
-- Les tables ne sont lisibles que par la fonction edge jobradar_recruteur
-- (service role). Aucune politique RLS : le site n'y accède jamais en direct.
--
-- Interrupteurs (public.app_settings, clé jobradar_espace_recruteur) :
--   publication_ouverte = false : une offre « publiée » reste invisible
--     (is_active = false). Permet d'essayer l'espace sur l'aperçu sans
--     mettre de fausse offre dans le fil ni dans les alertes.
--   paiement_a_la_une = false : le bouton « À la une » montre le prix mais
--     n'encaisse rien.

begin;

-- 1. Source dédiée. Inactive pour l'ingestion : personne ne va « collecter »
--    cette source, les offres y entrent par l'espace recruteur.
insert into public.job_sources (code, name, base_url, url, country, region, is_active, active,
                                ingest_method, ingest_status, source_type, auto_disable_enabled, notes, priority)
values ('jobradar_recruteurs', 'JobRadar, offre déposée par le recruteur',
        'https://jobradar.go4jobapp.com', 'https://jobradar.go4jobapp.com/recruteurs', 'CI', 'CI',
        false, false, 'manual', 'disabled', 'direct', false,
        'Offres déposées par les recruteurs dans l''espace recruteur. Jamais ingérée par un cron.', 100)
on conflict (code) do nothing;

-- 2. Comptes recruteurs (cumulable avec un compte candidat : user_id est
--    rempli si un compte candidat existe avec le même e-mail).
create table if not exists public.recruteur_comptes (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  structure text,
  contact_nom text,
  telephone text,
  user_id uuid references auth.users(id) on delete set null,
  statut text not null default 'actif' check (statut in ('actif', 'bloque')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_login_at timestamptz
);

-- 3. Codes de vérification envoyés par e-mail (on garde seulement l'empreinte).
create table if not exists public.recruteur_codes (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  code_hash text not null,
  ip text,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists recruteur_codes_email_idx on public.recruteur_codes (email, created_at desc);

-- 4. Sessions (jeton aléatoire gardé dans le navigateur, empreinte ici).
create table if not exists public.recruteur_sessions (
  token_hash text primary key,
  compte_id uuid not null references public.recruteur_comptes(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- 5. Offres déposées.
create table if not exists public.recruteur_offres (
  id uuid primary key default gen_random_uuid(),
  compte_id uuid not null references public.recruteur_comptes(id) on delete cascade,
  statut text not null default 'brouillon'
    check (statut in ('brouillon', 'refusee', 'publiee', 'publiee_essai', 'fermee')),
  texte_source text,
  titre text,
  entreprise text,
  ville text,
  pays text not null default 'CI',
  contrat text,
  presentation text,
  missions text,
  profil text,
  date_limite date,
  candidature_email text,
  candidature_url text,
  candidature_consignes text,
  controle jsonb,
  refus_raisons jsonb,
  job_id uuid references public.jobs(id) on delete set null,
  vues integer not null default 0,
  -- Retour des recruteurs pour améliorer la rédaction (demande du 12/12/2026) :
  -- le brouillon d'Ama tel qu'elle l'a écrit, les champs corrigés avant
  -- publication, et la note du recruteur sur le brouillon.
  secteur text,
  brouillon_ia jsonb,
  ecart jsonb,
  note_ia smallint check (note_ia between 1 and 5),
  note_raisons text[],
  note_commentaire text,
  note_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  closed_at timestamptz
);
create index if not exists recruteur_offres_compte_idx on public.recruteur_offres (compte_id, created_at desc);
create unique index if not exists recruteur_offres_job_idx on public.recruteur_offres (job_id) where job_id is not null;

-- 6. « À la une ».
create table if not exists public.recruteur_a_la_une (
  id uuid primary key default gen_random_uuid(),
  offre_id uuid not null references public.recruteur_offres(id) on delete cascade,
  compte_id uuid not null references public.recruteur_comptes(id) on delete cascade,
  formule text not null check (formule in ('une', 'pack5')),
  montant_xof integer not null,
  statut text not null default 'demandee'
    check (statut in ('demandee', 'payee', 'active', 'terminee', 'annulee')),
  debut timestamptz,
  fin timestamptz,
  paiement_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists recruteur_a_la_une_actives_idx on public.recruteur_a_la_une (statut, fin);

-- Propositions de règles de rédaction tirées chaque mois des corrections
-- des recruteurs (textes anonymisés). Une proposition n'entre dans les
-- consignes d'Ama qu'une fois passée à statut = 'active'.
create table if not exists public.recruteur_ia_regles (
  id bigint generated always as identity primary key,
  periode date not null,
  nb_offres integer not null default 0,
  note_moyenne numeric(3,2),
  resume text,
  regles jsonb not null default '[]'::jsonb,
  statut text not null default 'proposee' check (statut in ('proposee', 'active', 'rejetee')),
  created_at timestamptz not null default now()
);
create unique index if not exists recruteur_ia_regles_periode_idx on public.recruteur_ia_regles (periode);

-- Essais de rédaction par l'IA (limites validées le 12/12/2026) :
-- 3 offres rédigées par mois et par compte, 5 essais par jour au plus.
create table if not exists public.recruteur_ia_essais (
  id bigint generated always as identity primary key,
  compte_id uuid not null references public.recruteur_comptes(id) on delete cascade,
  offre_id uuid references public.recruteur_offres(id) on delete set null,
  nouvelle_offre boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists recruteur_ia_essais_compte_idx on public.recruteur_ia_essais (compte_id, created_at desc);

alter table public.recruteur_comptes enable row level security;
alter table public.recruteur_codes enable row level security;
alter table public.recruteur_sessions enable row level security;
alter table public.recruteur_offres enable row level security;
alter table public.recruteur_a_la_une enable row level security;
alter table public.recruteur_ia_essais enable row level security;
alter table public.recruteur_ia_regles enable row level security;

revoke all on public.recruteur_comptes, public.recruteur_codes, public.recruteur_sessions,
              public.recruteur_offres, public.recruteur_a_la_une, public.recruteur_ia_essais,
              public.recruteur_ia_regles
  from anon, authenticated;

-- 7. Interrupteurs, éteints.
insert into public.app_settings (key, value)
values ('jobradar_espace_recruteur', jsonb_build_object('publication_ouverte', false, 'paiement_a_la_une', false,
                                                  'ia_offres_par_mois', 3, 'ia_essais_par_jour', 5))
on conflict (key) do nothing;

-- 8. Compteur de vues, appelé par la page publique d'une offre. Ne fait rien
--    pour les offres qui ne viennent pas de l'espace recruteur.
create or replace function public.jobradar_offre_vue(p_job_id uuid)
returns void
language sql
security definer
set search_path to 'public'
as $$
  update public.recruteur_offres
     set vues = vues + 1
   where job_id = p_job_id
     and statut = 'publiee';
$$;
revoke all on function public.jobradar_offre_vue(uuid) from public;
grant execute on function public.jobradar_offre_vue(uuid) to anon, authenticated;

-- 9. Offres « À la une » en cours, pour le haut de la page des offres.
create or replace function public.jobradar_offres_a_la_une(p_countries text[] default array['CI'])
returns table (id uuid, title text, company_name text, location text, contract_type text,
               posted_at timestamptz, fin timestamptz)
language sql
stable
security definer
set search_path to 'public'
as $$
  select distinct on (j.id) j.id, j.title, j.company_name, j.location, j.contract_type, j.posted_at, u.fin
    from public.recruteur_a_la_une u
    join public.recruteur_offres o on o.id = u.offre_id and o.statut = 'publiee'
    join public.jobs j on j.id = o.job_id
   where u.statut = 'active'
     and now() between u.debut and u.fin
     and j.is_active and not j.is_expired
     and (j.country = any(coalesce(nullif(p_countries, '{}'), array['CI']))
          or j.country_codes && coalesce(nullif(p_countries, '{}'), array['CI']))
   order by j.id, u.fin desc
   limit 6;
$$;
revoke all on function public.jobradar_offres_a_la_une(text[]) from public;
grant execute on function public.jobradar_offres_a_la_une(text[]) to anon, authenticated;

-- 10. Entretien quotidien : une offre de recruteur n'est revue par aucune
--     collecte, on la marque « vue » tant que sa date limite n'est pas passée
--     (sinon la purge des offres non revues l'effacerait au bout de 7 jours),
--     et on termine les « À la une » échues.
create or replace function public.jobradar_recruteur_entretien()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_src uuid;
  v_vues int := 0;
  v_fin int := 0;
  v_fermees int := 0;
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

  update public.recruteur_a_la_une
     set statut = 'terminee', updated_at = now()
   where statut = 'active' and fin < now();
  get diagnostics v_fin = row_count;

  return jsonb_build_object('offres_revues', v_vues, 'offres_fermees', v_fermees, 'a_la_une_terminees', v_fin);
end;
$$;
revoke all on function public.jobradar_recruteur_entretien() from public, anon, authenticated;

commit;

-- À la mise en ligne seulement (pas dans cette migration) :
--   Analyse mensuelle des corrections, le 1er du mois à 03:20 (heure de Bamako) :
--   select cron.schedule('jobradar_recruteur_analyse_ia', '20 3 1 * *', $$
--     select net.http_post(
--       url := 'https://fygsoucyzmfainnbdpvw.supabase.co/functions/v1/jobradar_recruteur',
--       headers := jsonb_build_object('Content-Type', 'application/json',
--                    'x-cron-secret', (select value from private.app_secrets where key = 'CRON_SECRET')),
--       body := '{"action":"analyse_mensuelle"}'::jsonb,
--       timeout_milliseconds := 60000);
--   $$);
--   select cron.schedule('jobradar_recruteur_entretien', '15 0 * * *',
--                        'select public.jobradar_recruteur_entretien();');
--   update public.app_settings
--      set value = value || '{"publication_ouverte": true}', updated_at = now()
--    where key = 'jobradar_espace_recruteur';
