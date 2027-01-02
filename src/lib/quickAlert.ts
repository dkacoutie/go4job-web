import { isKnownCity } from "./publicCountries";
import { supabase } from "./supabaseClient";

// Alerte en deux gestes (19/12/2026) : le visiteur venu d'une pub ou d'une
// recherche tape son métier sur une page d'offres, crée son compte, et son
// alerte gratuite est créée tout de suite, sans repasser par l'onboarding.
// La demande est gardée dans le navigateur le temps de l'inscription (aller
// retour Google compris), puis consommée par /jobradar/alerte-creee.

const PENDING_KEY = "jr_pending_alert";
const SOURCE_KEY = "jr_visit_source";
const SEEN_PREFIX = "jr_mesure_";
const ROLE_HINT_KEY = "jr_metier_propose";
const PENDING_MAX_AGE_MS = 2 * 60 * 60 * 1000;

export const QUICK_ALERT_FINISH_PATH = "/jobradar/alerte-creee";

export type PendingAlert = {
  keyword: string;
  country: string | null;
  place: string;
  /** Offre à laquelle la personne postulait quand elle a laissé son numéro. */
  offre?: string;
  at: number;
};

function cleanKeyword(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, 80);
}

/** Métier lisible tiré d'un titre d'offre : « Comptable (H/F) — SOGENA — Abidjan » devient « Comptable ». */
export function keywordFromJobTitle(title: string | null | undefined): string {
  if (!title) return "";
  const first = title.split(/\s[—–-]\s|\s\(|\s\/\s|,/)[0] ?? "";
  const entier = first.replace(/\b(H\/F|F\/H|H\s?-\s?F)\b/gi, "").replace(/\s+/g, " ").trim();
  // « Chauffeurs de gros camion et chauffeurs de bâché » : un seul métier suffit pour l'alerte.
  const [avant, apres] = entier.split(/\s+et\s+/i);
  const premierMot = (t: string) => t.split(" ")[0].toLocaleLowerCase("fr-FR");
  const cleaned = apres && premierMot(avant) === premierMot(apres) ? avant : entier;
  if (cleaned.length < 3) return "";
  const lower = cleaned.toLocaleLowerCase("fr-FR");
  return cleanKeyword(lower.charAt(0).toLocaleUpperCase("fr-FR") + lower.slice(1));
}

export function savePendingAlert(keyword: string, country: string | null, place: string, offre?: string) {
  const value: PendingAlert = { keyword: cleanKeyword(keyword), country, place, ...(offre ? { offre } : {}), at: Date.now() };
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(value));
  } catch {
    // stockage indisponible : l'utilisateur passera par l'onboarding classique
  }
}

export function readPendingAlert(): PendingAlert | null {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingAlert;
    if (!parsed || typeof parsed.at !== "number" || Date.now() - parsed.at > PENDING_MAX_AGE_MS) {
      localStorage.removeItem(PENDING_KEY);
      return null;
    }
    return { ...parsed, keyword: cleanKeyword(String(parsed.keyword ?? "")) };
  } catch {
    return null;
  }
}

export function clearPendingAlert() {
  try {
    localStorage.removeItem(PENDING_KEY);
  } catch {
    // ignore
  }
}

/** Source de la visite, gardée pour toute la session de navigation : meta, google, whatsapp, direct... */
export function visitSource(): string {
  try {
    const stored = sessionStorage.getItem(SOURCE_KEY);
    if (stored) return stored;
    const params = new URLSearchParams(window.location.search);
    const utm = (params.get("utm_source") ?? "").toLowerCase();
    let source = "direct";
    // Nos adresses courtes (/f/auchan) passent avant fbclid : sinon toutes les publications Facebook se mélangent.
    if (/^[fgwl]-/.test(utm)) source = utm;
    else if (params.has("fbclid") || /^(fb|facebook|instagram|ig|meta)/.test(utm)) source = "meta";
    else if (utm) source = utm;
    else if (params.has("gclid")) source = "google";
    else if (document.referrer) {
      try {
        const host = new URL(document.referrer).hostname;
        if (/facebook|instagram|fb\./.test(host)) source = "meta";
        else if (/google\./.test(host)) source = "google";
        else if (/whatsapp|wa\.me/.test(host)) source = "whatsapp";
        else if (!host.endsWith("go4jobapp.com")) source = "autre_site";
      } catch {
        // referrer illisible
      }
    }
    source = source.replace(/[^a-z0-9_-]/g, "").slice(0, 24) || "direct";
    sessionStorage.setItem(SOURCE_KEY, source);
    return source;
  } catch {
    return "direct";
  }
}

/**
 * Robots et navigateurs pilotés (25/12/2026) : le rendu Netlify pour les
 * robots exécute la page comme un visiteur et comptait 9 « visites » sur 10.
 * On ne les compte plus.
 */
function isAutomatedVisit(): boolean {
  try {
    if (navigator.webdriver) return true;
    // « bot/ » et pas « bot » seul : les téléphones CUBOT sont de vrais visiteurs.
    return /prerender|headless|compatible;|bot\/|adsbot|crawl|spider|lighthouse|externalads|externalhit|claude-agent/i.test(navigator.userAgent);
  } catch {
    return false;
  }
}

export type FunnelStep =
  | "visite_offres"
  | "visite_offre"
  | "clic_alerte"
  | "page_inscription"
  | "compte_cree"
  | "alerte_creee";

/**
 * Compte une étape de l'entonnoir (sans donnée personnelle ni cookie). Les
 * visites, le clic sur l'alerte et la page d'inscription ne comptent qu'une
 * fois par session de navigation, pour mesurer des personnes et pas des
 * rechargements.
 */
export function trackFunnel(step: FunnelStep) {
  if (isAutomatedVisit()) return;
  // Une fiche ouverte compte comme une visite, puis à part comme « visite_offre »
  // (26/12/2026) : on sait combien de visiteurs vont jusqu'à une annonce.
  if (step === "visite_offre") trackFunnel("visite_offres");
  const once = step === "visite_offres" || step === "visite_offre" || step === "clic_alerte" || step === "page_inscription";
  if (once && alreadySeen(step)) return;
  sendMeasure(step, visitSource());
  if (step === "compte_cree") compterEssaiNumero("compte");
}

/**
 * Clic vers le recruteur (26/12/2026) : quelqu'un qui postule sans compte n'est
 * pas perdu. Compté une fois par session dans l'étape « visite_offre », avec la
 * source précédée de « postuler_ » (postuler_meta, postuler_google...).
 */
export function trackApplyClick() {
  if (isAutomatedVisit() || alreadySeen("postuler")) return;
  sendMeasure("visite_offre", `postuler_${visitSource()}`.slice(0, 24));
}

/**
 * Suite d'un « Postuler » (28/12/2026) : envoyée, pas encore, ou bloquée et
 * pourquoi. Compté une fois par session et par réponse dans l'étape
 * « visite_offre », avec la source « suite_... ». Rien sur la personne.
 */
export function trackApplyOutcome(suite: string) {
  if (suite === "envoyee") compterEssaiNumero("envoyee");
  const source = `suite_${suite}`.slice(0, 24);
  if (isAutomatedVisit() || alreadySeen(source)) return;
  sendMeasure("visite_offre", source);
}

const ESSAI_KEY = "jr_essai_num";

export type GroupeEssai = "a" | "b";
export type EtapeEssai = "clic" | "depart" | "numero" | "compte" | "envoyee" | "reprise";

/**
 * Essai du 02/01/2027 : le numéro demandé avant de partir vers l'offre (b), ou
 * rien de changé (a). La personne entre dans l'essai quand elle touche
 * « Postuler » ; chaque étape se compte ensuite une fois par session, dans
 * « visite_offre », avec la source « essai_num_a_clic », « essai_num_b_depart »...
 */
export function entrerDansEssaiNumero(groupe: GroupeEssai) {
  try {
    sessionStorage.setItem(ESSAI_KEY, groupe);
  } catch {
    return;
  }
  compterEssaiNumero("clic");
}

export function compterEssaiNumero(etape: EtapeEssai) {
  let groupe: string | null = null;
  try {
    groupe = sessionStorage.getItem(ESSAI_KEY);
  } catch {
    return;
  }
  if (groupe !== "a" && groupe !== "b") return;
  const source = `essai_num_${groupe}_${etape}`;
  if (isAutomatedVisit() || alreadySeen(source)) return;
  sendMeasure("visite_offre", source);
}

function alreadySeen(name: string): boolean {
  try {
    const key = `${SEEN_PREFIX}${name}`;
    if (sessionStorage.getItem(key)) return true;
    sessionStorage.setItem(key, "1");
  } catch {
    // stockage indisponible : on compte quand même
  }
  return false;
}

function sendMeasure(step: FunnelStep, source: string) {
  void supabase.rpc("jobradar_mesure", { p_etape: step, p_source: source }).then(
    () => undefined,
    () => undefined
  );
}

/**
 * Garde la demande d'alerte puis ouvre l'inscription. Sans métier (champ vide,
 * ou ville tapée à la place), l'alerte ne pourrait pas être créée : on passe
 * d'abord par /alerte, qui demande le métier et le pays.
 */
export function startQuickAlert(go: (path: string) => void, keyword: string, country: string | null, place: string) {
  const code = country && /^[A-Z]{2}$/.test(country) ? country : null;
  trackFunnel("clic_alerte");
  if (cleanKeyword(keyword).length < 2 || isKnownCity(keyword)) {
    go(code ? `/alerte?pays=${code}` : "/alerte");
    return;
  }
  savePendingAlert(keyword, code, place);
  go("/auth?inscription=1");
}

/**
 * Inscription demandée depuis une offre (préparer sa candidature) : pas
 * d'alerte en attente, et le métier de l'offre sera proposé après l'inscription.
 */
export function prepareSignupFromJob(role: string) {
  clearPendingAlert();
  try {
    if (role) sessionStorage.setItem(ROLE_HINT_KEY, cleanKeyword(role));
  } catch {
    // ignore
  }
}

export function readRoleHint(): string {
  try {
    return cleanKeyword(sessionStorage.getItem(ROLE_HINT_KEY) ?? "");
  } catch {
    return "";
  }
}
