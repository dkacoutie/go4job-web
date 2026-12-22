-- Retour arrière de 20261212091000_jobradar_alertes_espacees.sql :
-- remet les horaires d'avant (06:30 en un seul passage de 25, relance à 07:00).
-- Les fonctions restent compatibles : avec un lot de 25 elles se comportent
-- comme avant, à part le journal des tentatives.
begin;
select cron.alter_job(job_id := 62, schedule := '30 6 * * *',
                      command := 'select private.cron_send_job_alert_digest(25, false);');
select cron.unschedule('jobradar_job_alert_digest_suite');
select cron.alter_job(job_id := 35, schedule := '0 7 * * *');
select cron.unschedule('jobradar_envoi_tentatives_menage');
commit;
