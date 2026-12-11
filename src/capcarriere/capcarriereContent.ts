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

// Grille du 11/12/2026, version 3 (proposee, a valider) : une formule 30 jours
// ou l'IA travaille sans limite de nombre (dossiers, lettres, entrainements a
// l'entretien), et ou seule la relecture par une personne est comptee, pour
// proteger le temps humain. A cote, un dossier relu a l'unite pour ceux qui
// n'ont qu'une offre en vue. Aucune formule ne se renouvelle seule.
export const CC_LIMITS = {
  /** Relectures par une personne comprises dans la formule d'un mois. */
  humanReviews: 2,
  /** Prix d'une relecture humaine en plus, en FCFA. */
  extraReviewXof: 2500,
  /** Garde-fou contre les abus (robots, comptes partages), par jour. */
  dossiersPerDay: 10,
  entretiensPerDay: 3,
} as const;

export const CC_OFFERS: Record<CcOfferCode, CcOffer> = {
  formule: {
    code: "formule",
    name: "Formule 30 jours, candidatures illimitées",
    path: "/formule-30-jours",
    xof: 9900,
    eur: 15,
    eurChargedXof: eurToXof(15),
    delay: "en quelques minutes pour chaque dossier préparé par l'outil",
    cardDelay: "Valable 30 jours, sans renouvellement automatique.",
    summary: `Autant de dossiers que vous voulez, au format du pays et pour chaque offre, des entraînements à l'entretien sans limite de nombre, et ${CC_LIMITS.humanReviews} dossiers relus par une personne.`,
    whatsappText: "Bonjour CapCarrière, je voudrais la formule 30 jours.",
  },
  dossier: {
    code: "dossier",
    name: "Dossier relu pour une offre",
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
  entretien: {
    code: "entretien",
    name: "Entraînement à l'entretien",
    path: "/entretien",
    // Compris dans la formule, plus vendu seul : le prix affiche est celui de la formule.
    xof: 9900,
    eur: 15,
    eurChargedXof: eurToXof(15),
    delay: "dès que vous avez répondu",
    cardDelay: "Compris dans la formule 30 jours.",
    summary:
      "Des questions préparées pour le poste, vos réponses à voix haute, puis un retour écrit sur chacune.",
    whatsappText: "Bonjour CapCarrière, je voudrais m'entraîner pour un entretien.",
  },
};

export type CcDuration = {
  months: 1 | 3 | 6 | 12;
  label: string;
  xof: number;
  eur: number;
  eurChargedXof: number;
  /** Relectures par une personne sur toute la duree. */
  humanReviews: number;
  /** Avantages en plus, qui ne demandent pas de temps humain en plus. */
  perks: string[];
  /** Affichee sur le site ? La formule 12 mois reste en reserve. */
  shown: boolean;
};

function duration(
  months: CcDuration["months"],
  label: string,
  xof: number,
  eur: number,
  humanReviews: number,
  perks: string[],
  shown = true,
): CcDuration {
  return { months, label, xof, eur, eurChargedXof: eurToXof(eur), humanReviews, perks, shown };
}

// Plus la duree est longue, plus le mois coute moins cher, et plus il y a de
// relectures humaines. Les bonus choisis ne prennent pas de temps en plus.
export const CC_DURATIONS: CcDuration[] = [
  duration(1, "1 mois", 9900, 15, 2, []),
  duration(3, "3 mois", 24900, 38, 7, ["Votre profil LinkedIn relu par une personne"]),
  duration(6, "6 mois", 44900, 69, 14, [
    "Votre profil LinkedIn relu par une personne",
    "Une pause d'un mois possible, si vous partez ou décrochez un entretien long",
  ]),
  duration(
    12,
    "12 mois",
    79900,
    119,
    30,
    [
      "Votre profil LinkedIn relu par une personne",
      "Deux pauses d'un mois possibles",
    ],
    false,
  ),
];

export const CC_SHOWN_DURATIONS: CcDuration[] = CC_DURATIONS.filter((d) => d.shown);

/** « 8 300 FCFA par mois » : prix mensuel moyen, arrondi a la centaine. */
export function ccMonthlyXof(d: CcDuration): string {
  return `${formatXof(Math.round(d.xof / d.months / 100) * 100)} par mois`;
}

/** Economie par rapport au meme nombre de mois pris un par un, en pourcentage. */
export function ccSavingPct(d: CcDuration): number {
  const base = CC_DURATIONS[0].xof * d.months;
  return Math.round(((base - d.xof) / base) * 100);
}

export function ccDurationXof(d: CcDuration): string {
  return formatXof(d.xof);
}

export function ccDurationWhatsappLink(d: CcDuration): string {
  return whatsappLink(`Bonjour CapCarrière, je voudrais la formule ${d.label}.`);
}

/** Offres vendues, dans l'ordre d'affichage. L'entretien est compris dans la formule. */
export const CC_OFFER_LIST: CcOffer[] = [CC_OFFERS.formule, CC_OFFERS.dossier];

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
