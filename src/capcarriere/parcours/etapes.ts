// Ordre des ecrans. Chaque reponse decide de la suite : un ecran qui ne peut
// rien changer a la liste n'est pas montre.
import { acquis, bilan, dateDuJour } from "./moteur.ts";
import { FICHES } from "./donnees.ts";
import type { EtapeId, Fiche, Reponses } from "./types.ts";

/** Ce qui manque encore pour trancher les fiches retenues. */
export function precisionsUtiles(r: Reponses, aujourdhui = dateDuJour(), fiches: Fiche[] = FICHES): { equivalence: boolean; ages: number[] } {
  // On regarde comme si ces deux reponses n'etaient pas donnees, pour que
  // l'ecran ne disparaisse pas une fois rempli.
  const b = bilan({ ...r, equivalence: undefined, age: undefined }, aujourdhui, fiches);
  const vues = [...b.formations, ...b.bourses];
  return {
    equivalence: vues.some((x) => x.fiche.regles.equivalence_du_bac_deja_obtenue),
    ages: [...new Set(vues.map((x) => x.fiche.regles.age_moins_de).filter((x): x is number => x !== null))].sort((a, b2) => a - b2),
  };
}

export function etapes(r: Reponses, aujourdhui = dateDuJour(), fiches: Fiche[] = FICHES): EtapeId[] {
  const l: EtapeId[] = ["pays", "etudes", "cible"];
  const a = acquis(r);
  // Au lycee ou avec le bac seul, on entre en premiere annee : rien a choisir.
  if (a !== undefined && a >= 1) l.push("entree");
  l.push("nationalite", "moyenne", "langues", "projet");
  const p = precisionsUtiles(r, aujourdhui, fiches);
  if (p.equivalence || p.ages.length) l.push("precisions");
  return l;
}

/** Champs effaces quand une reponse plus haute change : ils en dependaient. */
export function nettoyer(avant: Reponses, apres: Reponses): Reponses {
  const r = { ...apres };
  if (avant.niveau !== r.niveau || avant.etat !== r.etat) {
    const x = acquis(avant);
    const y = acquis(r);
    if (x !== y && (x ?? 0) >= 3 !== (y ?? 0) >= 3) delete r.entree;
    if (y === 0) delete r.entree;
  }
  if (JSON.stringify(avant.domaines) !== JSON.stringify(r.domaines) && JSON.stringify(avant.cible) === JSON.stringify(avant.domaines)) delete r.cible;
  return r;
}
