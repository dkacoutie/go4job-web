// Sources officielles du calendrier des concours et des bourses CapCarriere.
//
// Une source est la page officielle d'un programme ou la liste des communiques
// d'un organisme public. La collecte lit la page et en tire les dates : rien
// n'est saisi a la main, et une date qui n'est pas ecrite sur la page n'est
// jamais affichee comme certaine (voir calendrier.ts).
//
// Fichier sans import Deno : il sert aussi au site et aux tests sous Node.

export type CcCalType = "concours_ci" | "concours_afrique" | "bourse" | "fellowship" | "jeunes_pro" | "humanitaire";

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
  /**
   * Autres adresses officielles du meme organisme, essayees dans l'ordre quand
   * la premiere a disparu (404, 410) ou ne repond pas. Jamais apres un refus
   * (403) : un site qui refuse la lecture automatique n'est pas contourne.
   */
  secours?: string[];
  /** Ce qu'il faut garder sur une page de liste qui melange plusieurs choses. */
  consigne?: string;
  /**
   * Source mise de cote : le site refuse la lecture automatique et aucune autre
   * page officielle lisible n'a ete trouvee. Elle n'est pas lue la nuit.
   */
  aVerifier?: string;
  /** Delai de lecture en secondes (20 par defaut). */
  delai?: number;
};

export const CC_CAL_TYPES: Record<CcCalType, string> = {
  concours_ci: "Concours en Côte d'Ivoire",
  concours_afrique: "Concours et stages en Afrique",
  bourse: "Bourse d'études",
  fellowship: "Programme de leadership",
  jeunes_pro: "Programme jeunes professionnels",
  humanitaire: "Humanitaire et volontariat",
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
    delai: 40,
    // Le meme resultat de recherche, en flux RSS, plus leger a charger.
    secours: ["https://www.aip.ci/?s=concours&feed=rss2"],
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
    // La page /apply n'existe que pendant la periode de candidature.
    url: "https://www.mandelawashingtonfellowship.org/apply/",
    secours: ["https://www.mandelawashingtonfellowship.org/"],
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
    id: "banque-mondiale-africa-fellowship",
    nom: "Africa Fellowship Program",
    organisme: "Groupe de la Banque mondiale",
    type: "jeunes_pro",
    destination: "Washington",
    url: "https://www.worldbank.org/en/region/afr/brief/world-bank-group-africa-fellowship-program",
  },
  {
    id: "onu-jeunes-pro",
    nom: "Programme Jeunes professionnels de l'ONU",
    organisme: "Nations Unies",
    type: "jeunes_pro",
    destination: "Nations Unies",
    url: "https://careers.un.org/ypp?language=fr",
    aVerifier: "la page officielle se charge par script et ne se lit pas sans navigateur",
  },
  {
    id: "bad-ypp",
    nom: "Programme jeunes professionnels",
    organisme: "Banque africaine de développement",
    type: "jeunes_pro",
    destination: "Abidjan et bureaux régionaux",
    url: "https://www.afdb.org/en/node/13665",
    aVerifier: "le site de la Banque africaine de développement refuse la lecture automatique (403)",
  },
  // Concours, stages et programmes en Afrique
  {
    id: "inphb-concours",
    nom: "Concours d'entrée à l'INP-HB",
    organisme: "Institut national polytechnique Félix Houphouët-Boigny",
    type: "concours_ci",
    destination: "Côte d'Ivoire",
    url: "https://inphb.edu.ci/",
    liste: true,
    consigne: "Garde seulement les concours d'entrée, préinscriptions et appels à candidatures pour une formation.",
  },
  {
    id: "bceao-recrutement",
    nom: "Concours, stages et cycle du COFEB",
    organisme: "Banque centrale des États de l'Afrique de l'Ouest (BCEAO)",
    type: "concours_afrique",
    destination: "Pays de l'UEMOA",
    url: "https://www.bceao.int/fr/content/avis-de-recrutement",
    liste: true,
    consigne: "Garde les appels à candidatures (programme de stages, cycle diplômant du COFEB, concours et avis de recrutement).",
  },
  {
    id: "ua-volontaires",
    nom: "Corps des jeunes volontaires de l'Union africaine",
    organisme: "Union africaine",
    type: "humanitaire",
    destination: "Pays de l'Union africaine",
    url: "https://go.au.int/fr/youth-volunteer-corps",
  },
  {
    id: "tef-entrepreneuriat",
    nom: "Programme d'entrepreneuriat de la Fondation Tony Elumelu",
    organisme: "Fondation Tony Elumelu",
    type: "fellowship",
    destination: "Afrique",
    url: "https://www.tonyelumelufoundation.org/teep",
  },
  {
    id: "auf-appels",
    nom: "Appels à candidatures de l'AUF",
    organisme: "Agence universitaire de la Francophonie",
    type: "bourse",
    destination: "Espace francophone",
    url: "https://appels-propositions.auf.org/",
    liste: true,
    consigne: "Garde les appels ouverts aux étudiants, doctorants, enseignants ou jeunes (bourses, mobilités, concours), pas les appels réservés aux établissements.",
  },
  // Humanitaire et volontariat
  {
    id: "vnu",
    nom: "Volontaires des Nations Unies",
    organisme: "Programme des Volontaires des Nations Unies (VNU)",
    type: "humanitaire",
    destination: "Missions dans le monde",
    url: "https://www.unv.org/become-volunteer",
    aVerifier: "le site des Volontaires des Nations Unies refuse la lecture automatique (403)",
  },
  {
    id: "france-volontaires",
    nom: "Appels de France Volontaires",
    organisme: "France Volontaires",
    type: "humanitaire",
    destination: "Missions dans le monde",
    url: "https://france-volontaires.org/categorie/actualites/",
    liste: true,
    consigne: "Garde seulement les appels à candidatures ou à manifestation d'intérêt pour des volontaires (par exemple Volontaires unis pour la Francophonie), pas les autres actualités.",
  },
  {
    id: "coordination-sud",
    nom: "Volontariats et stages de la solidarité internationale",
    organisme: "Coordination SUD",
    type: "humanitaire",
    destination: "Missions dans le monde",
    url: "https://www.coordinationsud.org/espace-emploi/",
    liste: true,
    consigne: "Garde seulement les volontariats (VSI, service civique), les stages, les bourses et les formations. Ignore les emplois en CDI ou CDD.",
  },
  {
    id: "bioforce",
    nom: "Formations humanitaires Bioforce",
    organisme: "Bioforce",
    type: "humanitaire",
    destination: "Lyon et Dakar",
    url: "https://www.bioforce.org/learn/formations-humanitaires/trouver-ma-formation/",
    liste: true,
    consigne: "Garde seulement les formations dont la page donne une date limite de candidature.",
  },
];
