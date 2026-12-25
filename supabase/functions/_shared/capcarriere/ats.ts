// Note de lecture ATS (logiciels de tri des recruteurs), sur 100.
//
// Calcul sans IA, donc stable et explicable :
// - 50 points : part des mots-cles de l'offre presents dans le CV ;
// - 20 points : rubriques attendues par la fiche pays presentes ;
// - 10 points : longueur adaptee au nombre de pages vise ;
// - 10 points : un seul format de date ;
// - 10 points : pas de donnees personnelles quand le pays les deconseille.
import type { CcAtsResult, CcCv } from "./cvModel.ts";
import { cvToText } from "./cvModel.ts";
import type { CcTarget } from "./countries.ts";
import { containsTerm, normalize, stemmed } from "./text.ts";

const WORDS_PER_PAGE = 450;

// Teste sur le texte normalise (sans accents, minuscules, sans ponctuation).
const PERSONAL_DATA = /\b(nee? le|date de naissance|age \d{2}|\d{2} ans|mariee?|celibataire|divorcee?|nationalite|born|date of birth|marital status|married)\b/;

function dateFormats(cv: CcCv): Set<string> {
  const formats = new Set<string>();
  for (const e of cv.experiences) {
    for (const d of [e.debut, e.fin]) {
      const v = d.trim().toLowerCase();
      if (!v || /aujourd|present|en cours|actuel|current/.test(v)) continue;
      if (/^\d{4}$/.test(v)) formats.add("annee");
      else if (/^\d{1,2}[/.-]\d{4}$/.test(v)) formats.add("mm/aaaa");
      else if (/^[a-zéû.]+\s+\d{4}$/i.test(v)) formats.add("mois aaaa");
      else formats.add("autre");
    }
  }
  return formats;
}

function sectionPresent(cv: CcCv, section: string): boolean {
  const s = section.toLowerCase();
  if (/exp/.test(s)) return cv.experiences.length > 0;
  if (/format|educ|éduc/.test(s)) return cv.formation.length > 0;
  if (/lang/.test(s)) return cv.langues.length > 0;
  if (/comp|skill/.test(s)) return cv.competences.length > 0;
  if (/profil|summary/.test(s)) return cv.profil.trim().length > 0;
  if (/titre|header|coordonn|informations/.test(s)) return cv.titre.trim().length > 0;
  return true; // rubriques facultatives (references, autres) : pas de penalite
}

export function scoreAts(cv: CcCv, keywords: string[], target: CcTarget): CcAtsResult {
  const text = cvToText(cv);
  const hay = stemmed(text);
  const uniq = Array.from(new Set(keywords.map((k) => k.trim()).filter(Boolean)));
  const found = uniq.filter((k) => containsTerm(hay, k));
  const missing = uniq.filter((k) => !found.includes(k));
  const corrections: { gain: number; text: string }[] = [];

  const coverage = uniq.length ? found.length / uniq.length : 1;
  const kwPts = Math.round(coverage * 50);
  if (missing.length) {
    corrections.push({
      gain: 50 - kwPts,
      text: `Mots de l'offre absents du CV : ${missing.slice(0, 6).join(", ")}. Ajoutez-les seulement s'ils décrivent ce que vous avez vraiment fait.`,
    });
  }

  const wanted = target.sections.filter((s) => !/r[ée]f[ée]rences|autres/i.test(s));
  const present = wanted.filter((s) => sectionPresent(cv, s));
  const secPts = wanted.length ? Math.round((present.length / wanted.length) * 20) : 20;
  const absent = wanted.filter((s) => !present.includes(s));
  if (absent.length) corrections.push({ gain: 20 - secPts, text: `Rubriques attendues qui manquent : ${absent.join(", ")}.` });

  const words = text.split(/\s+/).filter(Boolean).length;
  const maxWords = target.maxPages * WORDS_PER_PAGE;
  let lenPts = 10;
  if (words > maxWords * 1.15) {
    lenPts = words > maxWords * 1.5 ? 0 : 5;
    corrections.push({ gain: 10 - lenPts, text: `Le CV est trop long pour ${target.maxPages} page${target.maxPages > 1 ? "s" : ""} : raccourcissez les réalisations les plus anciennes.` });
  } else if (words < 120) {
    lenPts = 5;
    corrections.push({ gain: 5, text: "Le CV est très court : ajoutez des réalisations concrètes à vos postes." });
  }

  const formats = dateFormats(cv);
  const datePts = formats.size <= 1 ? 10 : 0;
  if (datePts === 0) corrections.push({ gain: 10, text: "Les dates n'ont pas toutes le même format : gardez « mois année » partout." });

  let persoPts = 10;
  if (target.personalData === "retirer" && PERSONAL_DATA.test(normalize(text))) {
    persoPts = 0;
    corrections.push({ gain: 10, text: `Retirez l'âge, la date de naissance et l'état civil : les recruteurs de ${target.label} ne les attendent pas.` });
  }

  const score = Math.max(0, Math.min(100, kwPts + secPts + lenPts + datePts + persoPts));
  corrections.sort((a, b) => b.gain - a.gain);
  return {
    score,
    motsClesTrouves: found,
    motsClesManquants: missing,
    corrections: corrections.slice(0, 3).map((c) => c.text),
  };
}
