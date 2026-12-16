// Les produits de Global Dreams & Co. présentés sur chaque site de la famille
// (demande du 16/12/2026 : que les visiteurs de JobRadar découvrent Facturion,
// et l'inverse). Une carte par produit en ligne, entièrement cliquable.
//
// Nexora s'ajoute après le 19/12/2026, CapCarrière à son lancement de janvier.
// Chaque lien sortant porte des paramètres utm (source = jobradar) pour voir
// au bilan quel site envoie des visiteurs vers quel autre.

export type GlobalDreamsProductId = "jobradar" | "facturion";

export type GlobalDreamsProduct = {
  id: GlobalDreamsProductId;
  name: string;
  /** Logo officiel, copié depuis le site du produit (la CSP n'autorise que nos propres images). */
  logo: string;
  /** Une phrase : ce que fait le produit, et pour qui. */
  pitch: string;
  url: string;
};

export const GLOBAL_DREAMS_NAME = "Global Dreams & Co.";

export const GLOBAL_DREAMS_PRODUCTS: GlobalDreamsProduct[] = [
  {
    id: "jobradar",
    name: "JobRadar",
    logo: "/global-dreams/jobradar.png",
    pitch: "Des offres d'emploi de plusieurs pays chaque matin, et Ama pour t'aider à postuler.",
    url: "https://jobradar.go4jobapp.com/",
  },
  {
    id: "facturion",
    name: "Facturion",
    logo: "/global-dreams/facturion.png",
    pitch: "Tes factures, tes reçus et l'argent que tes clients te doivent, depuis ton téléphone.",
    url: "https://facturion.app/",
  },
];

/** Lien vers un autre produit, marqué pour le bilan (utm_content = endroit de la page). */
export function globalDreamsLink(product: GlobalDreamsProduct, place: string, path = ""): string {
  const url = new URL(path || "/", product.url);
  url.searchParams.set("utm_source", "jobradar");
  url.searchParams.set("utm_medium", "referral");
  url.searchParams.set("utm_campaign", "global-dreams");
  url.searchParams.set("utm_content", place);
  return url.toString();
}
