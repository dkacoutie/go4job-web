// « Mon parcours » : Ama pose une seule question courte à la fois pour enrichir
// le profil (26/12/2026, demande de Dieudonné). Logique pure, sans base, testable.
//
// Où c'est gardé, sans nouvelle colonne :
//   profiles.jobradar_onboarding.parcours : réponses, compétences proposées et refusées
//   profiles.skills       : compétences confirmées par la personne (« Oui ») seulement
//   profiles.work_langs   : langues de travail
//   profiles.headline     : dernier métier, si le titre du profil est vide
// Rien de sensible n'est demandé, et la personne peut tout effacer.

export type QuestionId = "formation" | "dernier_metier" | "outils" | "langues" | "mobilite";

export type Choix = { id: string; label: string };
export type Question = { id: QuestionId; texte: string; choix: Choix[]; plusieurs: boolean; libre: boolean };

export type Parcours = {
  formation?: string;
  dernier_metier?: string;
  outils?: string[];
  langues?: string[];
  mobilite?: string[];
  proposees?: string[];
  refusees?: string[];
  confirmees?: string[];
  mis_a_jour?: string;
};

export const FORMATIONS: Choix[] = [
  { id: "sans", label: "Sans diplôme" },
  { id: "bac", label: "Bac" },
  { id: "bac2", label: "Bac+2" },
  { id: "bac3", label: "Bac+3" },
  { id: "bac5", label: "Bac+5 ou plus" },
  { id: "autre", label: "Autre" },
];

const LANGUES: Choix[] = [
  { id: "Français", label: "Français" },
  { id: "Anglais", label: "Anglais" },
  { id: "Espagnol", label: "Espagnol" },
  { id: "Arabe", label: "Arabe" },
  { id: "Portugais", label: "Portugais" },
];

const MOBILITE: Choix[] = [
  { id: "teletravail", label: "En télétravail" },
  { id: "autre_ville", label: "Dans une autre ville" },
  { id: "pays_voisins", label: "Dans un pays voisin" },
  { id: "aucune", label: "Seulement près de chez moi" },
];

// Familles de métiers : outils courants et compétences qu'Ama peut proposer.
// Une compétence proposée n'est jamais notée sans le « Oui » de la personne.
const FAMILLES: Array<{ mots: string[]; outils: string[]; base: string[]; parOutil?: Record<string, string> }> = [
  { mots: ["dessinat", "projeteur", "dao", "btp", "genie civil", "batiment", "metreur", "architect"], outils: ["AutoCAD", "Revit", "ArchiCAD", "SketchUp", "Excel"], base: ["Lecture de plans de bâtiment", "Calcul de quantités (métrés)"], parOutil: { AutoCAD: "Dessin sur AutoCAD", Revit: "Maquette BIM sur Revit", ArchiCAD: "Dessin sur ArchiCAD", SketchUp: "Modélisation 3D sur SketchUp", Excel: "Tableaux sur Excel" } },
  { mots: ["vente", "vendeu", "commercial", "e commerce", "ecommerce", "sales", "caiss", "clientele"], outils: ["WhatsApp Business", "Facebook", "Instagram", "Excel", "Caisse enregistreuse"], base: ["Accueil et conseil des clients", "Prospection de clients"], parOutil: { "WhatsApp Business": "Vente sur WhatsApp Business", Facebook: "Vente sur Facebook", Instagram: "Vente sur Instagram", Excel: "Suivi des ventes sur Excel", "Caisse enregistreuse": "Tenue d'une caisse" } },
  { mots: ["assistant", "secretair", "administrat", "virtuel", "receptionn"], outils: ["Word", "Excel", "Google Agenda", "Canva", "Outlook"], base: ["Gestion d'agenda", "Rédaction de courriers", "Classement et archivage"], parOutil: { Word: "Rédaction sur Word", Excel: "Tableaux sur Excel", "Google Agenda": "Organisation sur Google Agenda", Canva: "Visuels simples sur Canva", Outlook: "Gestion des e-mails sur Outlook" } },
  { mots: ["ressources humaines", "rh", "rrh", "recrutement", "paie"], outils: ["Excel", "Sage Paie", "LinkedIn", "Word"], base: ["Suivi des dossiers du personnel", "Organisation des recrutements"], parOutil: { Excel: "Tableaux RH sur Excel", "Sage Paie": "Paie sur Sage", LinkedIn: "Recherche de candidats sur LinkedIn", Word: "Rédaction de contrats sur Word" } },
  { mots: ["enseign", "professeur", "formateur", "educat", "repetiteur", "animat"], outils: ["Word", "PowerPoint", "Google Classroom", "Zoom"], base: ["Préparation de cours", "Animation d'un groupe"], parOutil: { Word: "Supports de cours sur Word", PowerPoint: "Présentations sur PowerPoint", "Google Classroom": "Cours en ligne sur Google Classroom", Zoom: "Cours à distance sur Zoom" } },
  { mots: ["communication", "community", "marketing", "reseaux sociaux"], outils: ["Canva", "Facebook", "Instagram", "Meta Business Suite", "CapCut"], base: ["Rédaction de publications", "Suivi d'une page de réseau social"], parOutil: { Canva: "Visuels sur Canva", "Meta Business Suite": "Publicité sur Meta Business Suite", CapCut: "Montage vidéo sur CapCut", Facebook: "Animation d'une page Facebook", Instagram: "Animation d'un compte Instagram" } },
  { mots: ["comptab", "financ", "gestion"], outils: ["Excel", "Sage", "Odoo", "QuickBooks"], base: ["Saisie comptable", "Rapprochement bancaire"], parOutil: { Excel: "Tableaux sur Excel", Sage: "Comptabilité sur Sage", Odoo: "Comptabilité sur Odoo", QuickBooks: "Comptabilité sur QuickBooks" } },
  { mots: ["chauffeur", "conducteur", "livreur"], outils: ["Permis B", "Permis C", "GPS"], base: ["Conduite en sécurité", "Livraison dans les délais"], parOutil: { "Permis B": "Permis B", "Permis C": "Permis C (poids lourds)", GPS: "Itinéraires avec GPS" } },
  { mots: ["soign", "infirm", "auxiliaire", "sante"], outils: ["Prise de constantes", "Dossier patient"], base: ["Aide aux soins quotidiens", "Hygiène et sécurité des patients"], parOutil: { "Prise de constantes": "Prise de constantes", "Dossier patient": "Tenue du dossier patient" } },
];

function sansAccents(s: string) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function familleDe(metier: string) {
  const m = ` ${sansAccents(metier).replace(/[^a-z0-9]+/g, " ")} `;
  return FAMILLES.find((f) => f.mots.some((w) => m.includes(w.length <= 3 ? ` ${w} ` : w))) ?? null;
}

// La question suivante : la première qui n'a pas encore de réponse.
export function questionSuivante(p: Parcours, metier: string, aDesLangues: boolean): Question | null {
  const fam = familleDe(metier);
  if (!p.formation) return { id: "formation", texte: "Quel est ton niveau de formation ?", choix: FORMATIONS, plusieurs: false, libre: false };
  if (!p.dernier_metier) return { id: "dernier_metier", texte: "Quel est ton dernier emploi ou stage ? Quelques mots suffisent.", choix: [{ id: "aucun", label: "Je n'ai pas encore travaillé" }], plusieurs: false, libre: true };
  if (fam && !p.outils) return { id: "outils", texte: "Quels outils sais-tu utiliser ?", choix: [...fam.outils.map((o) => ({ id: o, label: o })), { id: "aucun", label: "Aucun de ceux-là" }], plusieurs: true, libre: false };
  if (!p.langues && !aDesLangues) return { id: "langues", texte: "Dans quelles langues peux-tu travailler ?", choix: LANGUES, plusieurs: true, libre: false };
  if (!p.mobilite) return { id: "mobilite", texte: "Peux-tu travailler ailleurs ?", choix: MOBILITE, plusieurs: true, libre: false };
  return null;
}

export function valeurValide(q: QuestionId, v: unknown): string | string[] | null {
  if (q === "dernier_metier") {
    const t = String(v ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 80);
    return t || null;
  }
  const liste = (Array.isArray(v) ? v : [v]).map((x) => String(x ?? "").trim()).filter(Boolean).slice(0, 8);
  if (q === "formation") return FORMATIONS.some((f) => f.id === liste[0]) ? liste[0] : null;
  if (q === "langues") return liste.filter((x) => LANGUES.some((l) => l.id === x)).length ? liste.filter((x) => LANGUES.some((l) => l.id === x)) : null;
  if (q === "mobilite") return liste.filter((x) => MOBILITE.some((l) => l.id === x)).length ? liste.filter((x) => MOBILITE.some((l) => l.id === x)) : null;
  if (q === "outils") {
    const permis = new Set(FAMILLES.flatMap((f) => [...f.outils, "aucun"]));
    const ok = liste.filter((x) => permis.has(x));
    return ok.length ? ok : null;
  }
  return null;
}

// Compétences qu'Ama propose, à partir du métier et des outils cochés.
export function proposer(p: Parcours, metier: string, dejaDansLeProfil: string[]): string[] {
  const fam = familleDe(metier);
  if (!fam) return [];
  const exclues = new Set([...(p.refusees ?? []), ...(p.confirmees ?? []), ...dejaDansLeProfil].map(sansAccents));
  const liste = [...fam.base, ...(p.outils ?? []).map((o) => fam.parOutil?.[o]).filter((x): x is string => Boolean(x))];
  return Array.from(new Set(liste)).filter((c) => !exclues.has(sansAccents(c))).slice(0, 5);
}

export function libelleFormation(id: string | undefined) {
  return FORMATIONS.find((f) => f.id === id)?.label ?? null;
}
