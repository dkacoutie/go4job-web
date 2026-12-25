// Outils de texte communs : normalisation pour comparer sans accents ni casse.

export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\u2019']/g, " ")
    .replace(/[^a-z0-9+#.%]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Racine grossiere : retire les terminaisons courantes du pluriel et du feminin. */
export function stem(word: string): string {
  if (word.length <= 4) return word;
  return word.replace(/(ements|ement|ations|ation|euses|euse|eurs|eur|ives|ive|ies|es|s)$/, "");
}

export function stemmed(s: string): string {
  return normalize(s)
    .split(" ")
    .map(stem)
    .join(" ");
}

/** Le texte contient-il l'expression, a la racine pres ? */
export function containsTerm(haystackStemmed: string, term: string): boolean {
  const t = stemmed(term);
  if (!t) return false;
  return (" " + haystackStemmed + " ").includes(" " + t + " ");
}

function motsRacines(s: string): string[] {
  return normalize(s)
    .split(" ")
    .map((w) => stem(w.replace(/[^a-z0-9+#]/g, "")))
    .filter((w) => w.length >= 3);
}

/** Part des mots de la citation presents dans la source, de 0 a 1. */
export function couverture(citation: string, source: string): number {
  const w = motsRacines(citation);
  if (w.length === 0) return 0;
  const src = new Set(motsRacines(source));
  return w.filter((x) => src.has(x)).length / w.length;
}
