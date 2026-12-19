-- Vitesse (19/12/2026, accord de Dieudonne) : 4 index de public.jobs jamais
-- lus depuis le 11/12/2026 (idx_scan = 0, aucune contrainte dessus). Chacun
-- alourdissait l'enregistrement de chaque offre collectee (0,9 s en moyenne).
-- Aucune donnee effacee. Deja applique en base le 19/12/2026.
-- DROP INDEX CONCURRENTLY ne peut pas tourner dans une transaction : a lancer
-- une ligne a la fois.
drop index concurrently if exists public.jobs_company_name_trgm_idx;
drop index concurrently if exists public.jobs_title_fts_fr_active_idx;
drop index concurrently if exists public.jobs_canonical_url_idx;
drop index concurrently if exists public.jobs_job_type_idx;

-- Pour revenir en arriere (une ligne a la fois) :
-- create index concurrently jobs_company_name_trgm_idx on public.jobs using gin (company_name gin_trgm_ops);
-- create index concurrently jobs_title_fts_fr_active_idx on public.jobs using gin (to_tsvector('french'::regconfig, coalesce(title, ''::text))) where (job_status = 'active'::job_lifecycle_status);
-- create index concurrently jobs_canonical_url_idx on public.jobs using btree (canonical_url) where (canonical_url is not null);
-- create index concurrently jobs_job_type_idx on public.jobs using btree (job_type);
