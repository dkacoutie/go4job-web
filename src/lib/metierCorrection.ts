import { supabase } from "./supabaseClient";

// Corrige les fautes de frappe d'un métier avant de créer l'alerte (20/12/2026).
// Constat : une alerte « assitant » créée le 19/12 n'a reçu aucun e-mail le
// 20/12 au matin, faute d'offre qui contienne ce mot, alors que la base avait
// des offres « assistant » dans le même pays. Le référentiel des métiers
// reconnaît déjà les petites fautes : on remplace chaque mot mal écrit par le
// mot le plus proche des métiers qu'il propose. Un mot bien écrit ne change jamais.

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function distance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i += 1) {
    const cur = [i];
    for (let j = 1; j <= n; j += 1) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

/** Remplace les mots mal écrits par le mot proche tiré des suggestions. Pur, testable. */
export function corrigerAvecSuggestions(saisie: string, suggestions: string[]): string {
  const vocab = new Map<string, string>();
  for (const s of suggestions) {
    for (const w of s.split(/[\s/,()'-]+/)) {
      if (w.length >= 3) vocab.set(norm(w), w.toLowerCase());
    }
  }
  if (!vocab.size) return saisie;
  return saisie
    .split(/(\s+)/)
    .map((mot) => {
      const n = norm(mot);
      if (n.length < 4 || vocab.has(n) || /^\s+$/.test(mot)) return mot;
      let best: string | null = null;
      let bestD = Infinity;
      for (const [k, original] of vocab) {
        const d = distance(n, k);
        if (d < bestD) { bestD = d; best = original; }
      }
      const max = n.length >= 8 ? 2 : 1;
      return best && bestD <= max ? best : mot;
    })
    .join("");
}

export async function corrigerMetier(saisie: string): Promise<string> {
  const texte = saisie.trim();
  if (texte.length < 4) return texte;
  try {
    const { data, error } = await supabase.rpc("jobradar_metiers_suggerer", { p_q: texte, p_limit: 8 });
    if (error || !Array.isArray(data)) return texte;
    const libelles = data.map((row: { libelle?: string }) => row.libelle ?? "").filter(Boolean);
    return corrigerAvecSuggestions(texte, libelles);
  } catch {
    return texte;
  }
}
