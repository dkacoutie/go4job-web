// Prix du pass 30 jours affiché dans les textes (11/12/2026).
// Le paiement se fait en FCFA. Hors zone FCFA, on ajoute l'équivalent en euros,
// calculé sur la parité fixe (1 € = 655,957 FCFA), donc toujours juste.

export const PASS_30_XOF = 3900;
const XOF_PER_EUR = 655.957;

// Pays de la zone franc CFA (UEMOA et CEMAC)
const FCFA_COUNTRIES = new Set([
  "BJ", "BF", "CI", "GW", "ML", "NE", "SN", "TG",
  "CM", "CF", "TD", "CG", "GQ", "GA",
]);

function browserRegion(): string | null {
  if (typeof navigator === "undefined") return null;
  const locale = navigator.languages?.[0] ?? navigator.language ?? "";
  const match = /[-_]([A-Za-z]{2})\b/.exec(locale);
  return match ? match[1].toUpperCase() : null;
}

export function isOutsideFcfaZone(): boolean {
  const region = browserRegion();
  return region !== null && !FCFA_COUNTRIES.has(region);
}

/** « 3 900 FCFA », ou « 3 900 FCFA, environ 6 € » hors zone FCFA. */
export function passPriceLabel(): string {
  const base = "3 900 FCFA";
  if (!isOutsideFcfaZone()) return base;
  const eur = Math.round(PASS_30_XOF / XOF_PER_EUR);
  return `${base}, environ ${eur} €`;
}
