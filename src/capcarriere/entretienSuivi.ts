// Suivi de l'entrainement a l'entretien d'une seance a l'autre.
//
// Pour chaque offre travaillee, on garde les questions posees et la note de
// chaque reponse. Rien d'autre : ni le texte des reponses, ni le parcours.
// Les questions mal notees reviennent en tete a la seance suivante, sans
// nouvel appel a l'IA.
//
// Sans import du navigateur : la lecture et l'ecriture du stockage se font
// dans la page (voir chargerSuivis / enregistrerSuivis).
import type { CcQuestion } from "../../supabase/functions/_shared/capcarriere/pipeline.ts";

/** Une note sous ce seuil : la question revient a la seance suivante. */
export const SEUIL_A_RETRAVAILLER = 7;
const MAX_QUESTIONS = 12;
const MAX_OFFRES = 10;
const MAX_NOTES_PAR_QUESTION = 10;

export type SuiviQuestion = {
  question: string;
  type: string;
  ceQueCherche: string;
  pistes: string[];
  notes: { date: string; note: number }[];
};

export type SuiviOffre = {
  cle: string;
  cible: string;
  /** Debut de l'offre, pour la reconnaitre dans la liste. */
  apercu: string;
  seances: string[];
  questions: Record<string, SuiviQuestion>;
  majLe: string;
};

export type Suivis = Record<string, SuiviOffre>;

function norm(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Empreinte courte d'un texte (djb2), stable d'une visite a l'autre. */
function empreinte(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** Meme offre et meme cible donnent la meme cle, aux espaces et accents pres. */
export function cleOffre(cible: string, offre: string): string {
  return `${cible}:${empreinte(norm(offre))}`;
}

export function cleQuestion(question: string): string {
  return empreinte(norm(question));
}

export function nouveauSuivi(cible: string, offre: string, now: string): SuiviOffre {
  return { cle: cleOffre(cible, offre), cible, apercu: offre.trim().slice(0, 80), seances: [], questions: {}, majLe: now };
}

export function debuterSeance(s: SuiviOffre, now: string): SuiviOffre {
  return { ...s, seances: [...s.seances, now].slice(-50), majLe: now };
}

export function noter(s: SuiviOffre, q: Pick<CcQuestion, "question" | "type" | "ceQueCherche" | "pistes">, note: number, now: string): SuiviOffre {
  const k = cleQuestion(q.question);
  const prev = s.questions[k];
  const notes = [...(prev?.notes ?? []), { date: now, note }].slice(-MAX_NOTES_PAR_QUESTION);
  return {
    ...s,
    majLe: now,
    questions: {
      ...s.questions,
      [k]: { question: q.question, type: q.type, ceQueCherche: q.ceQueCherche, pistes: q.pistes, notes },
    },
  };
}

function derniere(q: SuiviQuestion): number {
  return q.notes[q.notes.length - 1]?.note ?? 0;
}

/** Questions dont la derniere note est sous le seuil, la plus faible d'abord. */
export function aRetravailler(s: SuiviOffre | undefined): SuiviQuestion[] {
  if (!s) return [];
  return Object.values(s.questions)
    .filter((q) => q.notes.length > 0 && derniere(q) < SEUIL_A_RETRAVAILLER)
    .sort((a, b) => derniere(a) - derniere(b));
}

function enQuestion(q: SuiviQuestion, i: number): CcQuestion {
  return { id: `r${i + 1}`, question: q.question, type: q.type, ceQueCherche: q.ceQueCherche, pistes: q.pistes };
}

/** Seance sans appel a l'IA : seulement les questions a retravailler. */
export function seanceDeReprise(s: SuiviOffre | undefined): CcQuestion[] {
  return aRetravailler(s).slice(0, MAX_QUESTIONS).map(enQuestion);
}

/**
 * Nouvelle seance : d'abord les questions a retravailler, puis les nouvelles
 * questions de l'IA qui ne les repetent pas, dans la limite de douze.
 */
export function planSeance(s: SuiviOffre | undefined, nouvelles: CcQuestion[]): CcQuestion[] {
  const reprises = seanceDeReprise(s);
  const deja = new Set(reprises.map((q) => cleQuestion(q.question)));
  const suite = nouvelles.filter((q) => !deja.has(cleQuestion(q.question)));
  return [...reprises, ...suite].slice(0, Math.max(MAX_QUESTIONS, reprises.length));
}

export type Progression = {
  seances: number;
  questionsTravaillees: number;
  /** Moyenne des premieres notes de chaque question, sur 10. */
  moyenneDepart: number | null;
  /** Moyenne des dernieres notes de chaque question, sur 10. */
  moyenneActuelle: number | null;
  aRetravailler: number;
  reussies: number;
};

function moyenne(xs: number[]): number | null {
  return xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null;
}

export function progression(s: SuiviOffre | undefined): Progression {
  const qs = s ? Object.values(s.questions).filter((q) => q.notes.length > 0) : [];
  return {
    seances: s?.seances.length ?? 0,
    questionsTravaillees: qs.length,
    moyenneDepart: moyenne(qs.map((q) => q.notes[0].note)),
    moyenneActuelle: moyenne(qs.map(derniere)),
    aRetravailler: qs.filter((q) => derniere(q) < SEUIL_A_RETRAVAILLER).length,
    reussies: qs.filter((q) => derniere(q) >= SEUIL_A_RETRAVAILLER).length,
  };
}

/** Notes deja obtenues a une question, de la plus ancienne a la plus recente. */
export function historique(s: SuiviOffre | undefined, question: string): number[] {
  return s?.questions[cleQuestion(question)]?.notes.map((n) => n.note) ?? [];
}

/** Garde les offres travaillees le plus recemment. */
export function elaguer(all: Suivis): Suivis {
  const garde = Object.values(all)
    .sort((a, b) => b.majLe.localeCompare(a.majLe))
    .slice(0, MAX_OFFRES);
  return Object.fromEntries(garde.map((s) => [s.cle, s]));
}

/** Lecture tolerante : un stockage abime donne un suivi vide, jamais une erreur. */
export function lireSuivis(raw: string | null): Suivis {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw) as unknown;
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    const out: Suivis = {};
    for (const [k, s] of Object.entries(v as Record<string, SuiviOffre>)) {
      if (s && typeof s === "object" && s.questions && typeof s.questions === "object" && Array.isArray(s.seances)) out[k] = s;
    }
    return out;
  } catch {
    return {};
  }
}
