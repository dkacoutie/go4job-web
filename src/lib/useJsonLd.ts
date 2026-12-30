import { useEffect } from "react";

// Donnees structurees JSON-LD posees cote client (17/12/2026), sur le meme
// modele que useJobPostingSchema : un <script> par identifiant, retire quand
// la page est quittee pour qu'une page suivante n'en herite pas (SPA).

export const SITE_URL = "https://jobradar.go4jobapp.com";

/**
 * JSON à poser dans une balise <script>. « < » est écrit \u003c : une copie de la page
 * faite pour les moteurs de recherche ne peut pas être coupée par un titre d'offre
 * contenant « </script> » (30/12/2026). Les moteurs lisent la même valeur.
 */
export function jsonPourBalise(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function useJsonLd(id: string, data: Record<string, unknown> | null) {
  const json = data ? jsonPourBalise(data) : null;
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
  "united states of america": "US",
  "syrian arab republic": "SY",
  "democratic republic of the congo": "CD",
  "united republic of tanzania": "TZ",
  "occupied palestinian territory": "PS",
};

// Noms de pays anglais et français connus du navigateur (24/12/2026) : les
// offres viennent de plus de 100 pays, une liste écrite à la main n'y suffit pas.
let regionNames: Map<string, string> | null = null;

function regionNameMap(): Map<string, string> {
  if (regionNames) return regionNames;
  const map = new Map<string, string>();
  try {
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    for (const lang of ["en", "fr"]) {
      const names = new Intl.DisplayNames([lang], { type: "region", fallback: "none" });
      for (const a of letters) {
        for (const b of letters) {
          const code = a + b;
          if (["EU", "EZ", "UN", "XA", "XB", "ZZ"].includes(code)) continue;
          const name = names.of(code);
          const key = name?.toLowerCase();
          if (key && !map.has(key)) map.set(key, code);
        }
      }
    }
  } catch {
    // navigateur ancien : la petite liste ci-dessus reste utilisée
  }
  regionNames = map;
  return map;
}

/** Code pays ISO 3166-1 alpha-2 a partir des libelles non normalises de jobs.country. */
export function toCountryIso(...values: Array<string | null | undefined>): string | undefined {
  for (const v of values) {
    const key = v?.trim().toLowerCase();
    if (!key) continue;
    if (COUNTRY_ISO[key]) return COUNTRY_ISO[key];
    if (/^[a-z]{2}$/.test(key)) return key.toUpperCase();
    const known = regionNameMap().get(key);
    if (known) return known;
  }
  return undefined;
}

/** Nom anglais d'un pays a partir de son code (« Canada »), ou le code a defaut. */
export function countryName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}
