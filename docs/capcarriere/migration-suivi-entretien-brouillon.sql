-- BROUILLON, NON APPLIQUE. A appliquer seulement apres le oui de Dieudonne.
--
-- Suivi de l'entrainement a l'entretien d'un appareil a l'autre.
-- Aujourd'hui les notes restent sur l'appareil du candidat (stockage du
-- navigateur, src/capcarriere/entretienSuivi.ts). Cette table permettra de les
-- retrouver sur un autre telephone ou ordinateur.
--
-- On garde seulement la question et la note : jamais le texte de la reponse,
-- ni le parcours, ni l'offre (seulement son empreinte).

create table if not exists public.capcarriere_entretien_notes (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  offre_cle text not null check (char_length(offre_cle) <= 64),
  question text not null check (char_length(question) <= 500),
  type_question text not null default '' check (char_length(type_question) <= 40),
  note smallint not null check (note between 0 and 10),
  created_at timestamptz not null default now()
);

create index if not exists capcarriere_entretien_notes_user_offre_idx
  on public.capcarriere_entretien_notes (user_id, offre_cle, created_at);

alter table public.capcarriere_entretien_notes enable row level security;

-- Chacun ne voit et n'ajoute que ses propres notes. Pas de modification :
-- une note donnee reste comme elle est.
create policy "capcarriere_notes_select_own" on public.capcarriere_entretien_notes
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "capcarriere_notes_insert_own" on public.capcarriere_entretien_notes
  for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "capcarriere_notes_delete_own" on public.capcarriere_entretien_notes
  for delete to authenticated using ((select auth.uid()) = user_id);
