// Certaines sources ne laissent postuler que les visiteurs du pays de l'offre.
// Adzuna, par exemple, affiche « Sorry, this job is not available in your
// region » à la place du bouton Postuler quand on ouvre une offre française
// depuis un autre pays (vérifié le 19 déc. 2026 depuis la Côte d'Ivoire).
// On le dit avant le clic, plutôt que de laisser le candidat tomber dessus.

const ADZUNA_COUNTRY_BY_TLD: Record<string, string> = {
  fr: "France",
  "co.uk": "Royaume-Uni",
  be: "Belgique",
  ca: "Canada",
  de: "Allemagne",
  nl: "Pays-Bas",
  it: "Italie",
  es: "Espagne",
  ch: "Suisse",
  at: "Autriche",
  pl: "Pologne",
  "com.au": "Australie",
  "co.nz": "Nouvelle-Zélande",
  "co.za": "Afrique du Sud",
  in: "Inde",
  sg: "Singapour",
  "com.br": "Brésil",
  "com.mx": "Mexique",
  com: "États-Unis",
};

export type RegionLock = {
  /** Pays où le bouton Postuler de la source fonctionne. */
  country: string;
  /** Nom de la source, tel qu'on l'affiche. */
  source: string;
};

export function getRegionLock(...urls: Array<string | null | undefined>): RegionLock | null {
  for (const raw of urls) {
    if (!raw) continue;
    let host = "";
    try {
      host = new URL(raw).hostname.toLowerCase();
    } catch {
      continue;
    }
    const m = host.match(/(?:^|\.)adzuna\.([a-z.]+)$/);
    if (!m) continue;
    const country = ADZUNA_COUNTRY_BY_TLD[m[1]];
    if (country) return { country, source: "Adzuna" };
  }
  return null;
}

/** Recherche web de l'annonce, hors Adzuna, pour retrouver le site de l'employeur. */
export function employerSearchUrl(title: string | null | undefined, company: string | null | undefined): string {
  const q = [title, company].map((s) => (s ?? "").trim()).filter(Boolean).join(" ");
  return `https://www.google.com/search?q=${encodeURIComponent(`${q} -site:adzuna.fr -site:adzuna.co.uk`)}`;
}
