alter table public.recruteur_offres drop constraint if exists recruteur_offres_modalite_check;
alter table public.recruteur_offres
  drop column if exists objectif,
  drop column if exists modalite,
  drop column if exists candidature_objet;
