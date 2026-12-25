// Titres et ordre des rubriques du CV, communs au PDF et au fichier Word.
export type CcLang = "fr" | "en";

export const LABELS = {
  fr: { profil: "Profil", exp: "Expérience professionnelle", formation: "Formation", competences: "Compétences", langues: "Langues", certifications: "Certifications", objet: "Objet", a: "à" },
  en: { profil: "Summary", exp: "Professional Experience", formation: "Education", competences: "Skills", langues: "Languages", certifications: "Certifications", objet: "Subject", a: "to" },
};

export type Rubrique = "profil" | "exp" | "formation" | "competences" | "langues";

function rubriqueDe(section: string): Rubrique | null {
  const s = section.toLowerCase();
  if (s.includes("profil") || s.includes("summary")) return "profil";
  if (s.includes("exp")) return "exp";
  if (s.includes("formation") || s.includes("education") || s.includes("éducation")) return "formation";
  if (s.includes("lingu") || s.includes("langue") || s.includes("language")) return "langues";
  if (s.includes("compét") || s.includes("skill")) return "competences";
  return null;
}

export function ordreRubriques(sections: string[]): Rubrique[] {
  const out: Rubrique[] = [];
  for (const k of [...sections.map(rubriqueDe), "profil", "exp", "formation", "competences", "langues"] as (Rubrique | null)[]) {
    if (k && !out.includes(k)) out.push(k);
  }
  return out;
}

/** Pour une formation, la cible annonce « Expérience et stages » : on garde ses mots. */
export function titreExperience(sections: string[], lang: CcLang): string {
  return lang === "fr" && sections.includes("Expérience et stages") ? "Expérience et stages" : LABELS[lang].exp;
}
