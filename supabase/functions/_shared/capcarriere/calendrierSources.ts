// Sources officielles du calendrier des concours et des bourses CapCarriere.
//
// Une source est la page officielle d'un programme ou la liste des communiques
// d'un organisme public. La collecte lit la page et en tire les dates : rien
// n'est saisi a la main, et une date qui n'est pas ecrite sur la page n'est
// jamais affichee comme certaine (voir calendrier.ts).
//
// Fichier sans import Deno : il sert aussi au site et aux tests sous Node.

export type CcCalType = "concours_ci" | "bourse" | "fellowship" | "jeunes_pro";

export type CcCalSource = {
  id: string;
  nom: string;
  organisme: string;
  type: CcCalType;
  /** Ou se passe le programme. */
  destination: string;
  /** Adresse officielle lue par la collecte. */
  url: string;
  /** Page qui liste plusieurs concours ou communiques (et non un seul programme). */
  liste?: boolean;
};

export const CC_CAL_TYPES: Record<CcCalType, string> = {
  concours_ci: "Concours en Côte d'Ivoire",
  bourse: "Bourse d'études",
  fellowship: "Programme de leadership",
  jeunes_pro: "Programme jeunes professionnels",
};

export const CC_CAL_SOURCES: CcCalSource[] = [
  // Concours de la fonction publique ivoirienne
  {
    id: "mfp-communiques",
    nom: "Concours administratifs de la fonction publique",
    organisme: "Ministère de la Fonction publique de Côte d'Ivoire",
    type: "concours_ci",
    destination: "Côte d'Ivoire",
    url: "https://fonctionpublique.gouv.ci/index.php/front-page/navigator/archives/_communique",
    liste: true,
  },
  {
    id: "ena-communiques",
    nom: "Concours d'entrée à l'ENA",
    organisme: "École nationale d'administration de Côte d'Ivoire",
    type: "concours_ci",
    destination: "Côte d'Ivoire",
    url: "https://www.ena.ci/?men=communique",
    liste: true,
  },
  {
    id: "aip-concours",
    nom: "Annonces de concours",
    organisme: "Agence ivoirienne de presse (agence officielle)",
    type: "concours_ci",
    destination: "Côte d'Ivoire",
    url: "https://www.aip.ci/?s=concours",
    liste: true,
  },
  // Bourses d'etudes
  {
    id: "chevening",
    nom: "Bourses Chevening",
    organisme: "Gouvernement du Royaume-Uni",
    type: "bourse",
    destination: "Royaume-Uni",
    url: "https://www.chevening.org/apply/application-timeline",
  },
  {
    id: "eiffel",
    nom: "Bourses d'excellence Eiffel",
    organisme: "Campus France, ministère français de l'Europe et des Affaires étrangères",
    type: "bourse",
    destination: "France",
    url: "https://www.campusfrance.org/en/the-france-excellence-eiffel-scholarship-program",
  },
  {
    id: "suisse-excellence",
    nom: "Bourses d'excellence de la Confédération suisse",
    organisme: "Secrétariat d'État à la formation, à la recherche et à l'innovation (Suisse)",
    type: "bourse",
    destination: "Suisse",
    url: "https://www.sbfi.admin.ch/fr/bourses-dexcellence-de-la-confederation-suisse",
  },
  {
    id: "turkiye-burslari",
    nom: "Bourses Türkiye Bursları",
    organisme: "Gouvernement de Turquie",
    type: "bourse",
    destination: "Turquie",
    url: "https://www.turkiyeburslari.gov.tr/calendar",
  },
  {
    id: "erasmus-mundus",
    nom: "Masters conjoints Erasmus Mundus",
    organisme: "Commission européenne",
    type: "bourse",
    destination: "Union européenne",
    url: "https://erasmus-plus.ec.europa.eu/opportunities/individuals/students/erasmus-mundus-joint-masters",
  },
  // Programmes de leadership
  {
    id: "mandela-washington",
    nom: "Mandela Washington Fellowship",
    organisme: "Département d'État des États-Unis",
    type: "fellowship",
    destination: "États-Unis",
    url: "https://www.mandelawashingtonfellowship.org/apply",
  },
  // Programmes jeunes professionnels
  {
    id: "banque-mondiale-ypp",
    nom: "Young Professionals Program",
    organisme: "Groupe de la Banque mondiale",
    type: "jeunes_pro",
    destination: "Washington ou bureaux du Groupe",
    url: "https://www.worldbank.org/ext/en/careers/talent-programs/young-professionals-program",
  },
  {
    id: "bad-ypp",
    nom: "Programme jeunes professionnels",
    organisme: "Banque africaine de développement",
    type: "jeunes_pro",
    destination: "Abidjan et bureaux régionaux",
    url: "https://www.afdb.org/en/node/13665",
  },
];
