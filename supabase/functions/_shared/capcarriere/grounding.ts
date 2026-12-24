// Controle sans IA : tout chiffre et tout employeur du dossier doit venir du
// candidat. C'est le dernier filet apres la relecture faite par l'IA.
import type { CcCv, CcLettre } from "./cvModel.ts";
import { normalize, stem } from "./text.ts";

/** Nombres de l'ecrit : 2019, 35 %, 1 200, 3,5. */
function numbersIn(s: string): string[] {
  const out: string[] = [];
  // Milliers separes par une espace (1 200 000) ou nombre simple (2019, 35, 3,5).
  // Deux annees cote a cote (2019 2023) restent deux nombres.
  const re = /\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?!\d)|\d+(?:[.,]\d+)?/g;
  for (const m of s.matchAll(re)) {
    const n = m[0].replace(/[ \u00a0\u202f]/g, "").replace(",", ".");
    // Les petits nombres (1 a 12) servent souvent de mots (deux postes, 3 langues) :
    // on les laisse passer, ils ne font pas un resultat invente.
    if (/^\d+$/.test(n) && Number(n) <= 12) continue;
    out.push(n);
  }
  return out;
}

function sourceNumbers(source: string): Set<string> {
  return new Set(numbersIn(source));
}

export type GroundingIssue = { where: string; text: string; reason: string };

/** offre : ses chiffres (credits, duree) ont leur place dans la lettre, jamais dans le CV. */
export function checkGrounding(cv: CcCv, lettre: CcLettre, candidateSource: string, offre = ""): GroundingIssue[] {
  const nums = sourceNumbers(candidateSource);
  const numsLettre = new Set([...nums, ...sourceNumbers(offre)]);
  const src = normalize(candidateSource);
  const issues: GroundingIssue[] = [];

  const checkNumbers = (where: string, text: string, connus = nums) => {
    const bad = numbersIn(text).filter((n) => !connus.has(n));
    if (bad.length) issues.push({ where, text, reason: `chiffre absent des informations du candidat : ${bad.join(", ")}` });
  };

  cv.experiences.forEach((e, i) => {
    const employer = normalize(e.employeur);
    if (employer && !src.includes(employer)) {
      // Tolere une abreviation : le premier mot significatif doit etre present.
      const first = employer.split(" ").find((w) => w.length > 3);
      if (!first || !src.includes(first)) {
        issues.push({ where: `experience ${i + 1}`, text: e.employeur, reason: "employeur absent des informations du candidat" });
      }
    }
    checkNumbers(`experience ${i + 1} dates`, `${e.debut} ${e.fin}`);
    e.realisations.forEach((r) => checkNumbers(`experience ${i + 1}`, r));
  });
  cv.formation.forEach((f, i) => {
    checkNumbers(`formation ${i + 1}`, `${f.diplome} ${f.annee}`);
    (f.details ?? []).forEach((d) => checkNumbers(`formation ${i + 1} détail`, d));
  });
  checkNumbers("profil", cv.profil);
  lettre.paragraphes.forEach((p, i) => checkNumbers(`lettre paragraphe ${i + 1}`, p, numsLettre));
  return issues;
}

/**
 * Retire du CV les realisations qui portent un chiffre invente, et renvoie le
 * texte retire. Les autres alertes (lettre, dates, employeur) vont dans les
 * points a verifier du candidat.
 */
export function applyGrounding(cv: CcCv, lettre: CcLettre, candidateSource: string, offre = "", tu = false) {
  const issues = checkGrounding(cv, lettre, candidateSource, offre);
  const verif = tu ? "érifie" : "érifiez";
  const removed: string[] = [];
  const warnings: string[] = [];
  for (const issue of issues) {
    // Une moyenne ou un rang que le candidat n'a pas donne sort du CV.
    const det = /^formation (\d+) détail$/.exec(issue.where);
    if (det) {
      const f = cv.formation[Number(det[1]) - 1];
      const idx = f?.details?.indexOf(issue.text) ?? -1;
      if (f?.details && idx >= 0) {
        f.details.splice(idx, 1);
        removed.push(issue.text);
        continue;
      }
    }
    const exp = /^experience (\d+)$/.exec(issue.where);
    if (exp) {
      const e = cv.experiences[Number(exp[1]) - 1];
      const idx = e?.realisations.indexOf(issue.text) ?? -1;
      if (e && idx >= 0) {
        e.realisations.splice(idx, 1);
        removed.push(issue.text);
        continue;
      }
    }
    if (issue.where.startsWith("lettre")) {
      warnings.push(`Lettre : v${verif} ce chiffre, il ne figure pas dans ce que ${tu ? "tu as" : "vous avez"} donné (« ${issue.text.slice(0, 90)}… »).`);
    } else if (issue.reason.startsWith("employeur")) {
      warnings.push(`V${verif} le nom de l'employeur « ${issue.text} ».`);
    } else {
      warnings.push(`V${verif} ${issue.where} : ${issue.reason}.`);
    }
  }
  return { cv, lettre, removed, warnings };
}

// ---------------------------------------------------------------------------
// Entretien : la reponse retravaillee ne doit rien dire de plus que le candidat.

const INTENSIFIERS: { re: RegExp; key: string }[] = [
  { re: /\s+parfaitement\b/gi, key: "parfaitement" },
  { re: /\s+pleinement\b/gi, key: "pleinement" },
  { re: /\s+totalement\b/gi, key: "totalement" },
  { re: /\b(parfaite|excellente|solide)s?\s+(?=ma[iî]trise)/gi, key: "maitrise" },
];

// « je maîtrise » quand le candidat n'a jamais dit qu'il maîtrisait quelque chose.
const NIVEAU: { re: RegExp; to: string; key: string }[] = [
  { re: /\bje ma[iî]trise(?!\p{L})/giu, to: "je connais", key: "maitris" },
];

const ACCOMPLI: { re: RegExp; to: string; keys: string[] }[] = [
  // « j'ai (d'ailleurs) programmé une formation » quand le candidat dit « je compte ».
  { re: /\bj['\u2019]ai( d['\u2019]ailleurs)? (?:programm[ée]|planifi[ée]|r[ée]serv[ée]|pr[ée]vu)(?!\p{L})/giu, to: "je prévois$1", keys: ["programm", "planifi", "reserv", "prevu"] },
  { re: /\bje suis( d['\u2019]ailleurs)? (?:d[ée]j[aà] )?inscrite?(?!\p{L})/giu, to: "je compte$1 m'inscrire", keys: ["inscri"] },
];

function keepCase(original: string, replacement: string): string {
  return /^[A-ZÀ-Ý]/.test(original) ? replacement.charAt(0).toUpperCase() + replacement.slice(1) : replacement;
}

/**
 * Filet sans IA pour la reponse retravaillee : chiffres absents remplaces par
 * une place a remplir, superlatifs et faits accomplis ramenes a ce que le
 * candidat a dit. Renvoie le texte corrige et ce qui a ete change.
 */
export function groundOral(text: string, candidateSource: string): { text: string; changes: string[] } {
  const src = normalize(candidateSource);
  const nums = sourceNumbers(candidateSource);
  const changes: string[] = [];
  let out = text;

  const re = /\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?!\d)|\d+(?:[.,]\d+)?/g;
  out = out.replace(re, (m) => {
    const n = m.replace(/[ \u00a0\u202f]/g, "").replace(",", ".");
    if (/^\d+$/.test(n) && Number(n) <= 12) return m;
    if (nums.has(n)) return m;
    changes.push(`chiffre « ${m} » absent de votre réponse et de votre parcours`);
    return "[chiffre à préciser]";
  });

  for (const { re: r, key } of INTENSIFIERS) {
    if (src.includes(key)) continue;
    out = out.replace(r, (m) => {
      changes.push(`« ${m.trim()} » retiré, vous ne l'aviez pas dit`);
      return "";
    });
  }

  for (const { re: r, to, key } of NIVEAU) {
    if (src.includes(key)) continue;
    out = out.replace(r, (m) => {
      const rep = keepCase(m, to);
      changes.push(`« ${m} » remplacé par « ${rep} » : vous n'aviez pas parlé de maîtrise`);
      return rep;
    });
  }

  for (const { re: r, to, keys } of ACCOMPLI) {
    if (keys.some((k) => src.includes(k))) continue;
    out = out.replace(r, (m, ...groups) => {
      const g1 = typeof groups[0] === "string" ? groups[0] : "";
      const rep = keepCase(m, to.replace("$1", g1));
      changes.push(`« ${m} » remplacé par « ${rep} » : c'est un projet, pas un fait`);
      return rep;
    });
  }

  out = out.replace(/ {2,}/g, " ").replace(/ ([,.])/g, "$1");
  return { text: out, changes };
}

// ---------------------------------------------------------------------------
// Entretien : les pistes proposees doivent reprendre le parcours, pas l'enrichir.

const PISTE_STOP = new Set(
  ["dans", "avec", "pour", "entre", "chez", "lors", "comme", "depuis", "sous", "leur", "leurs", "cette", "votre", "vous", "notre", "aupres", "ainsi", "dont", "plus",
   // mots de liaison qui n'ajoutent aucun fait
   "experience", "acquise", "acquis", "redaction", "preparation", "transmis", "fonds", "stage", "regulier", "reguliere", "mise", "place"].map(stem),
);

function pisteWords(s: string): string[] {
  return normalize(s)
    .split(" ")
    .map((w) => stem(w.replace(/[^a-z0-9+#]/g, "")))
    .filter((w) => w.length >= 4 && !/^\d+$/.test(w) && !PISTE_STOP.has(w));
}

/**
 * Garde les pistes dont presque tous les mots viennent du parcours. Une piste
 * qui ajoute une methode, un outil ou un niveau que le candidat n'a pas donnes
 * est retiree.
 */
export function groundPistes(pistes: string[], candidateSource: string, minCoverage = 0.7): { kept: string[]; removed: string[] } {
  const src = new Set(pisteWords(candidateSource));
  const kept: string[] = [];
  const removed: string[] = [];
  for (const p of pistes) {
    const words = pisteWords(p);
    if (words.length === 0) continue;
    const found = words.filter((w) => src.has(w)).length;
    if (found / words.length >= minCoverage) kept.push(p);
    else removed.push(p);
  }
  return { kept, removed };
}
