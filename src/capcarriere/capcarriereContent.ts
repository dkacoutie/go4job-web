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

export type CcOfferCode = "relecture" | "dossier" | "entretien";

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

export const CC_OFFERS: Record<CcOfferCode, CcOffer> = {
  relecture: {
    code: "relecture",
    name: "Relecture de CV",
    path: "/relecture-cv",
    xof: 5000,
    eur: 15,
    eurChargedXof: eurToXof(15),
    delay: "sous 48 heures",
    cardDelay: "Livré sous 48 heures.",
    summary:
      "Une personne lit votre CV en entier et vous renvoie les corrections à faire, avec des exemples de phrases.",
    whatsappText: "Bonjour CapCarrière, je voudrais faire relire mon CV.",
  },
  dossier: {
    code: "dossier",
    name: "Dossier de candidature complet",
    path: "/dossier-complet",
    xof: 15000,
    eur: 39,
    eurChargedXof: eurToXof(39),
    delay: "en 3 jours ouvrés",
    cardDelay: "Livré en 3 jours ouvrés.",
    summary:
      "Votre CV mis au format du pays ou de l'organisation visés, une lettre et votre profil LinkedIn, alignés sur une offre précise et relus par une personne.",
    whatsappText: "Bonjour CapCarrière, je voudrais un dossier de candidature complet pour une offre.",
  },
  entretien: {
    code: "entretien",
    name: "Entraînement à l'entretien",
    path: "/entretien",
    xof: 7500,
    eur: 19,
    eurChargedXof: eurToXof(19),
    delay: "retour écrit sous 48 heures",
    cardDelay: "Retour écrit sous 48 heures après vos réponses.",
    summary:
      "Des questions adaptées au poste, vos réponses en messages vocaux sur WhatsApp, puis un retour écrit sur chacune.",
    whatsappText: "Bonjour CapCarrière, je voudrais m'entraîner pour un entretien.",
  },
};

export const CC_OFFER_LIST: CcOffer[] = [CC_OFFERS.relecture, CC_OFFERS.dossier, CC_OFFERS.entretien];

/** « 15 000 FCFA », pour la zone franc CFA. */
export function ccPriceXof(offer: CcOffer): string {
  return formatXof(offer.xof);
}

/** « 39 € », pour les candidats hors zone franc CFA. */
export function ccPriceEur(offer: CcOffer): string {
  return `${offer.eur} €`;
}

/** « 25 600 FCFA », le montant reellement debite pour le prix en euros. */
export function ccPriceEurChargedXof(offer: CcOffer): string {
  return formatXof(offer.eurChargedXof);
}

export function ccOfferWhatsappLink(code: CcOfferCode): string {
  return whatsappLink(CC_OFFERS[code].whatsappText);
}

export function ccReviewWhatsappLink(): string {
  return ccOfferWhatsappLink("relecture");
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
