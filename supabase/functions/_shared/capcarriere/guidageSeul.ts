// Ecoles et bourses qui interdisent un texte ecrit par une IA : l'outil n'en
// ecrit aucun pour elles. Liste ecrite par scripts/capcarriere-selection.mjs.
export const GUIDAGE_SEUL: string[] = /* ids */ ["BE-F08","BE-F09","BE-B01","BE-B05","BE-F29","BE-F30","BE-F31","BE-F32","BE-F33"] /* fin */;

/** Meme regle pour une formation tapee a la main par l'etudiant. */
export const ecoleSansIa = (etablissement: string) => /\bULi[eè]ge\b|\bUniversit[eé] de Li[eè]ge\b/i.test(etablissement);

/** Vrai si une fiche de la demande, ou l'etablissement ecrit dans son texte, interdit l'IA. */
export function sansIa(fiches: unknown[], texte: string): boolean {
  if (fiches.some((f) => GUIDAGE_SEUL.includes(String(f ?? "")))) return true;
  // « Établissement : ... » pour une formation, « 1. Formation, école, ville » pour une liste de voeux.
  return texte.split("\n").some((l) => /^(Établissement :|\d+\. )/.test(l) && ecoleSansIa(l));
}
