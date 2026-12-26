// Pays proposes dans la recherche publique (/offres), 11/12/2026.
// JobRadar sert des candidats en Afrique, en Europe et en Amerique du Nord :
// la Cote d'Ivoire reste le pays par defaut, le visiteur peut en choisir un autre.
// `labels` : valeurs exactes de jobs.country (le champ n'est pas normalise).
// `legacySearch` : pays que l'ancienne fonction jobradar_public_jobs_search sait
// deja chercher par mot-cle (petits volumes).

export type PublicCountry = {
  code: string;
  name: string;
  /** "en France", "au Canada"... pour les titres. */
  inName: string;
  labels: string[];
  legacySearch: boolean;
  cities: string[];
};

export const PUBLIC_COUNTRIES: PublicCountry[] = [
  {
    code: "CI",
    name: "Côte d'Ivoire",
    inName: "en Côte d'Ivoire",
    labels: ["CI", "Côte d'Ivoire", "Cote d'Ivoire"],
    legacySearch: true,
    cities: ["Abidjan", "Bouaké", "Yamoussoukro", "San-Pédro", "Korhogo"],
  },
  {
    code: "SN",
    name: "Sénégal",
    inName: "au Sénégal",
    labels: ["SN", "Senegal", "Sénégal"],
    legacySearch: true,
    cities: ["Dakar", "Thiès"],
  },
  {
    code: "NG",
    name: "Nigeria",
    inName: "au Nigeria",
    labels: ["NG", "Nigeria"],
    legacySearch: true,
    cities: ["Lagos", "Abuja"],
  },
  {
    code: "FR",
    name: "France",
    inName: "en France",
    labels: ["France"],
    legacySearch: false,
    cities: ["Paris", "Lyon", "Marseille", "Toulouse", "Lille"],
  },
  {
    code: "BE",
    name: "Belgique",
    inName: "en Belgique",
    labels: ["Belgium", "Belgique"],
    legacySearch: false,
    cities: ["Bruxelles", "Brussels", "Antwerp"],
  },
  {
    code: "CH",
    name: "Suisse",
    inName: "en Suisse",
    labels: ["Switzerland", "Suisse"],
    legacySearch: false,
    cities: ["Genève", "Zurich", "Lausanne"],
  },
  {
    code: "CA",
    name: "Canada",
    inName: "au Canada",
    labels: ["Canada"],
    legacySearch: false,
    cities: ["Montréal", "Toronto", "Vancouver"],
  },
  {
    code: "GB",
    name: "Royaume-Uni",
    inName: "au Royaume-Uni",
    labels: ["United Kingdom"],
    legacySearch: false,
    cities: ["London", "Manchester", "Birmingham"],
  },
  {
    code: "US",
    name: "États-Unis",
    inName: "aux États-Unis",
    labels: ["United States"],
    legacySearch: false,
    cities: ["New York", "San Francisco", "Chicago"],
  },
  {
    code: "DE",
    name: "Allemagne",
    inName: "en Allemagne",
    labels: ["Germany"],
    legacySearch: false,
    cities: ["Berlin", "Munich"],
  },
  {
    code: "ES",
    name: "Espagne",
    inName: "en Espagne",
    labels: ["Spain"],
    legacySearch: false,
    cities: ["Madrid", "Barcelona"],
  },
  {
    code: "REMOTE",
    name: "Télétravail",
    inName: "en télétravail",
    labels: ["REMOTE"],
    legacySearch: false,
    cities: [],
  },
];

export const DEFAULT_COUNTRY_CODE = "CI";
const STORAGE_KEY = "jobradar.pays.v1";

export function findCountry(code: string | null | undefined): PublicCountry | null {
  const upper = (code ?? "").trim().toUpperCase();
  return PUBLIC_COUNTRIES.find((c) => c.code === upper) ?? null;
}

const normCity = (value: string) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\s-]+/g, " ").trim().toLowerCase();
const KNOWN_CITIES = new Set(PUBLIC_COUNTRIES.flatMap((c) => c.cities.map(normCity)));

/** « Abidjan », « Paris »... : une ville de nos listes, tapée ou choisie à la place d'un métier. */
export function isKnownCity(value: string): boolean {
  return KNOWN_CITIES.has(normCity(value));
}

// Pays déduit du fuseau horaire du téléphone, pour ne pas proposer le même
// pays à tout le monde. Simple proposition : le visiteur choisit dans la liste.
const TIMEZONE_COUNTRY: Record<string, string> = {
  "Africa/Abidjan": "CI", "Africa/Dakar": "SN", "Africa/Ouagadougou": "BF", "Africa/Bamako": "ML",
  "Africa/Porto-Novo": "BJ", "Africa/Lome": "TG", "Africa/Accra": "GH", "Africa/Lagos": "NG", "Africa/Douala": "CM",
  "Europe/Paris": "FR", "Europe/Brussels": "BE", "Europe/Zurich": "CH", "Europe/London": "GB",
  "Europe/Berlin": "DE", "Europe/Madrid": "ES",
  "America/Toronto": "CA", "America/Montreal": "CA", "America/Vancouver": "CA", "America/Edmonton": "CA",
  "America/Winnipeg": "CA", "America/Halifax": "CA",
  "America/New_York": "US", "America/Chicago": "US", "America/Denver": "US", "America/Los_Angeles": "US",
};

/** Pays choisi avant par le visiteur, sinon celui de son fuseau horaire, sinon null. */
export function suggestCountryCode(): string | null {
  try {
    const saved = findCountry(window.localStorage.getItem(STORAGE_KEY));
    if (saved) return saved.code;
  } catch {
    // stockage indisponible
  }
  try {
    return TIMEZONE_COUNTRY[Intl.DateTimeFormat().resolvedOptions().timeZone] ?? null;
  } catch {
    return null;
  }
}

export function getSavedCountry(): PublicCountry {
  try {
    const saved = typeof window !== "undefined" ? window.localStorage.getItem(STORAGE_KEY) : null;
    return findCountry(saved) ?? findCountry(DEFAULT_COUNTRY_CODE)!;
  } catch {
    return findCountry(DEFAULT_COUNTRY_CODE)!;
  }
}

/**
 * Pays montré par une adresse /offres. Une recherche partagée sans pays veut dire
 * « pays par défaut » (hrefFor n'écrit jamais pays=CI) : le même lien ouvre la même
 * recherche pour tout le monde, même si le visiteur avait choisi un autre pays avant.
 */
export function countryForOffersUrl(pays: string | null | undefined, query: string): PublicCountry {
  return findCountry(pays) ?? (query.trim() ? findCountry(DEFAULT_COUNTRY_CODE)! : getSavedCountry());
}

export function saveCountry(code: string) {
  try {
    if (findCountry(code)) window.localStorage.setItem(STORAGE_KEY, code.toUpperCase());
  } catch {
    // stockage indisponible (navigation privee) : sans consequence
  }
}
