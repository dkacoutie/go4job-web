-- Retour arrière de 20261211180000_jobradar_candidature_prete.sql
-- Supprime la table des candidatures prêtes et ses fonctions (perte des
-- candidatures préparées, aucune autre donnée touchée).
begin;
drop function if exists public.jobradar_ready_application_close(uuid);
drop function if exists public.jobradar_ready_application_mark_sent(uuid);
drop function if exists public.jobradar_prepare_application(uuid);
drop function if exists public.jobradar_ready_applications_quota();
drop table if exists public.jobradar_ready_applications;
commit;
