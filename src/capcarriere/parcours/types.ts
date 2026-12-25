// Parcours d'orientation « etudier a l'etranger » : types partages.
// Tout se calcule sur l'appareil du candidat : aucune reponse n'est envoyee,
// ni a une IA ni a notre serveur, pendant les questions.

export type PaysEtude = "France" | "Canada" | "Belgique";
export const PAYS_ETUDE: PaysEtude[] = ["France", "Canada", "Belgique"];

/** Conditions comparables d'une fiche (voir donnees/selection.json). */
export type Regles = {
  niveau_entree: string | null;
  domaines: string[];
  note_minimale_publiee: { seuil: number; echelle: string } | null;
  nationalites_acceptees: string[] | null;
  nationalites_exclues: string[] | null;
  age_moins_de: number | null;
  francais: string | null;
  anglais: string | null;
  equivalence_du_bac_deja_obtenue: boolean;
  date_limite_iso: string | null;
  date_a_verifier_espace_campus_france: boolean;
  lettre_sans_ia: boolean;
  liee_a: string | null;
  /** Identifiants des etablissements qui ouvrent droit a la bourse. */
  liee_a_ids: string[] | null;
  /** Autres diplomes acceptes a l'entree. */
  niveau_entree_aussi: string[];
  note_porte_sur: "moyenne du bac" | "études supérieures" | null;
  /** Conditions encore ouvertes : la fiche reste « a verifier ». */
  points_a_dire: string[];
  /** Conseils utiles, sans effet sur l'etiquette. */
  conseils: string[];
};

export type Fiche = {
  id: string;
  type: "formation" | "bourse";
  pays: PaysEtude;
  nom: string;
  etablissement: string;
  ville: string;
  niveau: string;
  langue: string;
  duree: string;
  cout_scolarite: string;
  date_limite: string;
  statut_date: string;
  comment_postuler: string;
  selectivite: string;
  url: string;
  verifie_le: string;
  relu_deuxieme_fois: boolean;
  aide_ia: string;
  intermediaire_refuse: string;
  mode_du_pack: string;
  etablissement_id: string;
  regles: Regles;
  /** Prix court a afficher et montant approche en euros, pour le classement seulement. */
  prix?: { texte: string; tri: number | null };
};

export type Selection = { releve_le: string; statut: string; fiches: Fiche[] };

/** Ou en est le candidat : lycee, bac obtenu, puis annee d'etudes apres le bac. */
export type Niveau = "lycee" | "bac" | "1" | "2" | "3" | "4" | "5";
export type Etat = "encours" | "reussie" | "arretee";
export type Entree = "suite" | "reprise" | "tout";
export type EchelleNote = "20" | "100" | "4";

export type Reponses = {
  /** Vide : aucun pays choisi, on garde les trois. */
  pays?: PaysEtude[];
  /** Les mots exacts du candidat, jamais corriges. */
  etudes?: string;
  /** Domaines qu'il a confirmes pour ses etudes actuelles. */
  domaines?: string[];
  niveau?: Niveau;
  etat?: Etat;
  /** Ce qu'il veut etudier : domaines, ou "ouvert" s'il hesite. */
  cible?: string[] | "ouvert";
  cibleTexte?: string;
  entree?: Entree;
  /** Code pays a deux lettres. */
  nationalite?: string;
  residence?: string;
  moyenne?: { valeur: number; echelle: EchelleNote };
  matieres?: { nom: string; note: string }[];
  francais?: "etudes" | "A2" | "B1" | "B2" | "C1";
  anglais?: "aucun" | "A2" | "B1" | "B2" | "C1";
  budget?: "bourse" | "partie" | "finance" | "nsp";
  rentree?: "2027" | "2028";
  equivalence?: boolean;
  /** Age, jamais la date de naissance. */
  age?: number;
};

/** Un ecran du parcours. « precisions » n'apparait que si une fiche retenue en a besoin. */
export type EtapeId = "pays" | "etudes" | "cible" | "entree" | "nationalite" | "moyenne" | "langues" | "projet" | "precisions";

export type CodeBlocage = "pays" | "niveau" | "deja" | "entree" | "domaine" | "nationalite" | "note" | "equivalence" | "age" | "date";

export type Avis = {
  fiche: Fiche;
  etat: "correspond" | "verifier" | "non";
  /** Domaine voisin de celui qu'il vise : montre a part. */
  voisin: boolean;
  /** Il continue, ou il recommence un programme depuis le debut. */
  entree: "suite" | "reprise" | null;
  raisons: string[];
  aVerifier: string[];
  aPrevoir: string[];
  /** Conseils de la fiche, sans effet sur l'etiquette. */
  conseils: string[];
  /** Ce que l'ecole dit de l'IA et des intermediaires, a montrer avant la lettre. */
  consignes: string[];
  blocages: { code: CodeBlocage; texte: string; issue?: string }[];
  prix: { texte: string; tri: number | null };
  /** Date a tenir : la plus proche entre l'ecole et l'espace Campus France du pays. */
  limite: { iso: string; sure: boolean; campusFrance: boolean } | null;
  /** Jours restants avant cette date. */
  jours: number | null;
};
