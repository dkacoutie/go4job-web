// Comprendre une filiere ecrite librement, par exemple
// « licence 2 de management de développement de projets durables ».
// Tout se fait sur l'appareil, sans IA : reponse immediate, meme hors ligne,
// et rien ne part. Le candidat garde ses mots exacts ; l'outil propose ce qu'il
// a compris et lui demande de confirmer.
import { DOMAINES } from "./domaines.ts";
import type { Etat, Niveau } from "./types.ts";

export type Comprehension = {
  /** Domaines compris, du plus probable au moins probable (3 au plus). */
  domaines: { id: string; score: number }[];
  /** Ceux a cocher d'avance : le premier, et le deuxieme s'il pese assez. */
  proposes: string[];
  niveau?: Niveau;
  etat?: Etat;
  /** Les mots du niveau, tels qu'ils sont ecrits : « Licence 2 ». */
  niveauTexte: string;
  /** Le texte sans accent et sans le niveau : sert aux suggestions. */
  sujet: string;
};

export function normaliser(s: string): string {
  return s
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9+]+/g, " ")
    // Fautes courantes sur le mot qui porte le niveau.
    .replace(/\bli[cs]+[ea]n[cs]+e?s?\b/g, "licence")
    .replace(/\bmast(?:ere?s?|aire|er)\b/g, "master")
    .trim();
}

const VIDES = new Set(
  "de du des d la le les l et en a au aux un une pour dans sur avec option specialite filiere parcours mention section domaine etudes etude etudiant etudiante je suis fais j ai fait actuellement mon ma mes cours formation diplome universite uni ecole faculte fac institut the of in and science sciences appliquee appliquees applique appliques general generale".split(" "),
);

/** Mots trop larges pour designer un domaine, mais utiles aux suggestions. */
const NEUTRES = new Set(["developpement", "sciences", "science", "technique", "techniques", "commun", "etat", "international", "internationale"]);

type Entree = { mots: string[]; prefixe: boolean; poids: number; domaine: string };

function lire(brut: string, domaine: string): Entree {
  const poids = /:(\d)$/.exec(brut);
  const net = brut.replace(/:\d$/, "");
  return { mots: net.replace(/\*$/, "").split(" "), prefixe: net.endsWith("*"), poids: poids ? Number(poids[1]) : 2, domaine };
}
const EXPRESSIONS: Entree[] = DOMAINES.flatMap((d) => (d.expressions ? d.expressions.split("|").map((e) => lire(e, d.id)) : [])).sort(
  (a, b) => b.mots.length - a.mots.length,
);
const MOTS: Entree[] = DOMAINES.flatMap((d) => d.mots.split(" ").map((e) => lire(e, d.id)));

/** Nombre de fautes entre deux mots, inversion de deux lettres comprise. Arret au-dela de max. */
export function fautes(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let avant2: number[] = [];
  let avant = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const ligne = [i];
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(avant[j] + 1, ligne[j - 1] + 1, avant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, avant2[j - 2] + 1);
      ligne.push(v);
    }
    avant2 = avant;
    avant = ligne;
  }
  return avant[b.length];
}

function memeMot(mot: string, e: string, prefixe: boolean): boolean {
  if (mot === e || (prefixe && mot.startsWith(e))) return true;
  // Pluriel simple.
  return !prefixe && e.length > 3 && mot === `${e}s`;
}

/** Mot proche malgre une faute de frappe. Seulement pour les mots assez longs. */
function presque(mot: string, e: string, prefixe: boolean): boolean {
  if (mot.length < 5 || e.length < 5 || mot[0] !== e[0]) return false;
  const max = Math.min(mot.length, e.length) >= 8 ? 2 : 1;
  if (!prefixe) return fautes(mot, e, max) <= max;
  for (let n = e.length - 1; n <= e.length + 1; n++) if (n <= mot.length && fautes(mot.slice(0, n), e, max) <= max) return true;
  return false;
}

/** Dans une expression, les autres mots confirment : on accepte une faute de frappe. */
function souple(mot: string, e: string, prefixe: boolean): boolean {
  return memeMot(mot, e, prefixe) || (e.length >= 7 && presque(mot, e, prefixe));
}

// ---------------------------------------------------------------- niveau

const RANG: Record<string, number> = {
  "1": 1, "1st": 1, "3rd": 3, "4th": 4, "5th": 5, "1er": 1, "1ere": 1, "1re": 1, premiere: 1, premier: 1, one: 1, two: 2, three: 3, un: 1, une: 1, i: 1,
  "2": 2, "2e": 2, "2eme": 2, "2nd": 2, "2nde": 2, "2ieme": 2, deuxieme: 2, second: 2, seconde: 2, deux: 2, ii: 2,
  "3": 3, "3e": 3, "3eme": 3, "3ieme": 3, troisieme: 3, trois: 3, iii: 3,
  "4": 4, "4e": 4, "4eme": 4, "4ieme": 4, quatrieme: 4, quatre: 4,
  "5": 5, "5e": 5, "5eme": 5, "5ieme": 5, cinquieme: 5, cinq: 5,
  "6e": 5, "6eme": 5, sixieme: 5, "7e": 5, "7eme": 5, septieme: 5,
};
const R = "(1st|2nd|3rd|4th|5th|1ere|1er|1re|1|2eme|2ieme|2nde|2nd|2e|2|3eme|3ieme|3e|3|4eme|4ieme|4e|4|5eme|5ieme|5e|5|6eme|6e|7eme|7e|premiere|premier|deuxieme|seconde|second|troisieme|quatrieme|cinquieme|sixieme|septieme|un|deux|trois|one|two|three|iii|ii|i)";

type Regle = { re: RegExp; annee: (n: number | undefined) => number | "lycee" | "bac"; etat?: Etat };
const borne = (n: number) => Math.max(1, Math.min(5, n));
const REGLES: Regle[] = [
  { re: /\b(?:classe de |en )?(?:terminale|tle|term)\b(?: [a-g]\d?\b)?/, annee: () => "lycee" },
  { re: /\bbac ?\+ ?(\d)\b/, annee: (n) => borne(n ?? 1), etat: "reussie" },
  { re: new RegExp(`\\b${R} (?:annee|year) (?:de |du |d |en )?(?:master|mastere|maitrise)\\b`), annee: (n) => borne(3 + (n ?? 1)) },
  { re: new RegExp(`\\b${R} (?:annee|year)\\b(?: (?:de |du |d |en )?(?:licence pro(?:fessionnelle)?|licence|bachelor|bachelier|bts|dut|but|deug|cycle ingenieur|ecole d ingenieurs?|ingenieurs?)\\b)?`), annee: (n) => borne(n ?? 1) },
  { re: new RegExp(`\\b(?:master|mastere|msc|ma) ?(?:pro|professionnel|recherche)? ?${R}\\b`), annee: (n) => borne(3 + (n ?? 2)) },
  { re: /\bm ?([12])\b/, annee: (n) => 3 + (n ?? 2) },
  { re: new RegExp(`\\b(?:licence|license|bachelor|bachelier|bsc|ba) ?(?:pro|professionnelle|academique)? ?${R}\\b`), annee: (n) => borne(n ?? 3) },
  { re: /\bl ?([123])\b/, annee: (n) => n ?? 3 },
  { re: new RegExp(`\\b(?:bts|dut|but|deug|dts|hnd|bt|prepa|mpi|mpsi|pcsi|ingenieur|ing|cycle ingenieur|medecine) ?${R}\\b`), annee: (n) => borne(n ?? 2) },
  { re: /\blicence (?:pro|professionnelle)\b/, annee: () => 3 },
  { re: /\b(?:licence|license|bachelor|bachelier|bsc|undergraduate)\b/, annee: () => 3 },
  { re: /\b(?:maitrise|master 1)\b/, annee: () => 4 },
  { re: /\b(?:master|mastere|msc|mba|dess|dea|diplome d ingenieur|ingenieur d etat|doctorat|phd|these|doctorant|doctorante)\b/, annee: () => 5 },
  { re: /\b(?:bts|dut|deug|dts|hnd|diplome universitaire de technologie|brevet de technicien superieur)\b/, annee: () => 2 },
  { re: /\bbut\b(?= (?:de|en|d|info|gea|tc)\b)/, annee: () => 3 },
  // « Baccalauréat en ... » designe au Canada un diplome d'universite : on ne devine pas.
  { re: /\bbac(?:calaureat)?\b(?! en )(?: (?:serie )?[a-g]\d?\b)?/, annee: () => "bac" },
  { re: /\b(?:lyceen|lyceenne|lycee|secondaire|high school)\b/, annee: () => "lycee" },
];

function lireNiveau(t: string): { niveau?: Niveau; etat?: Etat; reste: string; brut: string } {
  for (const r of REGLES) {
    const m = r.re.exec(t);
    if (!m) continue;
    const n = m[1] ? RANG[m[1]] : undefined;
    const a = r.annee(n);
    // Le mot « ingenieur » ou « medecine » dit aussi le domaine : on le garde.
    const garde = /ingenieur|medecine|mba|mpi|mpsi|pcsi/.exec(m[0]);
    return {
      niveau: (typeof a === "number" ? String(a) : a) as Niveau,
      etat: r.etat,
      reste: `${t.slice(0, m.index)} ${t.slice(m.index + m[0].length)} ${garde ? garde[0] : ""}`.replace(/ +/g, " ").trim(),
      brut: m[0],
    };
  }
  return { reste: t, brut: "" };
}

const REUSSIE = /\b(?:obtenue?|validee?|reussie?|terminee?|finie?|titulaire|diplomee|deja eu)\b/;
const ENCOURS = /\b(?:en cours|actuellement|cette annee|je fais|je prepare|en ce moment)\b/;
const ARRETEE = /\b(?:arretee?|abandonnee?|pas validee?|non validee?|echouee?|interrompue?)\b/;

// ---------------------------------------------------------------- domaines

/** Series du lycee : elles disent une direction, pas une filiere. */
const SERIES: [RegExp, [string, number][]][] = [
  [/\b(?:serie |bac |terminale |tle )(?:c|e|s|sm|ma?ths?)\b/, [["mathématiques", 3], ["ingénierie", 2]]],
  [/\b(?:serie |bac |terminale |tle )(?:d|svt)\b/, [["sciences de la vie", 3], ["santé", 2]]],
  [/\b(?:serie |bac |terminale |tle )(?:a|a1|a2|a4|l)\b/, [["langues", 3], ["sciences sociales", 2]]],
  [/\b(?:serie |bac |terminale |tle )(?:b|es|g|g1|g2|g3|stmg|stg)\b/, [["gestion", 3], ["économie", 2]]],
  [/\b(?:serie |bac |terminale |tle )(?:f|f1|f2|f3|f4|ti|sti|sti2d)\b/, [["ingénierie", 3]]],
];

export function comprendre(texte: string): Comprehension {
  const complet = normaliser(texte);
  const etatDit: Etat | undefined = ARRETEE.test(complet) ? "arretee" : REUSSIE.test(complet) ? "reussie" : ENCOURS.test(complet) ? "encours" : undefined;
  const sansEtat = complet.replace(ENCOURS, " ").replace(ARRETEE, " ").replace(REUSSIE, " ").replace(/ +/g, " ").trim();
  const { niveau, etat, reste, brut } = lireNiveau(sansEtat);

  const score = new Map<string, number>();
  const plus = (d: string, p: number) => score.set(d, (score.get(d) ?? 0) + p);
  const mots = reste.split(" ").filter(Boolean);
  const pris = mots.map(() => false);
  // Le premier mot reconnu compte un peu plus : « droit des affaires » est du droit.
  let premier = true;
  const compte = (trouves: Entree[], facteur = 1) => {
    for (const e of trouves) plus(e.domaine, e.poids * facteur + (premier ? 1.5 : 0));
    premier = false;
  };
  for (let i = 0; i < mots.length; i++) {
    if (pris[i]) continue;
    let suite = EXPRESSIONS.filter((e) => e.mots.every((x, k) => i + k < mots.length && !pris[i + k] && (k === e.mots.length - 1 ? souple(mots[i + k], x, e.prefixe) : souple(mots[i + k], x, false))));
    if (suite.length) {
      const n = suite[0].mots.length;
      suite = suite.filter((e) => e.mots.length === n);
      for (let k = 0; k < n; k++) pris[i + k] = true;
      compte(suite);
      continue;
    }
    if (VIDES.has(mots[i]) || NEUTRES.has(mots[i])) continue;
    let seuls = MOTS.filter((e) => memeMot(mots[i], e.mots[0], e.prefixe));
    let facteur = 1;
    if (!seuls.length) {
      seuls = MOTS.filter((e) => presque(mots[i], e.mots[0], e.prefixe));
      facteur = 0.7;
    }
    if (!seuls.length) continue;
    // Un mot compte une fois par domaine, avec son sens le plus precis.
    const parDomaine = new Map<string, Entree>();
    for (const e of seuls) {
      const v = parDomaine.get(e.domaine);
      if (!v || e.mots[0].length > v.mots[0].length) parDomaine.set(e.domaine, e);
    }
    pris[i] = true;
    compte([...parDomaine.values()], facteur);
  }
  if (!score.size) for (const [re, ds] of SERIES) if (re.test(complet)) ds.forEach(([d, p]) => plus(d, p));

  const domaines = [...score]
    .map(([id, s]) => ({ id, score: s }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  const haut = domaines[0]?.score ?? 0;
  return {
    domaines,
    proposes: domaines.filter((d, i) => i === 0 || (i === 1 && d.score >= 2 && d.score >= haut * 0.5)).map((d) => d.id),
    niveau,
    etat: etatDit ?? etat,
    niveauTexte: brut,
    sujet: reste.split(" ").filter((m) => !VIDES.has(m)).join(" "),
  };
}

// ---------------------------------------------------------------- suggestions

type Suggestion = { nom: string; domaine: string };
const FILIERES: (Suggestion & { n: string })[] = [];
{
  const vus = new Set<string>();
  for (const d of DOMAINES)
    for (const nom of d.filieres.split("|")) {
      const n = normaliser(nom);
      if (vus.has(n)) continue;
      vus.add(n);
      FILIERES.push({ nom, domaine: d.id, n });
    }
}

/**
 * Intitules proposes pendant la frappe. Ordre : intitule exact, debut de
 * l'intitule, tous les mots presents, puis fautes de frappe.
 */
export function suggerer(texte: string, max = 5): Suggestion[] {
  const { sujet } = comprendre(texte);
  if (sujet.length < 2) return [];
  const q = sujet.split(" ");
  const notes = FILIERES.map((f) => {
    const mots = f.n.split(" ");
    if (f.n === sujet || mots.filter((m) => !VIDES.has(m)).join(" ") === sujet) return { f, p: 100 };
    let p = 0;
    let trouves = 0;
    for (const m of q) {
      if (mots.includes(m)) { p += 10; trouves++; }
      else if (m.length > 1 && mots.some((x) => x.startsWith(m))) { p += 8; trouves++; }
      else if (m.length >= 5 && mots.some((x) => presque(m, x, x.length > m.length) || (x.length > m.length && fautes(m, x.slice(0, m.length), 1) <= 1))) { p += 4; trouves++; }
    }
    if (!trouves) return { f, p: 0 };
    if (trouves === q.length) p += 12;
    if (f.n.startsWith(q[0])) p += 5;
    return { f, p: p - Math.max(0, mots.length - q.length) * 0.8 };
  });
  return notes
    .filter((x) => x.p > 3)
    .sort((a, b) => b.p - a.p || a.f.n.length - b.f.n.length)
    .slice(0, max)
    .map(({ f }) => ({ nom: f.nom, domaine: f.domaine }));
}

/** Le texte complete par une suggestion, avec le niveau deja ecrit : « Licence 2, management de projet ». */
export function completer(texte: string, nom: string): string {
  const { niveauTexte } = comprendre(texte);
  if (!niveauTexte) return nom;
  const n = niveauTexte.trim();
  const joli = /^[lm] ?\d$/.test(n) ? n.replace(" ", "").toUpperCase() : /^(bts|dut|but|hnd|dts|deug)/.test(n) ? n.replace(/^[a-z]+/, (x) => x.toUpperCase()) : n.charAt(0).toUpperCase() + n.slice(1);
  const suite = /^[A-Z]{2}/.test(nom) ? nom : nom.charAt(0).toLowerCase() + nom.slice(1);
  return `${joli.replace("annee", "année").replace("eme", "ème").replace(/^1ere/, "1ère").replace("Premiere", "Première").replace("Deuxieme", "Deuxième").replace("Troisieme", "Troisième").replace("Maitrise", "Maîtrise").replace("Baccalaureat", "Baccalauréat")}, ${suite}`;
}

/** Encore en train d'ecrire : un mot incomplet, que les suggestions reconnaissent deja. */
export function enCoursDeFrappe(texte: string): boolean {
  return !comprendre(texte).domaines.length && suggerer(texte, 1).length > 0;
}
