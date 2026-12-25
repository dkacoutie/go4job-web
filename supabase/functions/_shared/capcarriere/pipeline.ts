// Chaine de preparation d'un dossier CapCarriere et de l'entrainement a
// l'entretien. L'IA est injectee (CcLlm) : la fonction Supabase passe Gemini,
// les tests passent une fausse IA.
//
// Dossier, en deux appels du site :
//   1. analyser : lit l'offre et le parcours, rend les mots-cles et 0 a 5 questions.
//   2. preparer : redige, fait relire par une seconde passe de l'IA, retire ce
//      qui n'est pas prouve, calcule la note ATS et la liste a verifier.
import { ccTarget, type CcTarget } from "./countries.ts";
import type { CcCv, CcDossier, CcLettre } from "./cvModel.ts";
import { applyGrounding, groundOral, groundPistes } from "./grounding.ts";
import { scoreAts } from "./ats.ts";
import { anonymize, masquerContacts, headerLines, stripLeaks, type CcIdentite } from "./privacy.ts";
import type { CcLlm } from "./gemini.ts";
import {
  ANALYSE_SCHEMA,
  PREPARE_SCHEMA,
  PROJET_SCHEMA,
  QUESTIONS_SCHEMA,
  RETOUR_SCHEMA,
  VERIFY_SCHEMA,
  analyseSystem,
  prepareSystem,
  projetSystem,
  questionsSystem,
  retourSystem,
  verifySystem,
} from "./prompts.ts";

export const CC_LIMITS_INPUT = {
  offre: 12000,
  parcours: 15000,
  reponse: 1500,
  reponses: 5,
  oral: 4000,
};

export class CcInputError extends Error {}

export type CcAnalyse = {
  intitulePoste: string;
  organisation: string;
  langue: "fr" | "en";
  typeCandidature: string;
  motsCles: string[];
  exigences: { exigence: string; obligatoire: boolean; couverte: "oui" | "partiel" | "non"; preuve: string }[];
  questions: { id: string; question: string; pourquoi: string }[];
  piecesDemandees: string[];
};

export type CcDossierInput = {
  cible: string;
  offre: string;
  parcours: string;
  identite?: CcIdentite;
};

export type CcReponse = { question: string; reponse: string };

function clip(s: unknown, max: number): string {
  return typeof s === "string" ? s.trim().slice(0, max) : "";
}

function needTarget(code: string): CcTarget {
  const t = ccTarget(code);
  if (!t) throw new CcInputError("cible inconnue");
  return t;
}

function checkInput(input: CcDossierInput) {
  const target = needTarget(input.cible);
  const offre = clip(input.offre, CC_LIMITS_INPUT.offre);
  const parcours = clip(input.parcours, CC_LIMITS_INPUT.parcours);
  // Pour une formation, l'intitule, l'etablissement et la ville suffisent ;
  // la presentation de la formation est conseillee mais pas obligatoire.
  if (target.etudes) {
    if (offre.length < 30) throw new CcInputError("formation trop peu décrite : donnez au moins son intitulé, l'établissement et la ville");
  } else if (offre.length < 150) throw new CcInputError("offre trop courte : collez le texte complet de l'offre");
  if (parcours.length < 150) throw new CcInputError("parcours trop court : collez votre CV ou décrivez vos postes");
  return { target, offre, parcours, identite: input.identite ?? {} };
}

/** Nettoie toutes les chaines d'un objet : tirets cadratins, coordonnees, espaces. */
export function cleanDeep<T>(value: T): T {
  if (typeof value === "string") {
    return stripLeaks(value.replace(/\s*\u2014\s*/g, ", ")) as unknown as T;
  }
  if (Array.isArray(value)) return value.map(cleanDeep).filter((v) => v !== "") as unknown as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = cleanDeep(v);
    return out as T;
  }
  return value;
}

/** Ponctuation française : espace insécable avant : ; ? ! quand l'IA l'oublie. */
export function typoFr(t: string): string {
  return t.replace(/([\p{L}\p{N})»])\s?([:;?!])(?=\s|$)/gu, "$1\u00a0$2");
}

/**
 * Retire d'un texte a envoyer les phrases ou l'IA fait avouer un manque au
 * candidat (« je souhaite préciser… ») : ce manque est deja dans la liste a completer.
 */
export function sansAveu(t: string): string {
  const phrases = t.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) ?? [t];
  return phrases
    .filter((p) => !/\b(?:je (?:souhaite|voudrais|dois|compte|veux|pourrai|vais)|il me reste(?: encore)? à|reste à)\s+(?:toutefois |encore |aussi |maintenant |également )*(?:préciser|clarifier|définir)\b/iu.test(p))
    .join("")
    .trim();
}

function asArray<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function normalizeCv(raw: unknown): CcCv {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    titre: str(r.titre),
    profil: str(r.profil),
    experiences: asArray<Record<string, unknown>>(r.experiences).map((e) => ({
      poste: str(e.poste),
      employeur: str(e.employeur),
      lieu: str(e.lieu),
      debut: str(e.debut),
      fin: str(e.fin),
      realisations: asArray<unknown>(e.realisations).map(str).filter(Boolean),
    })),
    formation: asArray<Record<string, unknown>>(r.formation).map((f) => ({
      diplome: str(f.diplome),
      etablissement: str(f.etablissement),
      lieu: str(f.lieu),
      annee: str(f.annee),
      details: asArray<unknown>(f.details).map(str).filter(Boolean).slice(0, 3),
    })),
    competences: asArray<unknown>(r.competences).map(str).filter(Boolean),
    langues: asArray<Record<string, unknown>>(r.langues).map((l) => ({ langue: str(l.langue), niveau: str(l.niveau) })),
    certifications: asArray<unknown>(r.certifications).map(str).filter(Boolean),
    autres: asArray<Record<string, unknown>>(r.autres).map((a) => ({ titre: str(a.titre), contenu: str(a.contenu) })),
  };
}

function normalizeLettre(raw: unknown): CcLettre {
  const r = (raw ?? {}) as Record<string, unknown>;
  return { objet: str(r.objet), paragraphes: asArray<unknown>(r.paragraphes).map(str).filter(Boolean), formule: str(r.formule) };
}

// ---------------------------------------------------------------------------

export async function analyser(llm: CcLlm, input: CcDossierInput): Promise<CcAnalyse> {
  const { target, offre, parcours, identite } = checkInput(input);
  const raw = (await llm({
    step: "analyse",
    system: analyseSystem(target),
    user: `OFFRE :\n${masquerContacts(offre)}\n\nPARCOURS DU CANDIDAT :\n${anonymize(parcours, identite)}`,
    schema: ANALYSE_SCHEMA,
    temperature: 0.2,
  })) as Partial<CcAnalyse>;
  const a = cleanDeep(raw ?? {}) as Partial<CcAnalyse>;
  return {
    intitulePoste: str(a.intitulePoste),
    organisation: str(a.organisation),
    langue: a.langue === "en" ? "en" : "fr",
    typeCandidature: str(a.typeCandidature) || "emploi",
    motsCles: asArray<string>(a.motsCles).map(str).filter(Boolean).slice(0, 20),
    exigences: asArray<CcAnalyse["exigences"][number]>(a.exigences).slice(0, 20),
    questions: asArray<CcAnalyse["questions"][number]>(a.questions).slice(0, 5),
    piecesDemandees: asArray<string>(a.piecesDemandees).map(str).filter(Boolean),
  };
}

type Probleme = { passage: string; type: string; explication: string; remplacement: string };

/** Applique les corrections de la relecture : remplace ou retire les passages signales. */
export function applyReview(cv: CcCv, lettre: CcLettre, problemes: Probleme[], tu = false) {
  const retraits: string[] = [];
  const nonAppliques: string[] = [];
  for (const p of problemes) {
    const passage = str(p.passage).trim();
    if (passage.length < 4) continue;
    const repl = str(p.remplacement).trim();
    let done = false;

    for (const e of cv.experiences) {
      const i = e.realisations.findIndex((r) => r.includes(passage));
      if (i >= 0) {
        if (repl) e.realisations[i] = e.realisations[i].replace(passage, repl);
        else e.realisations.splice(i, 1);
        done = true;
        break;
      }
    }
    if (!done && cv.profil.includes(passage)) {
      cv.profil = cv.profil.replace(passage, repl).replace(/\s{2,}/g, " ").trim();
      done = true;
    }
    if (!done) {
      for (const list of [cv.competences, cv.certifications]) {
        const i = list.findIndex((c) => c.includes(passage));
        if (i >= 0) {
          if (repl) list[i] = list[i].replace(passage, repl);
          else list.splice(i, 1);
          done = true;
          break;
        }
      }
    }
    if (!done) {
      const i = lettre.paragraphes.findIndex((para) => para.includes(passage));
      if (i >= 0) {
        lettre.paragraphes[i] = lettre.paragraphes[i].replace(passage, repl).replace(/\s{2,}/g, " ").replace(/\s+([.,;:])/g, "$1").trim();
        done = true;
      }
    }
    if (done && (p.type === "invente" || p.type === "exagere")) retraits.push(repl ? `« ${passage} » remplacé par « ${repl} »` : passage);
    if (!done && (p.type === "invente" || p.type === "exagere")) nonAppliques.push(`${tu ? "Vérifie" : "Vérifiez"} ce passage : « ${passage.slice(0, 120)} » (${str(p.explication)})`);
  }
  lettre.paragraphes = lettre.paragraphes.filter((p) => p.length > 0);
  return { retraits, nonAppliques };
}

export type CcDossierResult = CcDossier & { entete: string[]; analyse: CcAnalyse };

export async function preparer(
  llm: CcLlm,
  input: CcDossierInput & { analyse: CcAnalyse; reponses?: CcReponse[] },
): Promise<CcDossierResult> {
  const { target, offre, parcours, identite } = checkInput(input);
  const reponses = (input.reponses ?? [])
    .slice(0, CC_LIMITS_INPUT.reponses)
    .map((r) => ({ question: clip(r.question, 300), reponse: clip(r.reponse, CC_LIMITS_INPUT.reponse) }))
    .filter((r) => r.reponse);

  const parcoursAnon = anonymize(parcours, identite);
  const reponsesAnon = reponses.map((r) => `- ${r.question}\n  ${anonymize(r.reponse, identite)}`).join("\n");
  // Tout ce que le candidat a donne : c'est la seule source des faits.
  const source = `${parcoursAnon}\n${reponsesAnon}`;

  const analyse = input.analyse;
  const briefing = [
    `Poste : ${analyse.intitulePoste}${analyse.organisation ? ` chez ${analyse.organisation}` : ""} (${analyse.typeCandidature}).`,
    `Mots-clés de l'offre : ${analyse.motsCles.join(", ")}.`,
    analyse.piecesDemandees.length ? `Pièces demandées : ${analyse.piecesDemandees.join(", ")}.` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const draftRaw = (await llm({
    step: "preparer",
    system: prepareSystem(target),
    user: `${briefing}\n\nOFFRE :\n${masquerContacts(offre)}\n\nPARCOURS DU CANDIDAT :\n${parcoursAnon}${reponsesAnon ? `\n\nRÉPONSES DU CANDIDAT AUX QUESTIONS :\n${reponsesAnon}` : ""}`,
    schema: PREPARE_SCHEMA,
    temperature: 0.4,
  })) as Record<string, unknown>;
  const draft = cleanDeep(draftRaw ?? {});
  const cv = normalizeCv(draft.cv);
  const lettre = normalizeLettre(draft.lettre);
  if (cv.experiences.length === 0 && cv.formation.length === 0) throw new CcInputError("le parcours ne permet pas de construire un CV");

  const reviewRaw = (await llm({
    step: "relire",
    system: verifySystem(target),
    user: `DESCRIPTION DE L'OFFRE OU DE LA FORMATION VISÉE :\n${masquerContacts(offre)}\n\nINFORMATIONS DU CANDIDAT (seule source de vérité sur lui) :\n${source}\n\nDOSSIER À RELIRE :\n${JSON.stringify({ cv, lettre })}`,
    schema: VERIFY_SCHEMA,
    temperature: 0,
  })) as Record<string, unknown>;
  const review = cleanDeep(reviewRaw ?? {});
  const { retraits, nonAppliques } = applyReview(cv, lettre, asArray<Probleme>(review.problemes), !!target.etudes);

  // Dernier filet, sans IA : chiffres et employeurs qui ne viennent pas du candidat.
  const grounded = applyGrounding(cv, lettre, source, offre, !!target.etudes);

  const ats = scoreAts(grounded.cv, analyse.motsCles, target);
  const pointsAVerifier = Array.from(
    new Set([
      ...nonAppliques,
      ...grounded.warnings,
      ...asArray<unknown>(draft.pointsAVerifier).map(str),
      ...asArray<unknown>(review.pointsAVerifier).map(str),
      target.etudes ? "Relis chaque date, chaque intitulé et chaque nom d'établissement." : "Relisez chaque date, chaque intitulé de poste et chaque nom d'employeur.",
    ].filter(Boolean)),
  ).slice(0, 12);

  return {
    entete: headerLines(identite),
    analyse,
    cv: grounded.cv,
    lettre: analyse.langue === "en" ? grounded.lettre : { ...grounded.lettre, paragraphes: (target.etudes ? grounded.lettre.paragraphes.map(sansAveu).filter(Boolean) : grounded.lettre.paragraphes).map(typoFr) },
    ats,
    pointsAVerifier,
    informationsManquantes: asArray<unknown>(draft.informationsManquantes).map(str).filter(Boolean).slice(0, 8),
    retraits: [...retraits, ...grounded.removed],
    piecesAJoindre: Array.from(new Set([...analyse.piecesDemandees, ...target.attachments])),
  };
}

// ---------------------------------------------------------------------------
// Entretien

export type CcQuestion = {
  id: string;
  question: string;
  type: string;
  ceQueCherche: string;
  pistes: string[];
};

export async function questionsEntretien(llm: CcLlm, input: CcDossierInput) {
  const { target, offre, parcours, identite } = checkInput(input);
  const raw = (await llm({
    step: "questions",
    system: questionsSystem(target),
    user: `OFFRE :\n${masquerContacts(offre)}\n\nPARCOURS DU CANDIDAT :\n${anonymize(parcours, identite)}`,
    schema: QUESTIONS_SCHEMA,
    temperature: 0.5,
  })) as Record<string, unknown>;
  const r = cleanDeep(raw ?? {});
  // Dernier filet, sans IA : une piste doit reprendre le parcours, sans rien y ajouter.
  const questions = asArray<CcQuestion>(r.questions)
    .slice(0, 12)
    .map((q) => ({ ...q, pistes: groundPistes(asArray<unknown>(q.pistes).map(str).filter(Boolean), parcours).kept }));
  return {
    deroulement: str(r.deroulement),
    questions,
  };
}

export async function retourEntretien(
  llm: CcLlm,
  input: { cible: string; offre: string; parcours: string; question: string; reponse: string; identite?: CcIdentite },
) {
  const target = needTarget(input.cible);
  const question = clip(input.question, 500);
  const reponse = clip(input.reponse, CC_LIMITS_INPUT.oral);
  if (reponse.split(/\s+/).length < 15) throw new CcInputError("réponse trop courte : répondez comme vous le feriez à l'oral");
  const raw = (await llm({
    step: "retour",
    system: retourSystem(target),
    user: `OFFRE (extrait) :\n${masquerContacts(clip(input.offre, 4000))}\n\nPARCOURS DU CANDIDAT :\n${anonymize(clip(input.parcours, 8000), input.identite)}\n\nQUESTION POSÉE :\n${question}\n\nRÉPONSE DU CANDIDAT :\n${anonymize(reponse, input.identite)}`,
    schema: RETOUR_SCHEMA,
    temperature: 0.2,
  })) as Record<string, unknown>;
  const r = cleanDeep(raw ?? {}) as Record<string, unknown>;
  const star = (r.star ?? {}) as Record<string, unknown>;
  // Dernier filet, sans IA : rien de plus que ce que le candidat a dit.
  const oral = groundOral(str(r.reponseRetravaillee), `${reponse}\n${input.parcours}`);
  return {
    note: Math.max(0, Math.min(10, Math.round(Number(r.note) || 0))),
    pointsForts: asArray<unknown>(r.pointsForts).map(str).filter(Boolean),
    aAmeliorer: asArray<unknown>(r.aAmeliorer).map(str).filter(Boolean),
    star: { situation: !!star.situation, tache: !!star.tache, action: !!star.action, resultat: !!star.resultat },
    reponseRetravaillee: oral.text,
    corrections: oral.changes,
    dureeConseillee: str(r.dureeConseillee),
  };
}

// ---------------------------------------------------------------------------
// Projet d'etudes (Etudes en France) : un texte pour tous les voeux.

export type CcProjet = {
  titre: string;
  paragraphes: string[];
  pointsAVerifier: string[];
  informationsManquantes: string[];
  corrections: string[];
};

export async function projetEtudes(
  llm: CcLlm,
  input: { cible: string; voeux: string; parcours: string; projet?: string; identite?: CcIdentite },
): Promise<CcProjet> {
  const target = needTarget(input.cible);
  if (target.code !== "etudes_france") throw new CcInputError("le projet d'études ne concerne que la procédure Études en France");
  const voeux = clip(input.voeux, 6000);
  const parcours = clip(input.parcours, CC_LIMITS_INPUT.parcours);
  const projet = clip(input.projet, 2000);
  if (voeux.length < 20) throw new CcInputError("indiquez au moins une formation visée");
  if (parcours.length < 150) throw new CcInputError("parcours trop court : décrivez vos diplômes, vos stages et vos expériences");
  const identite = input.identite ?? {};
  const source = `${parcours}\n${voeux}\n${projet}`;
  const raw = (await llm({
    step: "projet",
    system: projetSystem(target),
    user: `FORMATIONS VISÉES (VŒUX) :\n${masquerContacts(voeux)}\n\nPARCOURS DU CANDIDAT :\n${anonymize(parcours, identite)}${projet ? `\n\nCE QUE LE CANDIDAT DIT DE SON PROJET :\n${anonymize(projet, identite)}` : ""}`,
    schema: PROJET_SCHEMA,
    temperature: 0.4,
  })) as Record<string, unknown>;
  const r = cleanDeep(raw ?? {});
  const corrections: string[] = [];
  // Dernier filet, sans IA : rien de plus que ce que le candidat a donne.
  const paragraphes = asArray<unknown>(r.paragraphes)
    .map(str)
    .filter(Boolean)
    .slice(0, 6)
    .map((p) => {
      const g = groundOral(p, source);
      corrections.push(...g.changes);
      return typoFr(sansAveu(g.text));
    })
    .filter(Boolean);
  if (paragraphes.length === 0) throw new CcInputError("le parcours ne permet pas encore d'écrire un projet d'études");
  return {
    titre: str(r.titre),
    paragraphes,
    pointsAVerifier: Array.from(
      new Set([
        ...asArray<unknown>(r.pointsAVerifier).map(str).filter(Boolean),
        "Relis chaque intitulé de formation, chaque établissement et chaque date.",
      ]),
    ).slice(0, 8),
    informationsManquantes: asArray<unknown>(r.informationsManquantes).map(str).filter(Boolean).slice(0, 6),
    corrections,
  };
}
