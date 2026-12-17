import { useEffect } from "react";

// Donnees structurees JSON-LD posees cote client (17/12/2026), sur le meme
// modele que useJobPostingSchema : un <script> par identifiant, retire quand
// la page est quittee pour qu'une page suivante n'en herite pas (SPA).

export const SITE_URL = "https://jobradar.go4jobapp.com";

export function useJsonLd(id: string, data: Record<string, unknown> | null) {
  const json = data ? JSON.stringify(data) : null;
  useEffect(() => {
    const scriptId = `jsonld-${id}`;
    let script = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!json) {
      script?.remove();
      return;
    }
    if (!script) {
      script = document.createElement("script");
      script.id = scriptId;
      script.type = "application/ld+json";
      document.head.appendChild(script);
    }
    script.textContent = json;
    return () => {
      script?.remove();
    };
  }, [id, json]);
}

export type Crumb = { name: string; path: string };

/** Fil d'Ariane (BreadcrumbList) : l'accueil est ajoute en premier. */
export function breadcrumbSchema(crumbs: Crumb[]): Record<string, unknown> {
  const all: Crumb[] = [{ name: "Accueil", path: "/" }, ...crumbs];
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: all.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: `${SITE_URL}${c.path}`,
    })),
  };
}

const COUNTRY_ISO: Record<string, string> = {
  ci: "CI",
  "cote d'ivoire": "CI",
  "côte d'ivoire": "CI",
  "ivory coast": "CI",
  france: "FR",
  fr: "FR",
  senegal: "SN",
  "sénégal": "SN",
  cameroun: "CM",
  cameroon: "CM",
  belgique: "BE",
  belgium: "BE",
  suisse: "CH",
  switzerland: "CH",
};

/** Code pays ISO 3166-1 alpha-2 a partir des libelles non normalises de jobs.country. */
export function toCountryIso(...values: Array<string | null | undefined>): string | undefined {
  for (const v of values) {
    const key = v?.trim().toLowerCase();
    if (!key) continue;
    if (COUNTRY_ISO[key]) return COUNTRY_ISO[key];
    if (/^[a-z]{2}$/.test(key)) return key.toUpperCase();
  }
  return undefined;
}
