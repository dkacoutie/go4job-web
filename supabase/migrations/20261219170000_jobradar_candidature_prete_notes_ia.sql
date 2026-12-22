-- Candidature prête : ce que demande l'offre et ce que montre le CV (rempli par
-- la fonction jobradar_application_message). Ajout seul, aucune donnée touchée.
alter table public.jobradar_ready_applications
  add column if not exists match_notes jsonb;

comment on column public.jobradar_ready_applications.match_notes is
  'Rempli par l''IA : langue de l''offre, exigences de l''offre et preuve trouvée dans le CV (ou null), source du texte de l''offre.';
