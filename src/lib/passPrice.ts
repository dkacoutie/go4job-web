// Prix du pass 30 jours affiché dans les textes (11/12/2026).
// Le paiement se fait en FCFA. Hors zone FCFA, on ajoute l'équivalent en euros,
// 5,99 €, le même prix que sur la page des tarifs.

export const PASS_30_XOF = 3900;
// Prix en euros affiché partout hors zone FCFA (identique à premiumPricing.ts).
export const PASS_30_EUR_LABEL = "5,99 €";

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

// Beaucoup de téléphones en Côte d'Ivoire sont réglés en « fr-FR ».
// Le fuseau horaire africain l'emporte alors sur la langue.
export function browserInAfricaTimeZone(): boolean {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
    return tz.startsWith("Africa/");
  } catch {
    return false;
  }
}

export function isOutsideFcfaZone(): boolean {
  if (browserInAfricaTimeZone()) return false;
  const region = browserRegion();
  return region !== null && !FCFA_COUNTRIES.has(region);
}

/** « 3 900 FCFA », ou « 3 900 FCFA, soit 5,99 € » hors zone FCFA. */
export function passPriceLabel(): string {
  const base = "3 900 FCFA";
  if (!isOutsideFcfaZone()) return base;
  // Même montant que la page des tarifs (premiumPricing.ts) : 5,99 €.
  return `${base}, soit ${PASS_30_EUR_LABEL}`;
}
