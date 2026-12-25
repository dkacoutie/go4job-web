-- Calendrier des concours et des bourses de CapCarriere (accord de Dieudonne, 12/12).
-- Une centaine de lignes au plus, bien moins de 1 Mo. Aucun e-mail.
-- Remplie chaque nuit par la fonction capcarriere_calendrier_nuit (service_role).
-- Rien n'est efface : une entree que la page officielle ne montre plus, ou dont
-- la date est passee, est simplement masquee par la page.

create table if not exists public.capcarriere_calendrier (
  id text primary key,
  source_id text not null,
  type text not null check (type in ('concours_ci', 'bourse', 'fellowship', 'jeunes_pro')),
  intitule text not null,
  organisme text not null default '',
  destination text not null default '',
  date_limite date,
  date_habituelle boolean not null default false,
  date_texte text not null default '',
  age_max smallint not null default 0,
  diplome text not null default '',
  pays_eligibles text not null default '',
  financement text not null default '',
  lien text not null,
  vu_le date not null default current_date
);

create index if not exists capcarriere_calendrier_date_idx
  on public.capcarriere_calendrier (date_limite);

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

create policy capcarriere_calendrier_sources_lecture on public.capcarriere_calendrier_sources
  for select to anon, authenticated using (true);
-- Aucune ecriture pour anon ou authenticated : seule la fonction (service_role) ecrit.

-- Planification, appliquee a part le 12/12 (cron.job appartient a supabase_admin) :
--   select cron.schedule('capcarriere-calendrier-nuit', '40 2,3 * * *', $cmd$
--     select net.http_post(
--       url := 'https://fygsoucyzmfainnbdpvw.supabase.co/functions/v1/capcarriere_calendrier_nuit',
--       headers := jsonb_build_object('Content-Type', 'application/json',
--         'x-cron-secret', (select value from private.app_secrets where key = 'CRON_SECRET'),
--         'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_service_role_key')),
--       body := '{}'::jsonb, timeout_milliseconds := 150000);
--   $cmd$);
-- Deux passages par nuit (2 h 40 et 3 h 40) : chaque source est relue tous les 6 jours environ.
