-- Vitesse (19/12/2026) : le compactage complet de public.jobs (VACUUM FULL)
-- tournait chaque jour a 5h10 UTC malgre son nom "hebdo". Pendant 30 a 50 s,
-- il bloque toute lecture des offres : un visiteur arrive sur une page qui
-- ne repond plus. Il passe au dimanche seulement ; le nettoyage automatique
-- de Postgres (autovacuum) continue chaque jour et reutilise la place liberee.
-- Deja applique en base le 19/12/2026 (cron.alter_job).
begin;
select cron.alter_job(
  (select jobid from cron.job where jobname = 'jobradar_compactage_hebdo'),
  schedule := '10 5 * * 0'
);
commit;
