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
  // Bourses d'Etat ouvertes aux candidats d'Afrique francophone
  {
    id: "daad-afrique",
    nom: "Bourses DAAD In-Country/In-Region pour l'Afrique subsaharienne",
    organisme: "Office allemand d'échanges universitaires (DAAD)",
    type: "bourse",
    destination: "Afrique subsaharienne",
    url: "https://www2.daad.de/deutschland/stipendium/datenbank/en/21148-scholarship-database/?detail=10000486",
  },
  {
    id: "fulbright",
    nom: "Programme Fulbright pour étudiants étrangers",
    organisme: "Département d'État des États-Unis",
    type: "bourse",
    destination: "États-Unis",
    url: "https://foreign.fulbrightonline.org/about/foreign-student-program/",
  },
  {
    id: "australia-awards-africa",
    nom: "Australia Awards Africa",
    organisme: "Gouvernement australien (DFAT)",
    type: "bourse",
    destination: "Australie",
    url: "https://www.dfat.gov.au/geo/africa-middle-east/development-assistance-in-sub-saharan-africa/australia-awards-africa",
  },
  {
    id: "mext-ci",
    nom: "Bourses du gouvernement du Japon (MEXT)",
    organisme: "Ambassade du Japon en Côte d'Ivoire",
    type: "bourse",
    destination: "Japon",
    url: "https://www.ci.emb-japan.go.jp/itpr_fr/culture.html",
    liste: true,
    consigne: "Garde seulement les appels à candidatures aux bourses du gouvernement du Japon (MEXT).",
  },
  {
    id: "stipendium-hungaricum",
    nom: "Bourses Stipendium Hungaricum",
    organisme: "Gouvernement de Hongrie (Tempus Public Foundation)",
    type: "bourse",
    destination: "Hongrie",
    url: "https://stipendiumhungaricum.hu/news/",
    secours: ["https://stipendiumhungaricum.hu/"],
    liste: true,
    consigne: "Garde seulement l'ouverture des candidatures aux bourses Stipendium Hungaricum, pas les autres actualités.",
    aVerifier: "le site Stipendium Hungaricum ne répond pas à la lecture depuis notre serveur (deux essais)",
  },
  {
    id: "pcbf-canada",
    nom: "Programme canadien de bourses de la Francophonie",
    organisme: "Gouvernement du Canada",
    type: "bourse",
    destination: "Canada",
    url: "https://www.international.gc.ca/world-monde/study_work_travel-etude_travail_voyage/cfsp-pcbf.aspx?lang=fra",
  },
  {
    id: "ares-belgique",
    nom: "Bourses de formation de l'ARES",
    organisme: "Académie de recherche et d'enseignement supérieur (Belgique)",
    type: "bourse",
    destination: "Belgique",
    url: "https://ares-ac.be/fr/bourses",
    liste: true,
    consigne: "Garde les appels à candidatures aux bourses de formation ou de stage ouverts aux candidats des pays partenaires.",
  },
  {
    id: "gks-coree",
    nom: "Bourses Global Korea Scholarship",
    organisme: "Gouvernement de Corée du Sud (NIIED)",
    type: "bourse",
    destination: "Corée du Sud",
    url: "https://www.studyinkorea.go.kr/ko/plan/scholarship.do",
  },
  {
    id: "roumanie-mae",
    nom: "Bourses du ministère roumain des Affaires étrangères",
    organisme: "Gouvernement de Roumanie",
    type: "bourse",
    destination: "Roumanie",
    url: "https://studyinromania.gov.ro/mfa_2026-2027",
    secours: ["https://studyinromania.gov.ro/"],
  },
  {
    id: "amci-maroc",
    nom: "Bourses du Royaume du Maroc (AMCI)",
    organisme: "Agence marocaine de coopération internationale",
    type: "bourse",
    destination: "Maroc",
    url: "https://www.amci.ma/cooperation-academique",
  },
  // Concours de la fonction publique d'autres pays francophones d'Afrique
  {
    id: "infas-concours",
    nom: "Concours d'entrée à l'INFAS",
    organisme: "Institut national de formation des agents de santé (Côte d'Ivoire)",
    type: "concours_ci",
    destination: "Côte d'Ivoire",
    url: "https://infas.ci/fr/actualites",
    liste: true,
    consigne: "Garde seulement l'ouverture des concours et des préinscriptions, pas les résultats.",
  },
  {
    id: "cameroun-minfopra",
    nom: "Concours administratifs du Cameroun",
    organisme: "Ministère de la Fonction publique et de la Réforme administrative (Cameroun)",
    type: "concours_afrique",
    destination: "Cameroun",
    url: "https://www.minfopra.gov.cm/index.php/fr/ouverture-des-concours",
    liste: true,
    consigne: "Garde seulement les communiqués d'ouverture de concours, pas les résultats.",
  },
  {
    id: "mali-cncfp",
    nom: "Concours directs de la fonction publique du Mali",
    organisme: "Centre national des concours de la fonction publique (Mali)",
    type: "concours_afrique",
    destination: "Mali",
    url: "https://cncfp.gouv.ml/communiques/",
    liste: true,
    consigne: "Garde seulement les communiqués d'ouverture de concours, pas les résultats.",
  },
  {
    id: "benin-concours",
    nom: "Concours de recrutement au Bénin",
    organisme: "Gouvernement du Bénin",
    type: "concours_afrique",
    destination: "Bénin",
    url: "https://www.gouv.bj/tag/concours/",
    liste: true,
    consigne: "Garde seulement l'ouverture des concours et des inscriptions, pas les listes d'admis.",
  },
  {
    id: "guinee-mmafp",
    nom: "Concours de la fonction publique de Guinée",
    organisme: "Ministère de la Fonction publique (Guinée)",
    type: "concours_afrique",
    destination: "Guinée",
    url: "https://mmafp.gov.gn/category/concours/",
    liste: true,
    consigne: "Garde seulement l'ouverture des concours et des inscriptions, pas les résultats.",
    aVerifier: "le site du ministère guinéen de la Fonction publique ne répond pas à la lecture depuis notre serveur (deux essais)",
  },
  {
    id: "niger-mfpte",
    nom: "Recrutements de la fonction publique du Niger",
    organisme: "Ministère de la Fonction publique (Niger)",
    type: "concours_afrique",
    destination: "Niger",
    url: "https://mfpte.gouv.ne/recrutements/",
    liste: true,
    consigne: "Garde seulement les avis d'ouverture de concours ou de recrutement, pas les résultats.",
  },
  {
    id: "ensea-concours",
    nom: "Concours d'entrée à l'ENSEA",
    organisme: "École nationale supérieure de statistique et d'économie appliquée (Abidjan)",
    type: "concours_ci",
    destination: "Côte d'Ivoire",
    url: "https://ensea.ed.ci/actualite/",
    liste: true,
    consigne: "Garde seulement l'ouverture des concours d'entrée et des inscriptions, pas les résultats.",
  },
  {
    id: "mesrs-ci-concours",
    nom: "Concours des grandes écoles publiques (Enseignement supérieur)",
    organisme: "Ministère de l'Enseignement supérieur et de la Recherche scientifique (Côte d'Ivoire)",
    type: "concours_ci",
    destination: "Côte d'Ivoire",
    url: "https://www.enseignement.gouv.ci/actualites/actualites-1",
    liste: true,
    consigne: "La page mélange toutes les actualités du ministère : garde seulement les annonces d'ouverture d'un concours d'entrée ou de recrutement (ENS, grandes écoles, bourses de l'État), pas les résultats ni les autres nouvelles.",
  },
  {
    id: "gendarmerie-senegal",
    nom: "Concours de la Gendarmerie nationale du Sénégal",
    organisme: "Gendarmerie nationale (Sénégal)",
    type: "concours_afrique",
    destination: "Sénégal",
    url: "https://www.gendarmerie.sn/voirtouslesactu1.php",
    liste: true,
    consigne: "La page mélange toutes les actualités de la gendarmerie : garde seulement les annonces d'ouverture d'un concours, pas les autres nouvelles.",
  },
  {
    id: "sidwaya-concours",
    nom: "Concours au Burkina Faso",
    organisme: "Sidwaya (quotidien d'État du Burkina Faso)",
    type: "concours_afrique",
    destination: "Burkina Faso",
    url: "https://www.sidwaya.info/bftagues/concours/",
    liste: true,
    consigne: "Garde seulement les annonces d'ouverture d'un concours ou d'une inscription, pas les résultats ni le déroulement des épreuves.",
  },
];
