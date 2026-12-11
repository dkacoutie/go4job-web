// Textes, prix et liens communs du site CapCarriere (capcarriere.go4jobapp.com).
//
// CapCarriere est l'offre premium au-dessus de JobRadar : les candidatures a
// gros enjeu (poste a l'etranger, ONG ou organisation internationale,
// concours, bourse, reconversion). JobRadar reste l'entree gratuite.
//
// Prix : un prix en FCFA pour la zone franc CFA, un prix en euros pour
// l'etranger. Le paiement se fait toujours en FCFA (Paystack) ; le montant
// FCFA du prix en euros est calcule sur la parite fixe 1 EUR = 655,957 FCFA,
// puis arrondi a la centaine.
import { whatsappLink } from "../lib/jobradarVoice";
import { jobradarHref } from "../lib/brand";

export type CcOfferCode = "entretien" | "dossier" | "formule";

export type CcOffer = {
  code: CcOfferCode;
  name: string;
  /** Page du site CapCarriere qui detaille l'offre. */
  path: string;
  xof: number;
  eur: number;
  /** Montant facture en FCFA pour le prix en euros. */
  eurChargedXof: number;
  /** Delai annonce au client, a valider avant la mise en ligne. */
  delay: string;
  /** Phrase courte affichée sur la carte de l'offre. */
  cardDelay: string;
  summary: string;
  whatsappText: string;
};

const XOF_PER_EUR = 655.957;

function eurToXof(eur: number): number {
  return Math.round((eur * XOF_PER_EUR) / 100) * 100;
}

function formatXof(amount: number): string {
  const digits = String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${digits} FCFA`;
}

// Grille du 11/12/2026 (proposee, a valider) : une petite entree a l'unite,
// un dossier pour une offre, et une formule 30 jours qui regroupe tout avec
// des limites, pour garder le temps de relecture humaine sous controle.
// Aucune formule ne se renouvelle seule : le candidat repaie s'il veut continuer.
export const CC_LIMITS = {
  formuleDossiers: 3,
  formuleEntretiens: 5,
} as const;

export const CC_OFFERS: Record<CcOfferCode, CcOffer> = {
  entretien: {
    code: "entretien",
    name: "Entraînement à l'entretien",
    path: "/entretien",
    xof: 2500,
    eur: 5,
    eurChargedXof: eurToXof(5),
    delay: "sous 24 heures",
    cardDelay: "Retour écrit sous 24 heures après vos réponses.",
    summary:
      "Huit questions préparées pour le poste, vos réponses en messages vocaux sur WhatsApp, puis un retour écrit sur chacune.",
    whatsappText: "Bonjour CapCarrière, je voudrais m'entraîner pour un entretien.",
  },
  dossier: {
    code: "dossier",
    name: "Dossier pour une offre",
    path: "/dossier-complet",
    xof: 6900,
    eur: 12,
    eurChargedXof: eurToXof(12),
    delay: "sous 48 heures",
    cardDelay: "Livré sous 48 heures.",
    summary:
      "Votre CV mis au format du pays ou de l'organisation visés et une lettre écrite pour l'offre, relus par une personne avant l'envoi.",
    whatsappText: "Bonjour CapCarrière, je voudrais un dossier de candidature pour une offre.",
  },
  formule: {
    code: "formule",
    name: "Formule 30 jours",
    path: "/formule-30-jours",
    xof: 12900,
    eur: 22,
    eurChargedXof: eurToXof(22),
    delay: "sous 48 heures pour chaque dossier",
    cardDelay: "Valable 30 jours, sans renouvellement automatique.",
    summary: `Jusqu'à ${CC_LIMITS.formuleDossiers} dossiers pour ${CC_LIMITS.formuleDossiers} offres, votre profil LinkedIn revu et ${CC_LIMITS.formuleEntretiens} entraînements à l'entretien.`,
    whatsappText: "Bonjour CapCarrière, je voudrais la formule 30 jours.",
  },
};

export const CC_OFFER_LIST: CcOffer[] = [CC_OFFERS.entretien, CC_OFFERS.dossier, CC_OFFERS.formule];

/** « 6 900 FCFA », pour la zone franc CFA. */
export function ccPriceXof(offer: CcOffer): string {
  return formatXof(offer.xof);
}

/** « 12 € », pour les candidats hors zone franc CFA. */
export function ccPriceEur(offer: CcOffer): string {
  return `${offer.eur} €`;
}

/** « 7 900 FCFA », le montant reellement debite pour le prix en euros. */
export function ccPriceEurChargedXof(offer: CcOffer): string {
  return formatXof(offer.eurChargedXof);
}

export function ccOfferWhatsappLink(code: CcOfferCode): string {
  return whatsappLink(CC_OFFERS[code].whatsappText);
}

export function ccQuestionWhatsappLink(): string {
  return whatsappLink("Bonjour CapCarrière, j'ai une question.");
}

export const CC_LINKS = {
  offers: jobradarHref("/offres"),
  blog: jobradarHref("/conseils-carriere"),
  readyApplication: jobradarHref("/services#candidature-prete"),
  pass: jobradarHref("/pass"),
} as const;

export const CC_TRUST_LINE =
  "CapCarrière ne vous demandera jamais d'argent pour obtenir un emploi. Nos services portent sur votre dossier, jamais sur une embauche promise.";

export const CC_PAYMENT_LINE =
  "Vous payez par Mobile Money ou par carte bancaire, avant le début du travail. Depuis l'étranger, votre banque convertit le montant en francs CFA.";
