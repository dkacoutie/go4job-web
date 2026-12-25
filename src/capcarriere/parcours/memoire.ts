// Reponses et choix gardes sur cet appareil seulement, pour reprendre plus tard.
import type { Reponses } from "./types.ts";

const CLE = "capcarriere.parcours.v1";
export type Souvenir = { reponses: Reponses; choix: string[]; etape: string };

export function lireSouvenir(): Souvenir | null {
  try {
    const s = JSON.parse(window.localStorage.getItem(CLE) ?? "null") as Souvenir | null;
    if (!s || typeof s !== "object" || typeof s.reponses !== "object" || !s.reponses) return null;
    return { reponses: s.reponses, choix: Array.isArray(s.choix) ? s.choix.map(String) : [], etape: String(s.etape ?? "pays") };
  } catch {
    return null;
  }
}
export function garderSouvenir(s: Souvenir) {
  try {
    window.localStorage.setItem(CLE, JSON.stringify(s));
  } catch {
    // Navigation privee ou memoire pleine : le parcours marche sans.
  }
}
export function effacerSouvenir() {
  try {
    window.localStorage.removeItem(CLE);
  } catch {
    // rien a faire
  }
}
