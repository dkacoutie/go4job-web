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

// Grille du 12/12/2026, version 5 (proposee, le prix final reste le choix de
// Dieudonne a la mise en ligne). Decision de Dieudonne : aucune relecture par
// une personne, jamais. L'IA prepare le dossier comme un recruteur
// experimente, aux normes du pays et des logiciels de tri (ATS), et le
// candidat relit lui-meme avant d'envoyer. Une formule a la semaine, au mois
// ou sur 3 mois, et un dossier a l'unite pour ceux qui n'ont qu'une offre en
// vue. Aucune formule ne se renouvelle seule.
// Seul ce qui est construit est promis : pas de calendrier des concours, pas
// de reecriture LinkedIn, pas de pause, tant que ces outils n'existent pas.
export const CC_LIMITS = {
  /** Limites de la formule, par semaine (lundi a dimanche, heure d'Abidjan). */
  dossiersPerWeek: 10,
  entretiensPerWeek: 10,
} as const;

export const CC_OFFERS: Record<CcOfferCode, CcOffer> = {
  formule: {
    code: "formule",
    name: "Formule CapCarrière",
    path: "/formule-30-jours",
    // Prix affiche pour la formule : celui du mois.
    xof: 4900,
    eur: 9,
    eurChargedXof: eurToXof(9),
    delay: "en quelques minutes pour chaque dossier",
    cardDelay: "À la semaine, au mois ou sur 3 mois, sans renouvellement automatique.",
    summary:
      "Jusqu'à 10 dossiers par semaine, au format du pays et pour chaque offre, avec une note de lecture par les logiciels de tri, et jusqu'à 10 entraînements à l'entretien par semaine.",
    whatsappText: "Bonjour CapCarrière, je voudrais la formule.",
  },
  dossier: {
    code: "dossier",
    name: "Dossier pour une offre",
    path: "/dossier-complet",
    xof: 1000,
    eur: 2,
    eurChargedXof: eurToXof(2),
    delay: "en quelques minutes",
    cardDelay: "Prêt en quelques minutes.",
    summary:
      "Votre CV mis au format du pays ou de l'organisation visés et une lettre écrite pour l'offre, avec la liste des points à vérifier avant l'envoi.",
    whatsappText: "Bonjour CapCarrière, je voudrais un dossier de candidature pour une offre.",
  },
  entretien: {
    code: "entretien",
    name: "Entraînement à l'entretien",
    path: "/entretien",
    // Compris dans la formule, plus vendu seul : le prix affiche est celui de la formule.
    xof: 4900,
    eur: 9,
    eurChargedXof: eurToXof(9),
    delay: "dès que vous avez répondu",
    cardDelay: "Compris dans la formule CapCarrière.",
    summary:
      "Des questions préparées pour le poste, vos réponses à voix haute, puis un retour écrit sur chacune. Vos notes sont gardées et les questions ratées reviennent à la séance suivante.",
    whatsappText: "Bonjour CapCarrière, je voudrais m'entraîner pour un entretien.",
  },
};

export type CcDurationCode = "semaine" | "mois" | "trimestre";

export type CcDuration = {
  code: CcDurationCode;
  label: string;
  days: number;
  /** Nombre de mois, pour le prix mensuel moyen (0 pour la semaine). */
  months: number;
  xof: number;
  eur: number;
  eurChargedXof: number;
  /** Phrase sous le prix. */
  note: string;
  /** Affichee sur le site ? */
  shown: boolean;
};

function duration(
  code: CcDurationCode,
  label: string,
  days: number,
  months: number,
  xof: number,
  eur: number,
  note: string,
  shown = true,
): CcDuration {
  return { code, label, days, months, xof, eur, eurChargedXof: eurToXof(eur), note, shown };
}

export const CC_DURATIONS: CcDuration[] = [
  duration("semaine", "1 semaine", 7, 0, 1500, 3, "Pour une offre à rendre vite, ou pour essayer."),
  duration("mois", "1 mois", 30, 1, 4900, 9, "Pour une recherche active."),
  duration("trimestre", "3 mois", 90, 3, 12900, 22, ""),
];

export const CC_SHOWN_DURATIONS: CcDuration[] = CC_DURATIONS.filter((d) => d.shown);

/** « 4 300 FCFA par mois » : prix mensuel moyen, arrondi a la centaine. */
export function ccMonthlyXof(d: CcDuration): string {
  return `${formatXof(Math.round(d.xof / Math.max(d.months, 1) / 100) * 100)} par mois`;
}

/** Economie par rapport au meme nombre de mois pris un par un, en pourcentage. */
export function ccSavingPct(d: CcDuration): number {
  const mois = CC_DURATIONS.find((x) => x.code === "mois")!;
  if (d.months <= 1) return 0;
  const base = mois.xof * d.months;
  return Math.round(((base - d.xof) / base) * 100);
}

/** Phrase sous le prix d'une duree. */
export function ccDurationNote(d: CcDuration): string {
  if (d.note) return d.note;
  return `Soit ${ccMonthlyXof(d)}, ${ccSavingPct(d)} % de moins qu'au mois.`;
}

export function ccDurationXof(d: CcDuration): string {
  return formatXof(d.xof);
}

export function ccDurationWhatsappLink(d: CcDuration): string {
  return whatsappLink(`Bonjour CapCarrière, je voudrais la formule ${d.label}.`);
}

/** Offres vendues, dans l'ordre d'affichage. L'entretien est compris dans la formule. */
export const CC_OFFER_LIST: CcOffer[] = [CC_OFFERS.formule, CC_OFFERS.dossier];

/** « 4 900 FCFA », pour la zone franc CFA. */
export function ccPriceXof(offer: CcOffer): string {
  return formatXof(offer.xof);
}

/** « 9 € », pour les candidats hors zone franc CFA. */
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
