// Donnees du parcours : elles vivent a part du code et se remplacent sans le
// toucher (voir scripts/capcarriere-selection.mjs).
import selection from "./donnees/selection.json" with { type: "json" };
import niveaux from "./donnees/niveauEntree.json" with { type: "json" };
import reglesPays from "./donnees/reglesPays.json" with { type: "json" };
import campusFrance from "./donnees/campusFrance.json" with { type: "json" };
import type { Fiche, Selection } from "./types.ts";

export const SELECTION = selection as unknown as Selection;
export const FICHES: Fiche[] = SELECTION.fiches;
export const REGLES_PAYS = reglesPays;

export type RegleEntree = { si: string[]; entree: string[]; message?: string; certitude: string };
export type EntreePays = { qui_decide: string; regles: RegleEntree[]; mise_a_niveau?: string };
export const NIVEAU_ENTREE = niveaux as unknown as {
  pays: Record<"France" | "Canada_Quebec" | "Canada_hors_Quebec" | "Belgique", EntreePays>;
  question_a_copier: string;
};

/** Date limite de l'espace Campus France, selon le pays de residence. */
export type EspaceCampusFrance = { pays: string; premiere_annee: string | null; autres_niveaux: string | null; confirmee: boolean; statut: string };
export const CAMPUS_FRANCE: EspaceCampusFrance[] = campusFrance.pays;
