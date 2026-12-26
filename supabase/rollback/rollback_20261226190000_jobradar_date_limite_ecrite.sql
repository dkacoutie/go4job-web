-- Retour arrière de 20261226190000_jobradar_date_limite_ecrite.sql
-- Les dates déjà raccourcies restent; pour les rendre, relire la sauvegarde notée au journal.
begin;
drop trigger if exists trg_set_job_expires_at_texte on public.jobs;
drop function if exists public.jobradar_trg_date_limite_ecrite();
drop function if exists public.jobradar_date_limite_ecrite(text, date);
commit;
