-- « Pas pour moi » : raison facultative (metier, lieu, niveau, autre), utilisée par le tri des alertes.
alter table public.job_feedback add column if not exists reason text;
