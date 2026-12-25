// Forme du dossier rendu par l'outil CapCarriere (CV, lettre, controles).
// Fichier sans import Deno : partage entre les fonctions, le site et les tests.

export type CcExperience = {
  poste: string;
  employeur: string;
  lieu: string;
  debut: string;
  fin: string;
  realisations: string[];
};

export type CcFormation = {
  diplome: string;
  etablissement: string;
  lieu: string;
  annee: string;
  /** Moyenne, mention, rang, matieres fortes, memoire. Absent des dossiers deja enregistres. */
  details?: string[];
};

export type CcLangue = { langue: string; niveau: string };

export type CcCv = {
  titre: string;
  profil: string;
  experiences: CcExperience[];
  formation: CcFormation[];
  competences: string[];
  langues: CcLangue[];
  certifications: string[];
  autres: { titre: string; contenu: string }[];
};

export type CcLettre = {
  objet: string;
  paragraphes: string[];
  formule: string;
};

export type CcAtsResult = {
  score: number;
  motsClesTrouves: string[];
  motsClesManquants: string[];
  corrections: string[];
};

export type CcDossier = {
  cv: CcCv;
  lettre: CcLettre;
  ats: CcAtsResult;
  /** Ce que le candidat doit verifier avant l'envoi. */
  pointsAVerifier: string[];
  /** Informations qui manquent encore pour un meilleur dossier. */
  informationsManquantes: string[];
  /** Phrases retirees parce qu'elles ne venaient pas du candidat. */
  retraits: string[];
  /** Pieces a joindre que le candidat doit reunir. */
  piecesAJoindre: string[];
};

export function cvToText(cv: CcCv): string {
  const lines: string[] = [cv.titre, cv.profil];
  for (const e of cv.experiences) {
    lines.push(`${e.poste} ${e.employeur} ${e.lieu} ${e.debut} ${e.fin}`);
    lines.push(...e.realisations);
  }
  for (const f of cv.formation) {
    lines.push(`${f.diplome} ${f.etablissement} ${f.lieu} ${f.annee}`);
    lines.push(...(f.details ?? []));
  }
  lines.push(cv.competences.join(", "));
  lines.push(cv.langues.map((l) => `${l.langue} ${l.niveau}`).join(", "));
  lines.push(cv.certifications.join(", "));
  for (const a of cv.autres) lines.push(`${a.titre} ${a.contenu}`);
  return lines.filter(Boolean).join("\n");
}

export function lettreToText(l: CcLettre): string {
  return [l.objet, ...l.paragraphes, l.formule].filter(Boolean).join("\n");
}
