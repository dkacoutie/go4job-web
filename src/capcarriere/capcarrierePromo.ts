// Ama propose CapCarriere dans JobRadar (prepare le 11/12/2026, PAS ACTIVE).
//
// Quand un candidat lit une offre a gros enjeu (poste hors de Cote d'Ivoire,
// organisation internationale, ONG, poste de cadre, concours, bourse), Ama
// lui signale le dossier de CapCarriere. Rien ne s'affiche tant que
// CAPCARRIERE_PROMO_ENABLED vaut false.
//
// Pour le voir sur un apercu Netlify sans l'activer en production, ajouter
// ?apercu_capcarriere=1 a l'adresse (garde pour l'onglet). Ce reglage est
// ignore sur les adresses de production.

import { CAPCARRIERE_URL } from "../lib/brand";

export const CAPCARRIERE_PROMO_ENABLED = false;

const PREVIEW_KEY = "go4job.capcarriere.promo.apercu";
const PRODUCTION_HOSTS = new Set(["jobradar.go4jobapp.com", "go4jobapp.com", "capcarriere.go4jobapp.com"]);

function isProductionHost(): boolean {
  return typeof window !== "undefined" && PRODUCTION_HOSTS.has(window.location.hostname);
}

function previewAsked(): boolean {
  if (typeof window === "undefined" || isProductionHost()) return false;
  try {
    const asked = new URLSearchParams(window.location.search).get("apercu_capcarriere");
    if (asked === "1") sessionStorage.setItem(PREVIEW_KEY, "1");
    if (asked === "0") sessionStorage.removeItem(PREVIEW_KEY);
    return sessionStorage.getItem(PREVIEW_KEY) === "1";
  } catch {
    return false;
  }
}

export function isCapCarrierePromoOn(): boolean {
  return CAPCARRIERE_PROMO_ENABLED || previewAsked();
}

/** Lien vers une page de CapCarriere, ouvert dans un nouvel onglet. */
export function capcarriereHref(path: string): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  if (isProductionHost()) return `${CAPCARRIERE_URL}${clean}`;
  return `${clean}?marque=capcarriere`;
}

export type HighStakesReason = "abroad" | "international" | "senior" | "contest";

const INTERNATIONAL_PATTERN =
  /\b(onu|nations unies|united nations|unicef|pnud|undp|unhcr|hcr|oms|fao|wfp|unesco|unfpa|onusida|oim|iom|banque mondiale|world bank|afdb|banque africaine|fmi|imf|union europeenne|giz|usaid|afd|ong|ngo|croix-rouge|red cross|msf|medecins sans frontieres|save the children|care international|plan international|oxfam|world vision)\b/;

const SENIOR_PATTERN =
  /\b(directeur|directrice|director|head of|chef de (projet|service|departement|mission|bureau)|manager|coordonnateur|coordonnatrice|coordinateur|coordinatrice|coordinator|senior|expert|experte|specialiste|specialist|cadre|charge de programme|program officer|country director|representant|representante)\b/;

const CONTEST_PATTERN = /\b(concours|bourse|scholarship|fellowship|programme jeunes professionnels|jeune professionnel|young professional|jpo|vsi|volontaire des nations unies|unv)\b/;

function normalize(text: string | null | undefined): string {
  return (text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’']/g, " ");
}

const FCFA_ZONE_PATTERN =
  /^(ci|sn|ml|bf|ne|tg|bj|gw|cm|ga|cg|td|cf|gq)$|ivoire|senegal|mali|burkina|niger|togo|benin|guinee-bissau|guinea-bissau|cameroun|cameroon|gabon|congo|tchad|chad|centrafrique|central african|guinee equatoriale|equatorial guinea/;

/**
 * Le candidat lit-il depuis l'Afrique ? On se fie au fuseau horaire de
 * l'appareil (la langue du telephone est souvent fr-FR, meme a Abidjan).
 */
function visitorInAfrica(): boolean {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone.startsWith("Africa/");
  } catch {
    return false;
  }
}

/**
 * Offre hors de la zone franc CFA, lue par quelqu'un qui est en Afrique.
 * Un candidat qui vit en France ne voit donc rien sous une offre a Paris.
 * Le pays arrive en toutes lettres (« Cote d'Ivoire ») ou en code (« CI »).
 */
function isAbroad(country: string | null | undefined): boolean {
  const c = normalize(country).trim();
  if (!c || FCFA_ZONE_PATTERN.test(c)) return false;
  return visitorInAfrica();
}

/**
 * Raison pour laquelle l'offre merite la proposition CapCarriere, ou null.
 * Le pays vide compte comme Cote d'Ivoire (cas le plus frequent dans JobRadar).
 */
export function highStakesReason(job: {
  title?: string | null;
  company_name?: string | null;
  country?: string | null;
}): HighStakesReason | null {
  const text = `${normalize(job.title)} ${normalize(job.company_name)}`;
  if (CONTEST_PATTERN.test(text)) return "contest";
  if (INTERNATIONAL_PATTERN.test(text)) return "international";
  if (isAbroad(job.country)) return "abroad";
  if (SENIOR_PATTERN.test(normalize(job.title))) return "senior";
  return null;
}

/** Phrase d'Ama selon la raison (tutoiement, voix JobRadar). */
export function promoMessage(reason: HighStakesReason): string {
  switch (reason) {
    case "abroad":
      return "Pour un poste dans un autre pays, le recruteur attend un CV aux normes de son pays. CapCarrière, notre service premium, peut préparer ton CV et ta lettre pour cette offre, aux normes de ce pays.";
    case "international":
      return "Les organisations internationales et les grandes ONG ont leurs propres formats et leurs propres mots. CapCarrière, notre service premium, peut préparer ton dossier pour cette offre, dans le format qu'elles attendent.";
    case "contest":
      return "Un concours ou une bourse se joue sur le dossier. CapCarrière, notre service premium, peut le préparer avec toi et t'entraîner pour l'oral.";
    case "senior":
      return "Pour un poste de cadre, le recruteur lit ton dossier de près. CapCarrière, notre service premium, peut préparer ton CV et ta lettre pour cette offre.";
  }
}
