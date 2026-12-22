// Voix JobRadar : tout ce qui touche au ton, au guide Ama et aux contacts
// publics est regroupe ici pour pouvoir etre change en un seul endroit.
// Regles d'ecriture : docs/voix-jobradar.md.

/** Prenom de l assistante (Ama est un prenom feminin). Changer ici suffit pour le renommer partout. */
export const GUIDE_NAME = "Ama";

/** Sous-titre affiche sous le prenom : on dit clairement que c'est automatique. */
export const GUIDE_ROLE = "assistante automatique de JobRadar";

// Portrait d'Ama, image creee par IA par le porteur du projet. Ama se
// presente toujours comme assistante automatique (voir guideScript).
export const GUIDE_AVATAR_URL = "/ama/ama-avatar.webp?v=5";

/** Numero WhatsApp de JobRadar (format international sans +). */
export const WHATSAPP_PHONE = "2250151676767";

/**
 * Lien de la chaine WhatsApp JobRadar (offres du jour).
 * Chaine du compte WhatsApp Business +225 01 51 67 67 67, creee le 15/12/2026
 * (remplace l'ancienne chaine du numero perso). Si on remet null, les boutons
 * proposent d'ecrire sur WhatsApp a la place.
 */
export const WHATSAPP_CHANNEL_URL: string | null = "https://whatsapp.com/channel/0029VbEaSYe7NoZu2LgqGO3q";

export function whatsappLink(message: string): string {
  return `https://wa.me/${WHATSAPP_PHONE}?text=${encodeURIComponent(message)}`;
}

/** Lien principal "recevoir les offres sur WhatsApp". */
export function whatsappOffersLink(): string {
  return (
    WHATSAPP_CHANNEL_URL ??
    whatsappLink("Bonjour JobRadar, je veux recevoir les nouvelles offres d'emploi sur WhatsApp.")
  );
}

export const TRUST_LINE =
  "JobRadar ne te demandera jamais d'argent pour obtenir un emploi. Si quelqu'un le fait en notre nom, préviens-nous.";

// « À la une » (décision de Dieudonné du 21/12/2026) : 15 000 FCFA les 30 jours,
// 7 500 FCFA jusqu'au 31/01/2027 inclus. Le serveur (jobradar_recruteur) fixe le
// montant payé; ces textes doivent rester identiques à sa grille.
const LANCEMENT_UNE = Date.now() < Date.parse("2027-02-01T00:00:00Z");

// Prix des services, en francs CFA.
export const PRICES = {
  cvReview: "5 000 FCFA",
  featuredOffer: LANCEMENT_UNE ? "7 500 FCFA" : "15 000 FCFA",
  featuredOfferNormal: "15 000 FCFA",
  featuredLaunchActive: LANCEMENT_UNE,
  featuredLaunchEnd: "31 janvier 2027",
  featuredDays: 30,
  featuredGuaranteeViews: 100,
  featuredGuaranteeDays: 15,
  featuredPack: "40 000 FCFA",
} as const;

/** Prix « À la une » en une ligne, avec le prix de lancement s'il s'applique. */
export const FEATURED_PRICE_LINE = LANCEMENT_UNE
  ? "7 500 FCFA les 30 jours au lieu de 15 000 FCFA, jusqu'au 31 janvier 2027"
  : "15 000 FCFA les 30 jours";

/** Villes proposees en raccourci dans la recherche. */
export const CI_CITY_CHIPS = ["Abidjan", "Bouaké", "Yamoussoukro", "San-Pédro", "Korhogo"] as const;

/** Recherches courantes proposees en raccourci. */
export const POPULAR_SEARCHES = ["Stage", "Comptable", "Commercial", "Chauffeur", "Informatique", "Banque"] as const;
