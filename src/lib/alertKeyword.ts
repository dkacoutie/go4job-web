import { isKnownCity } from "./publicCountries";
import { keywordFromJobTitle } from "./quickAlert";

// Métier proposé dans l'alerte à partir d'une recherche libre (26/12/2026).
// Une personne arrivée par « auchan », « eticwood » ou « chauffeur agboville »
// ne cherche pas un métier qui s'appelle ainsi : l'alerte serait vide. On retire
// l'entreprise et la ville, reconnues dans les offres trouvées, quel que soit le
// pays. S'il ne reste rien, le champ reste vide et montre un exemple.

export type AlertSourceJob = {
  title: string | null;
  company_name?: string | null;
  location?: string | null;
};

const words = (value: string | null | undefined): string[] =>
  (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9+#]+/)
    .filter(Boolean);

/** Même règle que la recherche : le mot tapé peut être le début ou un morceau du mot de l'offre. */
const has = (list: string[], word: string) => list.some((w) => w.includes(word));

/** « STAGIAIRE AIDE-SOIGNANTE(CSU KOKO-TON) » devient « Aide-soignante ». */
function roleOf(job: AlertSourceJob, places: Set<string>): string {
  const role = keywordFromJobTitle((job.title ?? "").replace(/\(/g, " (")).replace(/^stagiaires?\s+/i, "");
  const kept = role.split(" ").filter((w) => !words(w).some((x) => places.has(x))).join(" ").replace(/\s+\d+$/, "").trim();
  return kept ? kept.charAt(0).toLocaleUpperCase("fr-FR") + kept.slice(1) : "";
}

export function alertKeywordFromSearch(query: string, jobs: AlertSourceJob[]): string {
  const q = query.replace(/\s+/g, " ").trim();
  if (!q || isKnownCity(q)) return "";

  const places = new Set(jobs.flatMap((j) => words(j.location)));
  const parsed = jobs.map((job) => {
    // « Métier (H/F) — Entreprise — Ville » : tout ce qui suit le métier nomme l'employeur ou le lieu.
    const [, ...rest] = (job.title ?? "").split(/\s[—–]\s/);
    return { role: roleOf(job, places), entity: [...words(job.company_name), ...words(job.location), ...words(rest.join(" "))] };
  });
  const inRole = (word: string) => parsed.some((p) => has(words(p.role), word));
  const inEntity = (word: string) => parsed.some((p) => has(p.entity, word));

  const tokens = q.split(" ");
  const kept = tokens.filter((token) => {
    const parts = words(token);
    if (parts.length === 0) return false;
    if (parts.some(inRole)) return true;
    return !isKnownCity(token) && !parts.every(inEntity);
  });
  if (kept.length === tokens.length) return q;
  if (kept.length === 0) return "";

  // « aide korhogo », « poids lourds bouaké » : quand les offres trouvées disent
  // presque toutes le même métier, son nom complet donne une meilleure alerte.
  const text = kept.join(" ");
  const counts = new Map<string, { label: string; n: number }>();
  for (const { role } of parsed) {
    const key = words(role).join(" ");
    if (!key) continue;
    const seen = counts.get(key);
    counts.set(key, { label: seen?.label ?? role, n: (seen?.n ?? 0) + 1 });
  }
  const best = [...counts.entries()].sort((a, b) => b[1].n - a[1].n)[0];
  if (best && best[1].n >= parsed.length * 0.6) {
    const startsWithIt = best[0].startsWith(words(text).join(" "));
    if (!startsWithIt || best[1].n >= 3) return best[1].label;
  }
  return text;
}
