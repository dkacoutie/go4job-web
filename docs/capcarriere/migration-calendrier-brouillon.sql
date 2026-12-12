-- BROUILLON, NON APPLIQUE. A passer en migration seulement avec l'accord de
-- Dieudonne (base de production fygsoucyzmfainnbdpvw).
--
-- Calendrier des concours et des bourses de CapCarriere.
-- Taille attendue : une centaine de lignes au plus, bien moins de 1 Mo.
-- Aucun e-mail envoye par ce brouillon.
--
-- Fonctionnement prevu :
--   * chaque nuit, une source (sur 11) est relue par la fonction
--     capcarriere_outil (etape "calendrier_nuit", a ecrire le jour du oui :
--     meme collecte que l'etape admin, protegee par x-cron-secret, qui
--     remplace les lignes de la source dans la table ci-dessous) ;
--     chaque source est donc relue tous les 11 jours, un seul appel IA par nuit ;
--   * chaque nuit, les entrees dont la date limite est passee depuis
--     7 jours sont effacees ;
--   * la page publique lit la table (lecture seule pour tous).

begin;

create table if not exists public.capcarriere_calendrier (
  id text primary key,                    -- source:cle
  source_id text not null,
  type text not null check (type in ('concours_ci', 'bourse', 'fellowship', 'jeunes_pro')),
  intitule text not null,
  organisme text not null default '',
  destination text not null default '',
  date_limite date,                        -- null : pas encore annoncee
  date_habituelle boolean not null default false,
  date_texte text not null default '',     -- la phrase de la page officielle
  age_max smallint not null default 0,
  diplome text not null default '',
  pays_eligibles text not null default '',
  financement text not null default '',
  lien text not null,
  vu_le date not null default current_date
);

create index if not exists capcarriere_calendrier_date_idx
  on public.capcarriere_calendrier (date_limite);

-- Dernier passage de chaque source (pour le rapport et le tour de nuit).
create table if not exists public.capcarriere_calendrier_sources (
  source_id text primary key,
  etat text not null check (etat in ('lu', 'illisible', 'erreur')),
  entrees smallint not null default 0,
  message text not null default '',
  lu_le timestamptz not null default now()
);

alter table public.capcarriere_calendrier enable row level security;
alter table public.capcarriere_calendrier_sources enable row level security;

create policy capcarriere_calendrier_lecture on public.capcarriere_calendrier
  for select to anon, authenticated using (true);
-- Aucune ecriture directe : seule la fonction (service_role) ecrit.

commit;

-- Planification, appliquee a part (cron.job appartient a supabase_admin),
-- meme modele que les crons JobRadar existants :
--
-- select cron.schedule(
--   'capcarriere-calendrier-nuit',
--   '40 2 * * *',                          -- 2 h 40, heure d'Abidjan
--   $cmd$
--   select net.http_post(
--     url := 'https://fygsoucyzmfainnbdpvw.supabase.co/functions/v1/capcarriere_outil',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'x-cron-secret', (select value from private.app_secrets where key = 'CRON_SECRET'),
--       'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets
--                                      where name = 'supabase_service_role_key')
--     ),
--     body := jsonb_build_object('etape', 'calendrier_nuit'),
--     timeout_milliseconds := 120000
--   );
--   $cmd$
-- );
--
-- select cron.schedule(
--   'capcarriere-calendrier-menage',
--   '50 2 * * *',
--   $cmd$
--   delete from public.capcarriere_calendrier
--   where date_limite is not null and date_limite < current_date - 7;
--   $cmd$
-- );
