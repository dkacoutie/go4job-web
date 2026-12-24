// Dossier de l'etudiant, garde sur son appareil. Rien ne part vers le serveur
// tant qu'il ne demande pas un texte, des questions ou un retour.
import type { CvDoc } from "../cvPdf.ts";
import type { CvAVerifier } from "../verifier.ts";
import type { CcCv } from "../../../supabase/functions/_shared/capcarriere/cvModel.ts";
import { FICHES } from "../parcours/donnees.ts";
import { PAYS_ETUDE, type Fiche, type PaysEtude, type Reponses } from "../parcours/types.ts";
import { ecoleSansIa } from "../../../supabase/functions/_shared/capcarriere/guidageSeul.ts";
import { IA_OUVERTE, PACK } from "./contenu.ts";

export type Etude = { dip: string; eta: string; an: string; res: string };
export type Experience = { poste: string; org: string; dat: string; fait: string };
export type Profil = {
  nom: string;
  ville: string;
  tel: string;
  mail: string;
  /** Deux phrases sur lui, en tete du CV. */
  profil: string;
  /** Ce qu'il veut faire apres. */
  apres: string;
  etu: Etude[];
  exp: Experience[];
  comp: string;
  lang: string;
  /** Texte de son ancien CV, lu sur l'appareil. */
  ancien: string;
};
export type Statut = "prepare" | "envoyee" | "admis" | "refus" | "silence";
export type Candidature = {
  id: string;
  type: "formation" | "bourse";
  pays: PaysEtude;
  nom: string;
  etablissement: string;
  ville: string;
  /** Ce que la page de la formation en dit, colle par l'etudiant. */
  presentation: string;
  /** Aucun texte ecrit par l'IA : l'ecole ou la bourse l'interdit. */
  guidage: boolean;
  texte: string;
  cv: { entete: string[]; cv: CcCv } | null;
  aRelire: string[];
  statut: Statut;
  /** Jour du depot, note par l'etudiant (AAAA-MM-JJ). */
  deposeLe: string;
};
export type Dossier = {
  v: 1;
  profil: Profil;
  candidatures: Candidature[];
  ouverte: string;
  /** Etat de chaque piece : a demander, demandee, prete. */
  pieces: Record<string, string>;
  /** Fin de validite d'un test ou du passeport (AAAA-MM-JJ). */
  expire: Record<string, string>;
  /** Coche par l'etudiant : il a 18 ans ou plus. */
  majeur: boolean;
  /** Dernier changement, pour garder la version la plus recente entre deux appareils. */
  maj: string;
  projet: { titre: string; texte: string; aRelire: string[] } | null;
};

export const ETUDE_VIDE: Etude = { dip: "", eta: "", an: "", res: "" };
export const EXP_VIDE: Experience = { poste: "", org: "", dat: "", fait: "" };
export const PROFIL_VIDE: Profil = { nom: "", ville: "", tel: "", mail: "", profil: "", apres: "", etu: [ETUDE_VIDE], exp: [EXP_VIDE], comp: "", lang: "", ancien: "" };
export const DOSSIER_VIDE: Dossier = { v: 1, profil: PROFIL_VIDE, candidatures: [], ouverte: "", pieces: {}, expire: {}, majeur: false, maj: "", projet: null };

const CLE = "capcarriere.dossier.v1";
const texte = (v: unknown) => (typeof v === "string" ? v : "");

const textes = (v: unknown): Record<string, string> => Object.fromEntries(Object.entries(v && typeof v === "object" ? v : {}).filter(([, x]) => typeof x === "string"));
/** Remet en forme un dossier lu sur l'appareil ou dans une sauvegarde. */
export function lireBrut(brut: unknown): Dossier | null {
  const d = brut as Partial<Dossier> | null;
  if (!d || typeof d !== "object" || d.v !== 1) return null;
  const p = (d.profil ?? {}) as Partial<Profil>;
  const profil = { ...PROFIL_VIDE };
  for (const k of ["nom", "ville", "tel", "mail", "profil", "apres", "comp", "lang", "ancien"] as const) profil[k] = texte(p[k]);
  if (Array.isArray(p.etu) && p.etu.length) profil.etu = p.etu.map((x) => ({ ...ETUDE_VIDE, ...textes(x) }));
  if (Array.isArray(p.exp) && p.exp.length) profil.exp = p.exp.map((x) => ({ ...EXP_VIDE, ...textes(x) }));
  const candidatures = (Array.isArray(d.candidatures) ? d.candidatures : [])
    .filter((c) => c && typeof c.id === "string" && typeof c.nom === "string" && PAYS_ETUDE.includes(c.pays))
    .map((c) => ({ ...neuve(c), presentation: texte(c.presentation), texte: texte(c.texte), cv: c.cv?.cv && Array.isArray(c.cv.entete) ? c.cv : null, aRelire: Array.isArray(c.aRelire) ? c.aRelire.map(String) : [], statut: STATUTS.includes(c.statut) ? c.statut : "prepare", deposeLe: texte(c.deposeLe), etablissement: texte(c.etablissement), ville: texte(c.ville) }) as Candidature)
    .map((c) => ({ ...c, guidage: interditIa(c) }));
  const projet = d.projet && typeof d.projet.texte === "string" ? { titre: texte(d.projet.titre), texte: d.projet.texte, aRelire: Array.isArray(d.projet.aRelire) ? d.projet.aRelire.map(String) : [] } : null;
  return { v: 1, profil, candidatures, ouverte: candidatures.some((c) => c.id === d.ouverte) ? texte(d.ouverte) : (candidatures[0]?.id ?? ""), pieces: textes(d.pieces), expire: textes(d.expire), majeur: d.majeur === true, maj: texte(d.maj), projet };
}
const STATUTS: Statut[] = ["prepare", "envoyee", "admis", "refus", "silence"];
export function lireDossier(): Dossier {
  try {
    return lireBrut(JSON.parse(window.localStorage.getItem(CLE) ?? "null")) ?? DOSSIER_VIDE;
  } catch {
    return DOSSIER_VIDE;
  }
}
/** Faux si l'appareil n'a pas pu garder le dossier (navigation privee, memoire pleine). */
export function garderDossier(d: Dossier): boolean {
  try {
    window.localStorage.setItem(CLE, JSON.stringify(d));
    return true;
  } catch {
    return false;
  }
}
export function effacerDossier() {
  try {
    window.localStorage.removeItem(CLE);
  } catch {
    // rien a faire
  }
}

function neuve(c: Pick<Candidature, "id" | "type" | "pays" | "nom" | "etablissement" | "ville">): Candidature {
  return { presentation: "", guidage: false, texte: "", cv: null, aRelire: [], statut: "prepare", deposeLe: "", ...c };
}
/** L'ecole ou la bourse veut un texte ecrit sans IA. */
export const interditIa = (c: Pick<Candidature, "id" | "etablissement">) => FICHES.find((f) => f.id === c.id)?.mode_du_pack === "guidage seul" || ecoleSansIa(c.etablissement);
const enPlace = (c: Candidature) => c.statut !== "refus" && c.statut !== "silence";
/** Places prises sur les 7 : un refus ou une absence de reponse en libere une. */
export const placesPrises = (d: Dossier) => d.candidatures.filter(enPlace).length;
export function depuisFiche(f: Fiche): Candidature {
  const c = neuve({ id: f.id, type: f.type, pays: f.pays, nom: f.nom, etablissement: f.etablissement, ville: f.ville });
  return { ...c, guidage: interditIa(c) };
}
export function depuisSaisie(pays: PaysEtude, nom: string, etablissement: string): Candidature {
  const c = neuve({ id: `perso-${Date.now().toString(36)}`, type: "formation", pays, nom, etablissement, ville: "" });
  return { ...c, guidage: interditIa(c) };
}
/** Ajoute des candidatures sans doublon, jusqu'a la limite du pack. Rend aussi celles laissees de cote. */
export function ajouter(d: Dossier, neuves: Candidature[]): { dossier: Dossier; refusees: Candidature[] } {
  const liste = [...d.candidatures];
  const refusees: Candidature[] = [];
  for (const c of neuves) {
    if (liste.some((x) => x.id === c.id)) continue;
    if (liste.filter(enPlace).length >= PACK.candidatures) refusees.push(c);
    else liste.push(c);
  }
  return { dossier: { ...d, candidatures: liste, ouverte: liste.some((c) => c.id === d.ouverte) ? d.ouverte : (liste[0]?.id ?? "") }, refusees };
}
export const ficheDe = (c: Candidature): Fiche | undefined => FICHES.find((f) => f.id === c.id);

/** Nom court de l'annee en cours, repris du parcours pour ne pas le redemander. */
export function profilDepuisReponses(p: Profil, r: Reponses): Profil {
  if (!r.etudes || p.etu.some((e) => e.dip.trim())) return p;
  const note = r.moyenne ? `Moyenne : ${String(r.moyenne.valeur).replace(".", ",")}/${r.moyenne.echelle}` : "";
  return { ...p, etu: [{ ...ETUDE_VIDE, dip: r.etudes, res: note }, ...p.etu.slice(1)] };
}

export const lignes = (t: string) => t.split("\n").map((x) => x.trim()).filter(Boolean);
export const duo = (t: string): [string, string] => {
  const i = t.indexOf(" : ");
  return i < 0 ? ["", t] : [t.slice(0, i), t.slice(i + 3)];
};

export function cvDoc(p: Profil, vise: string): CvDoc {
  return {
    nom: p.nom || "Ton nom",
    vise,
    contact: [p.ville, p.tel, p.mail].filter(Boolean),
    profil: p.profil,
    sections: [
      { titre: "Formation", type: "entrees" as const, entrees: p.etu.filter((x) => x.dip).map((x) => ({ titre: x.dip, lieu: x.eta, dates: x.an, details: lignes(x.res) })) },
      { titre: "Expérience et projets", type: "entrees" as const, entrees: p.exp.filter((x) => x.poste).map((x) => ({ titre: x.poste, lieu: x.org, dates: x.dat, details: lignes(x.fait) })) },
      { titre: "Compétences", type: "lignes" as const, lignes: lignes(p.comp).map(duo) },
      { titre: "Langues", type: "lignes" as const, lignes: lignes(p.lang).map(duo) },
    ].filter((s) => (s.type === "entrees" ? s.entrees.length : s.lignes.length)),
  };
}
export const cvAVerifier = (p: Profil): CvAVerifier => ({
  nom: p.nom,
  mail: p.mail,
  tel: p.tel,
  etudes: p.etu.map((x) => ({ titre: x.dip, dates: x.an })),
  experiences: p.exp.map((x) => ({ titre: x.poste, dates: x.dat, details: lignes(x.fait) })),
});

// ---------------------------------------------------------------- textes pour l'IA

const CIBLES: Record<PaysEtude, string> = { France: "etudes_france", Canada: "etudes_canada", Belgique: "etudes_belgique" };
export const cibleIa = (pays: PaysEtude) => CIBLES[pays];

export function parcoursTexte(p: Profil): string {
  const bloc = (t: string, l: string[]) => (l.length ? `${t}\n${l.join("\n")}` : "");
  return [
    p.profil,
    bloc("Études :", p.etu.filter((x) => x.dip).flatMap((x) => [`- ${[x.dip, x.eta, x.an].filter(Boolean).join(", ")}`, ...lignes(x.res).map((t) => `  ${t}`)])),
    bloc("Stages, emplois et projets :", p.exp.filter((x) => x.poste).flatMap((x) => [`- ${[x.poste, x.org, x.dat].filter(Boolean).join(", ")}`, ...lignes(x.fait).map((t) => `  ${t}`)])),
    bloc("Compétences :", lignes(p.comp)),
    bloc("Langues :", lignes(p.lang)),
    p.apres.trim() ? `Projet après la formation : ${p.apres.trim()}` : "",
    p.ancien.trim() ? `Ancien CV du candidat :\n${p.ancien.trim()}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}
export const identite = (p: Profil) => ({ nom: p.nom, ville: p.ville, telephone: p.tel, email: p.mail });
/** « Maîtrise en gestion de projet (code 3249) » : le code ne va pas dans un texte. */
const sansCode = (nom: string) => nom.replace(/\s*\((?:codes?\s[^)]*|[\d.,\sA-Z]*\d{3}[^)a-z]*)\)/g, "").trim();
export function offreTexte(c: Candidature): string {
  const f = ficheDe(c);
  return [
    `${c.type === "bourse" ? "Bourse" : "Formation"} : ${sansCode(c.nom)}`,
    `Établissement : ${c.etablissement}`,
    c.ville ? `Ville : ${c.ville}` : "",
    `Pays : ${c.pays}`,
    f ? `Durée : ${f.duree}. Langue : ${f.langue}.` : "",
    c.presentation.trim() ? `Présentation de la formation :\n${c.presentation.trim()}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
export const voeuxTexte = (l: Candidature[]) => l.map((c, i) => `${i + 1}. ${c.nom}, ${c.etablissement}${c.ville ? `, ${c.ville}` : ""}`).join("\n");

/** Ce qui manque avant de demander un texte a l'IA. */
export function manque(p: Profil): string | null {
  if (!p.nom.trim()) return IA_OUVERTE ? "Écris d'abord ton nom, dans la partie « Toi ». Il sert à le retirer de ton texte avant l'envoi à l'IA." : "Écris d'abord ton nom, dans la partie « Toi ». Il s'affiche en haut de ton CV.";
  if (parcoursTexte(p).length < 150) return "Ton profil est encore trop court. Ajoute tes études et au moins un stage, un projet ou une activité.";
  return null;
}
