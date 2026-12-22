-- Espace recruteur : TDR rédigés comme un document complet (12/12/2026).
-- Trois champs de plus, tous facultatifs : objectif du poste, lieu de
-- travail (sur place, à distance, hybride) et objet du mail exigé.
alter table public.recruteur_offres
  add column if not exists objectif text,
  add column if not exists modalite text,
  add column if not exists candidature_objet text;

alter table public.recruteur_offres
  drop constraint if exists recruteur_offres_modalite_check;
alter table public.recruteur_offres
  add constraint recruteur_offres_modalite_check
  check (modalite is null or modalite in ('sur_place', 'distance', 'hybride'));
