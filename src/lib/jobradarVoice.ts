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

// Prix des services, en francs CFA. Proposition issue de l'audit du 11/12/2026,
// a confirmer par le porteur du projet avant la mise en ligne.
export const PRICES = {
  cvReview: "5 000 FCFA",
  featuredOffer: "10 000 FCFA",
  featuredPack: "40 000 FCFA",
} as const;

/** Villes proposees en raccourci dans la recherche. */
export const CI_CITY_CHIPS = ["Abidjan", "Bouaké", "Yamoussoukro", "San-Pédro", "Korhogo"] as const;

/** Recherches courantes proposees en raccourci. */
export const POPULAR_SEARCHES = ["Stage", "Comptable", "Commercial", "Chauffeur", "Informatique", "Banque"] as const;
