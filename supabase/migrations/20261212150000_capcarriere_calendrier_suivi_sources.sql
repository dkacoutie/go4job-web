-- Calendrier CapCarriere : suivi des sources en echec et nouveaux types
-- (demande de Dieudonne, 12/12). Aucune donnee effacee.
--   echecs     : lectures ratees de suite (remis a 0 a la premiere lecture reussie)
--   a_reparer  : vrai apres 2 lectures ratees de suite
--   url_lue    : adresse officielle effectivement lue (adresse de secours comprise)
--   a_verifier : source mise de cote, le site refuse la lecture automatique
alter table public.capcarriere_calendrier_sources
  add column if not exists echecs smallint not null default 0,
  add column if not exists a_reparer boolean not null default false,
  add column if not exists url_lue text;

alter table public.capcarriere_calendrier_sources
  drop constraint if exists capcarriere_calendrier_sources_etat_check,
  add constraint capcarriere_calendrier_sources_etat_check
    check (etat in ('lu', 'illisible', 'erreur', 'a_verifier'));

alter table public.capcarriere_calendrier
  drop constraint if exists capcarriere_calendrier_type_check,
  add constraint capcarriere_calendrier_type_check
    check (type in ('concours_ci', 'concours_afrique', 'bourse', 'fellowship', 'jeunes_pro', 'humanitaire'));

-- Les 3 sources deja en echec le 12/12 comptent une lecture ratee.
update public.capcarriere_calendrier_sources set echecs = 1 where etat in ('erreur', 'illisible');

-- Planification (faite a la main, comme la creation de la tache) : six lectures
-- par nuit, une toutes les 20 minutes entre 2 h et 4 h, pour faire le tour des
-- sources en quelques nuits sans charger le quota de l'IA.
--   select cron.alter_job(
--     job_id := (select jobid from cron.job where jobname = 'capcarriere-calendrier-nuit'),
--     schedule := '*/20 2-3 * * *');

-- 2026-12-12 apres-midi : 42 sources (bourses d'Etat et concours d'autres pays
-- d'Afrique francophone ajoutes). Les lectures sont etalees sur 4 heures, une
-- toutes les 20 minutes (12 par nuit), pour rester sous la limite d'appels de
-- l'IA. Fait a la main :
--   select cron.alter_job(90, schedule := '*/20 1-4 * * *');
