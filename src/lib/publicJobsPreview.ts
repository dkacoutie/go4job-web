import { supabase } from "./supabaseClient";

// Aperçu public des offres (visiteurs non connectés). Les fonctions RPC
// appelées ici sont SECURITY DEFINER volontairement restreintes (voir
// supabase/migrations/20260724060000_jobradar_public_offers_preview_rpc.sql
// et .../jobradar_public_job_detail_rpc.sql) : pas de description complète,
// pas de lien de candidature — seulement les champs "vitrine" et, pour la
// fiche par offre (JR-0131), un extrait tronqué de la description.

export type PublicJobPreview = {
  id: string;
  title: string | null;
  company_name: string | null;
  location: string | null;
  country_codes: string[] | null;
  remote_type: string | null;
  contract_type: string | null;
  seniority: string | null;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string | null;
  salary_period: string | null;
  job_family: string | null;
  posted_at: string | null;
};

export type PublicJobDetail = PublicJobPreview & {
  country: string | null;
  description_excerpt: string | null;
  /** Description complete en HTML, pour Google for Jobs (fiche publique). */
  description_html?: string | null;
  /** Date de fin de l'offre, quand la source la donne. */
  expires_at?: string | null;
};

const PREVIEW_LIMIT = 24;

// JR-SEO-audit-20260812, bataille prioritaire #1 : pagination bornee sur les
// pages de listing publiques (au lieu du plafond fixe de 24 sans suite).
// Fenetre volontairement limitee a 10 pages (240 offres) — decision produit
// du 13/08/2026 : /offres et les pages pays/ville restent un apercu qui
// pousse a la creation de compte, pas un acces gratuit au catalogue entier.
// La fonction RPC borne aussi p_page cote serveur (defense en profondeur,
// jamais confiance au seul clampage cote client) — voir
// 20260813060000_jr_seo_public_jobs_pagination.sql.
export const PUBLIC_JOBS_PAGE_SIZE = PREVIEW_LIMIT;
export const PUBLIC_JOBS_MAX_PAGE = 10;

export function clampPublicJobsPage(page: number): number {
  if (!Number.isFinite(page)) return 1;
  return Math.min(Math.max(Math.floor(page), 1), PUBLIC_JOBS_MAX_PAGE);
}

export async function fetchPublicJobsPreview(page = 1): Promise<PublicJobPreview[]> {
  const { data, error } = await supabase.rpc("jobradar_public_jobs_preview", {
    p_limit: PREVIEW_LIMIT,
    p_page: clampPublicJobsPage(page),
  });
  if (error) throw error;
  return (data ?? []) as PublicJobPreview[];
}

export async function fetchPublicJobsCount(): Promise<number | null> {
  const { data, error } = await supabase.rpc("jobradar_public_jobs_count");
  if (error || typeof data !== "number") return null;
  return data;
}

/**
 * Fiche publique d'une offre (teaser SEO / Google for Jobs, JR-0131).
 * Retourne null si l'offre n'existe pas, n'est plus active, ou a expiré —
 * la fonction RPC filtre déjà côté serveur (is_active, is_expired,
 * quality_status), donc un retour vide ici est une absence légitime, pas
 * une erreur à distinguer davantage.
 */
export async function fetchPublicJobDetail(id: string): Promise<PublicJobDetail | null> {
  const { data, error } = await supabase.rpc("jobradar_public_job_detail", { p_id: id });
  if (error) throw error;
  const rows = (data ?? []) as PublicJobDetail[];
  return rows[0] ?? null;
}

// JR-SEO-audit-20260812 : jobradar_public_jobs_by_location_count borne son
// COUNT a 100000 lignes scannees (voir 20260813000000_jr_seo_hotfix_country_
// pages_performance.sql -- compter/trier l'integralite d'un pays a fort
// volume comme la France, 309k+ offres actives, ne tient pas dans les 3s de
// statement_timeout du role anon). Au-dela, le nombre affiche est un
// plancher, pas un compte exact -- ce plafond doit rester visible a
// l'affichage ("100 000+") plutot que ressembler a un chiffre rond suspect.
export const PUBLIC_JOBS_COUNT_CAP = 100000;

/**
 * Offres publiques filtrées par pays et, optionnellement, par motif de
 * localisation (pages pays/ville, JR-0135).
 */
export async function fetchPublicJobsByLocation(
  countries: string[],
  locationPattern: string | null,
  page = 1
): Promise<PublicJobPreview[]> {
  const { data, error } = await supabase.rpc("jobradar_public_jobs_by_location", {
    p_countries: countries,
    p_location_pattern: locationPattern,
    p_limit: PREVIEW_LIMIT,
    p_page: clampPublicJobsPage(page),
  });
  if (error) throw error;
  return (data ?? []) as PublicJobPreview[];
}

export async function fetchPublicJobsByLocationCount(
  countries: string[],
  locationPattern: string | null
): Promise<number | null> {
  const { data, error } = await supabase.rpc("jobradar_public_jobs_by_location_count", {
    p_countries: countries,
    p_location_pattern: locationPattern,
  });
  if (error || typeof data !== "number") return null;
  return data;
}

// --- Audit JobRadar du 11/12/2026 : offres gratuites sans compte -------------
// Les deux fonctions ci-dessous s'appuient sur
// supabase/migrations/20261211160000_jobradar_offres_gratuites_rpc.sql.
// La recherche est limitee a des pays a petit volume (Cote d'Ivoire par defaut).

export type PublicJobSearchResult = PublicJobPreview & {
  source_name: string | null;
  total_count: number;
};

export type PublicJobFull = PublicJobPreview & {
  country: string | null;
  remote_type: string | null;
  expires_at: string | null;
  updated_at: string | null;
  description_text: string | null;
  apply_url: string | null;
  source_url: string | null;
  source_name: string | null;
};

export const PUBLIC_SEARCH_PAGE_SIZE = 20;
export const PUBLIC_SEARCH_MAX_PAGE = 50;

/**
 * « 4x4 » et « 4×4 » (28/12/2026) : l'annonce écrit parfois le signe « × ».
 * La base cherche avec LIKE, où « _ » veut dire « n'importe quel signe ».
 */
export function memeSigneFois(recherche: string): string {
  return recherche.replace(/(\d)\s?[x×]\s?(\d)/gi, "$1_$2");
}

export async function fetchPublicJobsSearch(
  query: string,
  page = 1,
  countries: string[] = ["CI"],
  limit = PUBLIC_SEARCH_PAGE_SIZE
): Promise<{ jobs: PublicJobSearchResult[]; total: number }> {
  const safePage = Math.min(Math.max(Math.floor(page) || 1, 1), PUBLIC_SEARCH_MAX_PAGE);
  const { data, error } = await supabase.rpc("jobradar_public_jobs_search", {
    p_query: memeSigneFois(query.trim()) || null,
    p_countries: countries,
    p_limit: limit,
    p_page: safePage,
  });
  if (error) throw error;
  const jobs = (data ?? []) as PublicJobSearchResult[];
  const total = jobs.length > 0 ? Number(jobs[0].total_count) || jobs.length : 0;
  return { jobs, total };
}

// Vitesse (19/12/2026) : la page demande ses donnees seulement apres avoir
// telecharge son propre code. earlyLoad.ts lance la meme demande des le
// demarrage du site ; ce petit cache laisse la page reprendre la reponse deja
// en route au lieu de tout redemander (une seule fois, quelques secondes).
const EARLY_CACHE_MS = 15_000;
const earlyCache = new Map<string, { at: number; promise: Promise<unknown> }>();

function withEarlyCache<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = earlyCache.get(key);
  if (hit && Date.now() - hit.at < EARLY_CACHE_MS) {
    earlyCache.delete(key);
    return hit.promise as Promise<T>;
  }
  return load();
}

function primeEarlyCache<T>(key: string, load: () => Promise<T>): void {
  const promise = load();
  promise.catch(() => earlyCache.delete(key));
  earlyCache.set(key, { at: Date.now(), promise });
}

export function prefetchPublicJobFull(id: string): void {
  primeEarlyCache(`full:${id}`, () => loadPublicJobFull(id));
}

export function fetchPublicJobFull(id: string): Promise<PublicJobFull | null> {
  return withEarlyCache(`full:${id}`, () => loadPublicJobFull(id));
}

const RETRY_DELAYS_MS = [600, 1800];

/**
 * null = l'offre n'existe plus, la base l'a confirmé. Une panne lève une erreur :
 * les deux ne se confondent jamais. Du 9 novembre au 11 décembre 2026, la base
 * éteinte faisait dire à toutes les fiches « plus en ligne », avec l'ordre donné
 * à Google de les retirer.
 */
async function loadPublicJobFull(id: string): Promise<PublicJobFull | null> {
  for (let attempt = 0; ; attempt += 1) {
    const { data, error } = await supabase.rpc("jobradar_public_job_full", { p_id: id });
    if (!error) return ((data ?? []) as PublicJobFull[])[0] ?? null;
    // Adresse mal recopiée : ce n'est pas un identifiant, aucune offre ne peut y répondre.
    if (error.code === "22P02") return null;
    if (attempt >= RETRY_DELAYS_MS.length) throw error;
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]));
  }
}

// --- Recherche par pays (11/12/2026) -----------------------------------------
// Utilise jobradar_public_jobs_search_pays (supabase/pending/20261211190000, a appliquer apres accord) quand elle
// existe dans la base. Tant qu'elle n'y est pas, on se rabat sur ce qui existe :
// - petits pays deja connus de jobradar_public_jobs_search : recherche par mot ;
// - autres pays : dernieres offres du pays, le mot tape servant de filtre de ville.

export type CountrySearchResult = {
  jobs: PublicJobSearchResult[];
  total: number;
  /** Le total est un plancher (on n'a pas tout compte). */
  totalIsFloor: boolean;
  /** Le mot tape a ete applique a la ville seulement. */
  cityOnly: boolean;
  maxPage: number;
  pageSize: number;
  /** La recherche par metier marche pour ce pays (sinon : par lieu seulement). */
  keywordSearch: boolean;
};

let countrySearchRpcMissing = false;

function isMissingFunction(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "PGRST202" || /could not find the function/i.test(error.message ?? "");
}

type SearchCountry = { code: string; labels: string[]; legacySearch: boolean };

function countryKey(query: string, page: number, country: SearchCountry, limit: number): string {
  return `pays:${country.code}:${query.trim()}:${page}:${limit}`;
}

export function prefetchPublicJobsInCountry(
  query: string,
  page: number,
  country: SearchCountry,
  limit = PUBLIC_SEARCH_PAGE_SIZE
): void {
  primeEarlyCache(countryKey(query, page, country, limit), () => loadPublicJobsInCountry(query, page, country, limit));
}

export function fetchPublicJobsInCountry(
  query: string,
  page: number,
  country: SearchCountry,
  limit = PUBLIC_SEARCH_PAGE_SIZE
): Promise<CountrySearchResult> {
  return withEarlyCache(countryKey(query, page, country, limit), () =>
    loadPublicJobsInCountry(query, page, country, limit)
  );
}

/**
 * Un lien partagé sans pays ne donne rien dans le pays par défaut : on cherche
 * ailleurs, d'abord dans le pays habituel du visiteur, puis dans celui qui a le
 * plus d'offres. Une réponse en échec est ignorée.
 */
export async function findCountryWithOffers<C extends SearchCountry>(
  query: string,
  preferred: C,
  others: C[]
): Promise<C | null> {
  const countOf = (c: C) =>
    fetchPublicJobsInCountry(query, 1, c, PUBLIC_JOBS_PAGE_SIZE)
      .then((r) => r.total)
      .catch(() => 0);
  if ((await countOf(preferred)) > 0) return preferred;
  const rest = others.filter((c) => c.code !== preferred.code);
  const totals = await Promise.all(rest.map(countOf));
  const best = Math.max(0, ...totals);
  return best > 0 ? rest[totals.indexOf(best)] : null;
}

async function loadPublicJobsInCountry(
  query: string,
  page: number,
  country: SearchCountry,
  limit: number
): Promise<CountrySearchResult> {
  const trimmed = query.trim();

  if (!countrySearchRpcMissing) {
    const safePage = Math.min(Math.max(Math.floor(page) || 1, 1), PUBLIC_SEARCH_MAX_PAGE);
    const { data, error } = await supabase.rpc("jobradar_public_jobs_search_pays", {
      p_query: memeSigneFois(trimmed) || null,
      p_country: country.code,
      p_limit: limit,
      p_page: safePage,
    });
    if (!error) {
      const jobs = (data ?? []) as PublicJobSearchResult[];
      const total = jobs.length > 0 ? Number(jobs[0].total_count) || jobs.length : 0;
      return {
        jobs,
        total,
        totalIsFloor: total >= 1000,
        cityOnly: false,
        maxPage: Math.min(Math.ceil(1000 / limit), PUBLIC_SEARCH_MAX_PAGE),
        pageSize: limit,
        keywordSearch: true,
      };
    }
    if (!isMissingFunction(error)) throw error;
    countrySearchRpcMissing = true;
  }

  if (country.legacySearch) {
    const { jobs, total } = await fetchPublicJobsSearch(trimmed, page, [country.code], limit);
    return { jobs, total, totalIsFloor: false, cityOnly: false, maxPage: PUBLIC_SEARCH_MAX_PAGE, pageSize: limit, keywordSearch: true };
  }

  const pattern = trimmed ? `%${trimmed.replace(/[%_\\]/g, "")}%` : null;
  const [rows, count] = await Promise.all([
    fetchPublicJobsByLocation(country.labels, pattern, page),
    fetchPublicJobsByLocationCount(country.labels, pattern),
  ]);
  const jobs = rows
    .slice(0, Math.min(limit, PUBLIC_JOBS_PAGE_SIZE))
    .map((row) => ({ ...row, source_name: null, total_count: count ?? rows.length }));
  const total = count ?? rows.length;
  return {
    jobs,
    total,
    totalIsFloor: total >= PUBLIC_JOBS_COUNT_CAP,
    cityOnly: Boolean(trimmed),
    maxPage: PUBLIC_JOBS_MAX_PAGE,
    pageSize: Math.min(limit, PUBLIC_JOBS_PAGE_SIZE),
    keywordSearch: false,
  };
}
