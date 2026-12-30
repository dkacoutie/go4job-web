-- À lancer seulement APRÈS avoir éteint le crochet « Send Email » dans Supabase > Authentication > Hooks,
-- sinon plus aucun e-mail de connexion ne part.
drop function if exists public.jobradar_email_connexion(jsonb);
drop function if exists public.jobradar_email_connexion_resultat(bigint, text);
drop table if exists private.jobradar_emails_connexion;
