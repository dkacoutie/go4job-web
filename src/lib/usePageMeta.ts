import { useEffect } from "react";
import { BRAND, BRAND_NAME, siteUrl, type Brand } from "./brand";

// JR-0072 : meta par page (title, description, canonical, Open Graph, Twitter Card).
// L'app est une SPA sans SSR (voir netlify.toml, catch-all vers index.html) : ce hook
// met à jour le <head> côté client après montage. Insuffisant pour les crawlers qui
// n'exécutent pas de JS (certains bots de prévisualisation), mais corrige le cas
// Googlebot (qui rend le JS) et les partages depuis un onglet déjà ouvert. Voir JR-0071
// pour l'audit complet et ses limites (pas de SSR = pas de solution parfaite sans y).
//
// JR-SEO-noindex-20260908 : ajout du flag `noindex`. Diagnostic Search Console du
// 08/09/2026 : 11,6k URL en "Page en double : Google n'a pas choisi la même URL
// canonique que l'utilisateur", quasi toutes des fiches /offres/{id} d'offres
// expirées. Cause confirmée (voir PublicJobDetailPage.tsx) : quand l'offre n'existe
// plus côté RPC, la page affiche un texte générique identique quelle que soit
// l'URL — Google regroupe légitimement ces pages entre elles, la canonical
// auto-référente ne suffit pas à l'en empêcher. `noindex` pose explicitement
// `<meta name="robots">` à "noindex, follow" pour ce cas plutôt que de laisser
// Google découvrir lui-même le doublon. Toujours posé (index ou noindex) à
// chaque montage, jamais laissé à sa valeur par défaut du navigateur, pour
// qu'une page suivante n'hérite jamais du noindex d'une page précédente lors
// d'une navigation cote client (SPA).

// Le nom affiche suit l'adresse du site (JobRadar ou CapCarriere, voir brand.ts).
// L'adresse canonique reste celle de JobRadar, sauf pour les pages propres a
// CapCarriere qui passent site: "capcarriere" : une page commune (contact,
// mentions legales...) n'a ainsi qu'une seule adresse pour Google.
const SITE_NAME = BRAND_NAME[BRAND];
const DEFAULT_TITLE = SITE_NAME;
const DEFAULT_DESCRIPTION =
  BRAND === "capcarriere"
    ? "Trouve gratuitement tes formations et tes bourses en France, au Canada et en Belgique. Prépare ensuite ton CV, tes textes et ton entretien selon les habitudes du pays."
    : "Les offres d'emploi en Côte d'Ivoire, réunies chaque jour. JobRadar te prévient quand une offre te correspond.";
// Image de partage par defaut (17/12/2026) : sans elle, une page partagee sur
// WhatsApp ou Facebook sortait sans visuel quand la page ne passait pas `image`.
const SITE_URL = siteUrl("jobradar");
const DEFAULT_IMAGE =
  BRAND === "capcarriere" ? `${siteUrl("capcarriere")}/guide-etudes/images/campus.jpg` : `${SITE_URL}/partage/1-lancement.png`;

function setMetaTag(attr: "name" | "property", key: string, content: string) {
  let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function setCanonical(href: string) {
  let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement("link");
    link.setAttribute("rel", "canonical");
    document.head.appendChild(link);
  }
  link.setAttribute("href", href);
}

export type PageMetaOptions = {
  /** Titre de la page, sans le suffixe " | JobRadar" (ajoute automatiquement). */
  title: string;
  description: string;
  /** Chemin absolu depuis la racine, ex. "/offres", utilise pour l'URL canonique. */
  path: string;
  image?: string;
  /**
   * true pour une page "coquille" dont le contenu affiche est generique et
   * identique quelle que soit l'URL (ex. fiche d'offre expiree/introuvable) --
   * pose `noindex, follow` au lieu de laisser la page indexable. Par defaut
   * false (page indexable normalement).
   */
  noindex?: boolean;
  /** Site de l'adresse canonique. Par defaut JobRadar. */
  site?: Brand;
};

export function usePageMeta({ title, description, path, image, noindex = false, site = "jobradar" }: PageMetaOptions) {
  useEffect(() => {
    const fullTitle = `${title} | ${SITE_NAME}`;
    const url = `${siteUrl(site)}${path}`;

    document.title = fullTitle;
    setMetaTag("name", "description", description);
    setMetaTag("name", "robots", noindex ? "noindex, follow" : "index, follow");
    setCanonical(url);
    setMetaTag("property", "og:title", fullTitle);
    setMetaTag("property", "og:description", description);
    setMetaTag("property", "og:url", url);
    setMetaTag("property", "og:type", "website");
    setMetaTag("property", "og:site_name", SITE_NAME);
    const imageUrl = image ? (image.startsWith("http") ? image : `${SITE_URL}${image}`) : DEFAULT_IMAGE;
    setMetaTag("property", "og:image", imageUrl);
    setMetaTag("name", "twitter:image", imageUrl);
    setMetaTag("name", "twitter:card", "summary_large_image");
    setMetaTag("name", "twitter:title", fullTitle);
    setMetaTag("name", "twitter:description", description);

    return () => {
      // On quitte la page : on remet les valeurs par defaut plutot que de laisser
      // trainer un titre/description qui ne correspond plus a la page affichee
      // (utile pendant la transition avant que la page suivante pose les siennes).
      document.title = DEFAULT_TITLE;
      setMetaTag("name", "description", DEFAULT_DESCRIPTION);
      setMetaTag("name", "robots", "index, follow");
    };
  }, [title, description, path, image, noindex, site]);
}
