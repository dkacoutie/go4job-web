// Marque affichee selon l'adresse du site (11/12/2026).
//
// Un seul site Netlify (projet go4job) sert deux adresses :
// - jobradar.go4jobapp.com : JobRadar, comme avant ;
// - capcarriere.go4jobapp.com : CapCarriere (src/capcarriere/).
// Pas de second site ni de second build : aucun cout en plus.
//
// Sur un apercu Netlify (deploy-preview-N--go4job.netlify.app) ou en local,
// on peut voir CapCarriere avec ?marque=capcarriere (garde pour l'onglet),
// et revenir a JobRadar avec ?marque=jobradar.

export type Brand = "jobradar" | "capcarriere";

export const JOBRADAR_URL = "https://jobradar.go4jobapp.com";
export const CAPCARRIERE_URL = "https://capcarriere.go4jobapp.com";

const PREVIEW_STORAGE_KEY = "go4job.marque.apercu";

function isCapCarriereHost(hostname: string): boolean {
  return (
    hostname === "capcarriere.go4jobapp.com" ||
    hostname.startsWith("capcarriere.") ||
    // Copie d'essai sur Cloudflare : capcarriere-essai.pages.dev.
    /(^|\.)capcarriere[a-z0-9-]*\.pages\.dev$/.test(hostname)
  );
}

function isProductionJobRadarHost(hostname: string): boolean {
  return hostname === "jobradar.go4jobapp.com" || hostname === "go4jobapp.com";
}

function detectBrand(): Brand {
  if (typeof window === "undefined") return "jobradar";
  const { hostname, search } = window.location;

  if (isCapCarriereHost(hostname)) return "capcarriere";
  // En production JobRadar, jamais de bascule par l'URL.
  if (isProductionJobRadarHost(hostname)) return "jobradar";

  try {
    const asked = new URLSearchParams(search).get("marque");
    if (asked === "capcarriere" || asked === "jobradar") {
      sessionStorage.setItem(PREVIEW_STORAGE_KEY, asked);
      return asked;
    }
    const stored = sessionStorage.getItem(PREVIEW_STORAGE_KEY);
    if (stored === "capcarriere") return "capcarriere";
  } catch {
    // stockage indisponible : JobRadar par defaut
  }
  return "jobradar";
}

export const BRAND: Brand = detectBrand();

export function isCapCarriere(): boolean {
  return BRAND === "capcarriere";
}

export const BRAND_NAME: Record<Brand, string> = {
  jobradar: "JobRadar",
  capcarriere: "CapCarrière",
};

export function siteUrl(brand: Brand): string {
  return brand === "capcarriere" ? CAPCARRIERE_URL : JOBRADAR_URL;
}

/** Lien vers une page de JobRadar (adresse complete), utilise depuis CapCarriere. */
export function jobradarHref(path: string): string {
  return `${JOBRADAR_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

function setLink(rel: string, href: string) {
  document.querySelectorAll<HTMLLinkElement>(`link[rel="${rel}"]`).forEach((el) => el.remove());
  const link = document.createElement("link");
  link.setAttribute("rel", rel);
  link.setAttribute("href", href);
  document.head.appendChild(link);
}

/** Habille le document (icone, titre, couleur) pour CapCarriere. Sans effet pour JobRadar. */
export function applyBrandToDocument() {
  if (BRAND !== "capcarriere" || typeof document === "undefined") return;
  document.title = "CapCarrière";
  setLink("icon", "/capcarriere/favicon.png");
  setLink("apple-touch-icon", "/capcarriere/icon-192.png");
  document.querySelectorAll('link[rel="manifest"]').forEach((el) => el.remove());
  const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (theme) theme.setAttribute("content", "#0D1F45");
}
