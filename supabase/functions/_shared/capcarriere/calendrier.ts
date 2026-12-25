// Collecte du calendrier des concours et des bourses, sans relecture humaine.
//
// Pour chaque source officielle : la page est lue, l'IA en tire les dates et
// les conditions, puis un controle sans IA verifie que chaque date et chaque
// condition sont bien ecrites sur la page. Ce qui ne s'y trouve pas est retire.
// Une date dont l'annee n'est pas ecrite est marquee « date habituelle ».
//
// Fichier sans import Deno : il sert aussi au site et aux tests sous Node.
import { S, type CcLlm } from "./gemini.ts";
import { CC_CAL_SOURCES, type CcCalSource, type CcCalType } from "./calendrierSources.ts";
import { couverture, normalize } from "./text.ts";

export type CcCalEntree = {
  id: string;
  sourceId: string;
  type: CcCalType;
  intitule: string;
  organisme: string;
  destination: string;
  /** Date limite AAAA-MM-JJ, vide si la page n'en donne pas. */
  dateLimite: string;
  /** Vrai quand l'annee n'est pas ecrite : date habituelle du programme. */
  dateHabituelle: boolean;
  /** Phrase de la page ou figure la date, recopiee. */
  dateTexte: string;
  ageMax: number;
  diplome: string;
  paysEligibles: string;
  financement: string;
  lien: string;
  /** Date de la collecte, AAAA-MM-JJ. */
  vuLe: string;
};

export type CcCalRapport = {
  sourceId: string;
  etat: "lu" | "illisible" | "erreur" | "a_verifier";
  entrees: number;
  retraits: string[];
  message?: string;
  /** Adresse officielle effectivement lue (la premiere, ou une adresse de secours). */
  urlLue?: string;
};

// ---------------------------------------------------------------------------
// Page HTML vers texte, avec ses liens.

const ENTITES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", eacute: "é", egrave: "è", agrave: "à", ccedil: "ç", ocirc: "ô", ecirc: "ê", rsquo: "’", laquo: "«", raquo: "»" };

function decode(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITES[n.toLowerCase()] ?? m);
}

export function pageEnTexte(html: string, base: string): { texte: string; liens: { texte: string; url: string }[] } {
  const propre = html
    .replace(/<(script|style|noscript|svg|head)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");
  const liens: { texte: string; url: string }[] = [];
  // Flux RSS : chaque article donne son titre et son lien.
  for (const m of propre.matchAll(/<item\b[\s\S]*?<title>([\s\S]*?)<\/title>[\s\S]*?<link>([\s\S]*?)<\/link>/gi)) {
    const texte = decode(m[1].replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    try {
      const url = new URL(decode(m[2].replace(/<!\[CDATA\[|\]\]>/g, "").trim()), base);
      if (texte.length >= 12 && (url.protocol === "https:" || url.protocol === "http:")) liens.push({ texte: texte.slice(0, 160), url: url.toString() });
    } catch {
      // adresse illisible
    }
  }
  for (const m of propre.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const texte = decode(m[2].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    if (texte.length < 12) continue;
    try {
      const url = new URL(decode(m[1]), base);
      if (url.protocol !== "https:" && url.protocol !== "http:") continue;
      liens.push({ texte: texte.slice(0, 160), url: url.toString() });
    } catch {
      // adresse illisible
    }
  }
  const texte = decode(propre.replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr|td)>/gi, "\n").replace(/<[^>]+>/g, " "))
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
  return { texte, liens: liens.slice(0, 80) };
}

// ---------------------------------------------------------------------------
// Ce que l'IA doit rendre.

export const CALENDRIER_SCHEMA = S.obj({
  entrees: S.arr(
    S.obj({
      intitule: S.str("Nom du concours, de la bourse ou du programme, tel qu'écrit sur la page"),
      organisme: S.str("Organisme qui l'organise, tel qu'écrit ; vide si absent"),
      dateTexte: S.str("La phrase ou le passage de la page qui donne la date limite de candidature ou d'inscription, recopié mot pour mot ; vide s'il n'y en a pas"),
      jour: S.int("Jour de la date limite, 0 si inconnu"),
      mois: S.int("Mois de la date limite, de 1 à 12, 0 si inconnu"),
      annee: S.int("Année de la date limite si elle est écrite, 0 sinon"),
      ageMax: S.int("Âge maximum écrit sur la page, 0 si aucun"),
      diplome: S.str("Diplôme ou niveau exigé, recopié de la page ; vide si absent"),
      paysEligibles: S.str("Pays ou nationalités admis, recopiés de la page ; vide si absent"),
      financement: S.str("Ce que la bourse ou le programme prend en charge, recopié de la page ; vide si absent"),
      lien: S.str("Adresse de la page de détail, choisie dans la liste des liens fournie ; vide sinon"),
    }),
    "Une entrée par concours, bourse ou programme dont la page annonce une candidature ou une inscription ; liste vide sinon",
  ),
});

function systemPrompt(src: CcCalSource): string {
  return `Tu lis la page officielle d'un organisme pour en tirer les dates limites de candidature.
Règle absolue : tu recopies seulement ce qui est écrit sur la page. Tu n'ajoutes aucune date, aucun âge, aucun diplôme ni aucun pays que tu crois connaître. Ce que la page ne dit pas reste vide ou à 0.
- La date limite est celle de la candidature ou de l'inscription, jamais celle des résultats, des épreuves ou de la rentrée.
- Si la page donne seulement un mois (« October 2026 »), mets le jour à 0.
${src.liste
    ? "- La page est une liste d'annonces : garde seulement les annonces d'ouverture d'un concours, d'une inscription ou d'un appel à candidatures, pas les résultats ni les listes d'admis. Pour chaque annonce, choisis son lien dans la liste fournie."
    : `- La page présente un seul programme (${src.nom}) : une seule entrée, ou aucune si la page ne parle pas de candidature.`}${src.consigne ? `\n- ${src.consigne}` : ""}`;
}

// ---------------------------------------------------------------------------
// Controle sans IA.

const MOIS: string[][] = [
  [],
  ["janvier", "janv", "january", "jan"],
  ["fevrier", "fevr", "fev", "february", "feb"],
  ["mars", "march", "mar"],
  ["avril", "avr", "april", "apr"],
  ["mai", "may"],
  ["juin", "june", "jun"],
  ["juillet", "juil", "july", "jul"],
  ["aout", "august", "aug"],
  ["septembre", "sept", "september", "sep"],
  ["octobre", "october", "oct"],
  ["novembre", "november", "nov"],
  ["decembre", "december", "dec"],
];

/** Le passage cite est-il sur la page (a la ponctuation et aux accents pres) ? */
export function surLaPage(citation: string, page: string): boolean {
  const c = normalize(citation);
  if (!c) return false;
  if (normalize(page).includes(c)) return true;
  return couverture(citation, page) >= 0.9;
}

/** Jour, mois et annee annonces par l'IA sont-ils ecrits dans le passage cite ? */
export function dateDansTexte(texte: string, jour: number, mois: number, annee: number): boolean {
  const t = ` ${normalize(texte)} `;
  if (mois < 1 || mois > 12) return false;
  const moisEcrit =
    MOIS[mois].some((m) => t.includes(` ${m} `) || t.includes(` ${m}. `)) ||
    // 30/04/2026 et 2026-04-30 deviennent « 30 04 2026 » et « 2026 04 30 » une fois normalises.
    (jour > 0 && new RegExp(` 0?${jour}[ .]0?${mois}[ .](\\d{2}|\\d{4}) `).test(t)) ||
    (jour > 0 && new RegExp(` \\d{4} 0?${mois} 0?${jour} `).test(t));
  if (!moisEcrit) return false;
  if (jour > 0 && !new RegExp(`(^|[^0-9])0?${jour}(st|nd|rd|th|er)?([^0-9]|$)`).test(t)) return false;
  if (annee > 0 && !t.includes(String(annee))) return false;
  return true;
}

function iso(a: number, m: number, j: number): string {
  return `${a}-${String(m).padStart(2, "0")}-${String(j).padStart(2, "0")}`;
}

function finDeMois(a: number, m: number): number {
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
}

/**
 * Date limite AAAA-MM-JJ. Sans jour, le dernier jour du mois. Sans annee, la
 * prochaine date a venir, marquee comme date habituelle.
 */
export function construireDate(jour: number, mois: number, annee: number, aujourdhui: string): { date: string; habituelle: boolean } {
  const [ay, am, ad] = aujourdhui.split("-").map(Number);
  if (annee > 0) return { date: iso(annee, mois, jour > 0 ? jour : finDeMois(annee, mois)), habituelle: false };
  let a = ay;
  const j = jour > 0 ? jour : finDeMois(a, mois);
  if (mois < am || (mois === am && j < ad)) a++;
  return { date: iso(a, mois, jour > 0 ? jour : finDeMois(a, mois)), habituelle: true };
}

function ageSurLaPage(age: number, page: string): boolean {
  if (age < 15 || age > 70) return false;
  const t = normalize(page);
  return new RegExp(`\\b${age} ?(ans|years|year|yrs)\\b`).test(t) || new RegExp(`\\b(age|ages|aged)[^.]{0,40}\\b${age}\\b`).test(t);
}

function str(v: unknown): string {
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "";
}

function num(v: unknown): number {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function cle(s: string): string {
  let h = 5381;
  for (const c of normalize(s)) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0;
  return h.toString(36);
}

/** Garde ce que la page dit vraiment, et retire le reste. */
export function controler(
  src: CcCalSource,
  brut: unknown,
  page: { texte: string; liens: { texte: string; url: string }[] },
  aujourdhui: string,
  urlLue: string = src.url,
): { entrees: CcCalEntree[]; retraits: string[] } {
  const entrees: CcCalEntree[] = [];
  const retraits: string[] = [];
  const items = Array.isArray((brut as { entrees?: unknown })?.entrees) ? ((brut as { entrees: unknown[] }).entrees as Record<string, unknown>[]) : [];
  const liens = new Set(page.liens.map((l) => l.url));
  for (const it of items.slice(0, src.liste ? 12 : 1)) {
    let intitule = str(it.intitule);
    if (!intitule || couverture(intitule, page.texte) < 0.6) intitule = src.nom;
    let dateLimite = "";
    let dateHabituelle = false;
    let dateTexte = str(it.dateTexte);
    const jour = num(it.jour);
    const mois = num(it.mois);
    const annee = num(it.annee);
    if (dateTexte && surLaPage(dateTexte, page.texte) && dateDansTexte(dateTexte, jour, mois, annee)) {
      const d = construireDate(jour, mois, annee, aujourdhui);
      dateLimite = d.date;
      dateHabituelle = d.habituelle;
    } else {
      if (dateTexte || mois) retraits.push(`${intitule} : date non retrouvée sur la page`);
      dateTexte = "";
    }
    const garde = (k: string) => {
      const v = str(it[k]);
      if (!v) return "";
      if (couverture(v, page.texte) >= 0.7) return v.slice(0, 220);
      retraits.push(`${intitule} : ${k} non retrouvé sur la page`);
      return "";
    };
    const age = num(it.ageMax);
    const ageMax = age && ageSurLaPage(age, page.texte) ? age : 0;
    if (age && !ageMax) retraits.push(`${intitule} : âge maximum non retrouvé sur la page`);
    const lienIa = str(it.lien);
    const lien = lienIa && liens.has(lienIa) ? lienIa : urlLue;
    // Une annonce de liste sans date ni lien propre n'apprend rien au candidat.
    if (src.liste && !dateLimite && lien === urlLue) {
      retraits.push(`${intitule} : annonce sans date ni lien`);
      continue;
    }
    const organisme = str(it.organisme);
    entrees.push({
      id: `${src.id}:${cle(intitule + (src.liste ? lien : ""))}`,
      sourceId: src.id,
      type: typeSelonIntitule(src, intitule),
      intitule: intitule.slice(0, 180),
      organisme: organisme && couverture(organisme, page.texte) >= 0.6 ? organisme.slice(0, 140) : src.organisme,
      destination: src.destination,
      dateLimite,
      dateHabituelle,
      dateTexte: dateTexte.slice(0, 240),
      ageMax,
      diplome: garde("diplome"),
      paysEligibles: garde("paysEligibles"),
      financement: garde("financement"),
      lien,
      vuLe: aujourdhui,
    });
  }
  // Page d'un seul programme, lue sans date annoncee : le programme reste au
  // calendrier, avec « date pas encore annoncée » et le lien de sa page officielle.
  if (!src.liste && !entrees.length) {
    entrees.push({
      id: `${src.id}:${cle(src.nom)}`,
      sourceId: src.id,
      type: src.type,
      intitule: src.nom,
      organisme: src.organisme,
      destination: src.destination,
      dateLimite: "",
      dateHabituelle: false,
      dateTexte: "",
      ageMax: 0,
      diplome: "",
      paysEligibles: "",
      financement: "",
      lien: urlLue,
      vuLe: aujourdhui,
    });
  }
  return { entrees, retraits };
}

// Une page de communiqués publics mélange concours et bourses : l'intitulé dit
// lequel des deux, sans IA.
export function typeSelonIntitule(src: CcCalSource, intitule: string): CcCalType {
  if (src.type === "concours_ci" && /\b(bourses?|scholarships?)\b/i.test(intitule)) return "bourse";
  return src.type;
}

// ---------------------------------------------------------------------------
// Collecte d'une source.

export type CcFetch = (url: string, delaiMs?: number) => Promise<{ ok: boolean; status: number; text: () => Promise<string> }>;

export async function collecterSource(
  llm: CcLlm,
  fetchPage: CcFetch,
  sourceId: string,
  aujourdhui: string,
): Promise<{ entrees: CcCalEntree[]; rapport: CcCalRapport }> {
  const src = CC_CAL_SOURCES.find((s) => s.id === sourceId);
  if (!src) return { entrees: [], rapport: { sourceId, etat: "erreur", entrees: 0, retraits: [], message: "source inconnue" } };
  if (src.aVerifier) return { entrees: [], rapport: { sourceId, etat: "a_verifier", entrees: 0, retraits: [], message: src.aVerifier } };
  const lu = await lireSource(fetchPage, src);
  if (!lu.ok) return { entrees: [], rapport: { sourceId, etat: lu.etat, entrees: 0, retraits: [], message: lu.message } };
  const { page, urlLue } = lu;
  const liensTexte = src.liste ? `\n\nLIENS DE LA PAGE :\n${page.liens.map((l) => `- ${l.texte} : ${l.url}`).join("\n")}` : "";
  const brut = await llm({
    step: "calendrier",
    system: systemPrompt(src),
    user: `ORGANISME : ${src.organisme}\nDATE DU JOUR : ${aujourdhui}\n\nTEXTE DE LA PAGE ${urlLue} :\n${page.texte.slice(0, 18000)}${liensTexte}`,
    schema: CALENDRIER_SCHEMA,
    temperature: 0,
  });
  const { entrees, retraits } = controler(src, brut, page, aujourdhui, urlLue);
  return { entrees, rapport: { sourceId, etat: "lu", entrees: entrees.length, retraits, urlLue } };
}

type Lecture =
  | { ok: true; page: { texte: string; liens: { texte: string; url: string }[] }; urlLue: string }
  | { ok: false; etat: "erreur" | "illisible"; message: string };

/**
 * Lit l'adresse officielle, puis ses adresses de secours si elle a disparu
 * (404, 410) ou ne repond pas. Un refus (401, 403, 429) arrete la lecture :
 * il n'est jamais contourne.
 */
export async function lireSource(fetchPage: CcFetch, src: CcCalSource): Promise<Lecture> {
  const adresses = [src.url, ...(src.secours ?? [])];
  const delaiMs = (src.delai ?? 20) * 1000;
  const echecs: string[] = [];
  for (const url of adresses) {
    let html = "";
    try {
      const res = await fetchPage(url, delaiMs);
      if (!res.ok) {
        echecs.push(`page refusée (${res.status})`);
        if ([401, 403, 429].includes(res.status)) break;
        continue;
      }
      html = await res.text();
    } catch (e) {
      echecs.push(`page injoignable (${String(e).slice(0, 60)})`);
      continue;
    }
    const page = pageEnTexte(html, url);
    if (page.texte.length < 300) {
      echecs.push("page vide sans navigateur (contenu chargé par script)");
      continue;
    }
    return { ok: true, page, urlLue: url };
  }
  const illisible = echecs.length > 0 && echecs.every((m) => m.startsWith("page vide"));
  return { ok: false, etat: illisible ? "illisible" : "erreur", message: echecs.join(" ; ").slice(0, 280) };
}

// ---------------------------------------------------------------------------
// Affichage : tri, filtres, retrait des dates passees.

export type CcCalFiltre = { type?: CcCalType | ""; destination?: string; age?: number; texte?: string };

export function aVenir(entrees: CcCalEntree[], aujourdhui: string, filtre: CcCalFiltre = {}): CcCalEntree[] {
  const q = normalize(filtre.texte ?? "");
  return entrees
    .filter((e) => !e.dateLimite || e.dateLimite >= aujourdhui)
    .filter((e) => !filtre.type || e.type === filtre.type)
    .filter((e) => !filtre.destination || e.destination === filtre.destination)
    .filter((e) => !filtre.age || !e.ageMax || filtre.age <= e.ageMax)
    .filter((e) => !q || normalize(`${e.intitule} ${e.organisme} ${e.destination} ${e.diplome} ${e.paysEligibles}`).includes(q))
    .sort((a, b) => {
      // Dates certaines d'abord, puis dates habituelles, puis sans date.
      const ka = a.dateLimite ? (a.dateHabituelle ? 1 : 0) : 2;
      const kb = b.dateLimite ? (b.dateHabituelle ? 1 : 0) : 2;
      if (ka !== kb && (ka === 2 || kb === 2)) return ka - kb;
      if (a.dateLimite !== b.dateLimite) return a.dateLimite < b.dateLimite ? -1 : 1;
      return ka - kb;
    });
}

export function joursRestants(dateLimite: string, aujourdhui: string): number {
  return Math.round((Date.parse(`${dateLimite}T00:00:00Z`) - Date.parse(`${aujourdhui}T00:00:00Z`)) / 86_400_000);
}

// ---------------------------------------------------------------------------
// Lecture de la table capcarriere_calendrier (mise a jour chaque nuit).

export type CcCalLigne = {
  id: string;
  source_id: string;
  type: CcCalType;
  intitule: string;
  organisme: string;
  destination: string;
  date_limite: string | null;
  date_habituelle: boolean;
  date_texte: string;
  age_max: number;
  diplome: string;
  pays_eligibles: string;
  financement: string;
  lien: string;
  vu_le: string;
};
export type CcCalLigneSource = { source_id: string; etat: CcCalRapport["etat"]; entrees: number; message: string; lu_le: string };

/**
 * Lignes de la base vers entrees affichables. Rien n'est efface en base :
 * une entree que sa page officielle ne montrait plus a la derniere lecture
 * reussie est masquee ici.
 */
export function depuisLaBase(lignes: CcCalLigne[], sources: CcCalLigneSource[]): { entrees: CcCalEntree[]; rapports: CcCalRapport[]; collecteLe: string } {
  const lu = new Map(sources.filter((s) => s.etat === "lu").map((s) => [s.source_id, s.lu_le.slice(0, 10)]));
  const entrees = lignes
    .filter((l) => !lu.has(l.source_id) || l.vu_le >= (lu.get(l.source_id) as string))
    .map((l) => ({
      id: l.id,
      sourceId: l.source_id,
      type: l.type,
      intitule: l.intitule,
      organisme: l.organisme,
      destination: l.destination,
      dateLimite: l.date_limite ?? "",
      dateHabituelle: l.date_habituelle,
      dateTexte: l.date_texte,
      ageMax: l.age_max,
      diplome: l.diplome,
      paysEligibles: l.pays_eligibles,
      financement: l.financement,
      lien: l.lien,
      vuLe: l.vu_le,
    }));
  const rapports = sources.map((s) => ({ sourceId: s.source_id, etat: s.etat, entrees: s.entrees, retraits: [], ...(s.message ? { message: s.message } : {}) }));
  const collecteLe = sources.map((s) => s.lu_le.slice(0, 10)).sort().at(-1) ?? "";
  return { entrees, rapports, collecteLe };
}
