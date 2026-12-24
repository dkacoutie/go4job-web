// JR-0135 : configuration des pages publiques pays/ville (SEO local).
// Périmètre limité aux marchés où JR-0134 a confirmé un volume réel suffisant
// (Côte d'Ivoire + France) — Sénégal, Cameroun, Belgique, Suisse volontairement
// exclus pour l'instant (tagging pays/ville trop faible ou stock trop mince).

export type PublicLocationConfig = {
  slug: string;
  /** Libellés exacts de jobs.country à filtrer (le champ n'est pas normalisé). */
  countries: string[];
  /** Motif ILIKE sur jobs.location, ou null pour une page pays (pas de filtre ville). */
  locationPattern: string | null;
  h1: string;
  /** Description utilisée avant que le compte réel d'offres soit connu (fallback). */
  introFallback: string;
  metaTitle: string;
  breadcrumbLabel: string;
  /** Texte propre à la page, affiché sous la liste des offres (SEO local, 17/12/2026). */
  about?: { heading: string; paragraphs: string[] };
  /**
   * Page métier ou télétravail (24/12/2026) : les offres viennent de la
   * recherche publique (mot + code pays de publicCountries.ts) au lieu du
   * filtre par lieu. `keyword` préremplit l'alerte.
   */
  search?: { query: string; country: string; keyword: string };
};

export const PUBLIC_LOCATIONS: PublicLocationConfig[] = [
  {
    slug: "cote-divoire",
    // JR-SEO-audit-20260812 : jobs.country contient au moins 3 variantes distinctes
    // pour la Côte d'Ivoire ("CI" x1397, "Cote d'Ivoire" sans accent x354, "Côte
    // d'Ivoire" avec accent x5 — vérifié par requête SQL le 12/08/2026). Le filtre
    // exact (j.country = any(p_countries)) dans jobradar_public_jobs_by_location
    // ignorait la variante sans accent : ~20% des offres actives de Côte d'Ivoire
    // étaient invisibles sur cette page et sur /offres/abidjan, /offres/bouake,
    // /offres/yamoussoukro (mêmes countries).
    countries: ["CI", "Côte d'Ivoire", "Cote d'Ivoire"],
    locationPattern: null,
    h1: "Offres d'emploi en Côte d'Ivoire",
    introFallback:
      "Un aperçu des offres suivies par JobRadar en Côte d'Ivoire, à Abidjan et dans les autres villes du pays.",
    metaTitle: "Offres d'emploi en Côte d'Ivoire",
    breadcrumbLabel: "Côte d'Ivoire",
    about: {
      heading: "Chercher un emploi en Côte d'Ivoire avec JobRadar",
      paragraphs: [
        "JobRadar rassemble les offres publiées sur les sites d'emploi et celles des recruteurs inscrits. Elles viennent de tout le pays : Abidjan, Yamoussoukro, Bouaké, San-Pédro, Korhogo et d'autres villes.",
        "Une offre sérieuse ne demande jamais d'argent pour un entretien ou une embauche. Si un « recruteur » te réclame des frais, ne paie pas et signale l'annonce.",
      ],
    },
  },
  {
    slug: "abidjan",
    countries: ["CI", "Côte d'Ivoire", "Cote d'Ivoire"],
    locationPattern: "%abidjan%",
    h1: "Offres d'emploi à Abidjan",
    introFallback: "Un aperçu des offres suivies par JobRadar à Abidjan, tous quartiers confondus.",
    metaTitle: "Offres d'emploi à Abidjan",
    breadcrumbLabel: "Abidjan",
    about: {
      heading: "Trouver un emploi à Abidjan",
      paragraphs: [
        "Abidjan accueille les sièges des banques, des opérateurs télécoms, des entreprises liées au port et de nombreuses PME. Une grande partie des offres d'emploi du pays y est publiée.",
        "Les offres partent vite. Crée une alerte pour recevoir chaque matin les nouvelles annonces de ton métier, et prépare un CV à jour avant de postuler.",
      ],
    },
  },
  {
    slug: "bouake",
    countries: ["CI", "Côte d'Ivoire", "Cote d'Ivoire"],
    locationPattern: "%bouak%",
    h1: "Offres d'emploi à Bouaké",
    introFallback: "Un aperçu des offres suivies par JobRadar à Bouaké.",
    metaTitle: "Offres d'emploi à Bouaké",
    breadcrumbLabel: "Bouaké",
    about: {
      heading: "Trouver un emploi à Bouaké",
      paragraphs: [
        "Bouaké compte moins d'offres en ligne qu'Abidjan, et beaucoup de postes y circulent encore par le bouche-à-oreille.",
        "Pour ne rien manquer, élargis ta recherche à toute la Côte d'Ivoire et crée une alerte : certaines offres basées à Bouaké sont publiées sous la mention « Côte d'Ivoire » sans ville.",
      ],
    },
  },
  {
    slug: "yamoussoukro",
    countries: ["CI", "Côte d'Ivoire", "Cote d'Ivoire"],
    locationPattern: "%yamoussoukro%",
    h1: "Offres d'emploi à Yamoussoukro",
    introFallback: "Un aperçu des offres suivies par JobRadar à Yamoussoukro.",
    metaTitle: "Offres d'emploi à Yamoussoukro",
    breadcrumbLabel: "Yamoussoukro",
    about: {
      heading: "Trouver un emploi à Yamoussoukro",
      paragraphs: [
        "La capitale politique accueille des administrations, des établissements d'enseignement et des entreprises de services. Les offres en ligne y restent moins nombreuses qu'à Abidjan, d'où l'intérêt de suivre aussi la page Côte d'Ivoire.",
        "Chaque offre se lit en entier sans compte. Avant de postuler, vérifie la date de publication et le contact indiqué par l'entreprise.",
      ],
    },
  },
  {
    slug: "france",
    countries: ["France"],
    locationPattern: null,
    h1: "Offres d'emploi en France",
    introFallback: "Un aperçu des offres suivies par JobRadar en France, à Paris, Lyon, Toulouse et ailleurs.",
    metaTitle: "Offres d'emploi en France",
    breadcrumbLabel: "France",
    about: {
      heading: "Chercher un emploi en France",
      paragraphs: [
        "JobRadar suit chaque jour des milliers d'offres publiées en France, à Paris, Lyon, Toulouse, Nantes, Lille, Bordeaux, Marseille et ailleurs. Les annonces restent en ligne tant qu'elles sont actives chez leur source.",
        "Si tu vis hors de France, lis bien l'offre : certaines exigent d'être déjà autorisé à travailler en France. Les démarches de visa et de titre de séjour sont décrites sur le site officiel France-Visas.",
      ],
    },
  },
  {
    slug: "paris",
    countries: ["France"],
    locationPattern: "%paris%",
    h1: "Offres d'emploi à Paris",
    introFallback: "Un aperçu des offres suivies par JobRadar à Paris et en Île-de-France.",
    metaTitle: "Offres d'emploi à Paris",
    breadcrumbLabel: "Paris",
    about: {
      heading: "Trouver un emploi à Paris",
      paragraphs: [
        "Paris et l'Île-de-France publient le plus grand nombre d'offres suivies par JobRadar en France, dans le conseil, la finance, le numérique, la santé et le commerce.",
        "Les recruteurs parisiens reçoivent beaucoup de candidatures. Un CV adapté à chaque offre, avec les mots-clés de l'annonce, passe mieux les logiciels de tri.",
      ],
    },
  },
  {
    slug: "lyon",
    countries: ["France"],
    locationPattern: "%lyon%",
    h1: "Offres d'emploi à Lyon",
    introFallback: "Un aperçu des offres suivies par JobRadar à Lyon et dans la région Auvergne-Rhône-Alpes.",
    metaTitle: "Offres d'emploi à Lyon",
    breadcrumbLabel: "Lyon",
    about: {
      heading: "Trouver un emploi à Lyon",
      paragraphs: [
        "Lyon est le deuxième grand bassin d'emploi suivi par JobRadar en France, avec l'industrie, la santé, la logistique et le numérique.",
        "Beaucoup d'offres lyonnaises concernent aussi la métropole et la région. Crée une alerte pour être prévenu chaque matin des nouvelles annonces.",
      ],
    },
  },
  {
    slug: "toulouse",
    countries: ["France"],
    locationPattern: "%toulouse%",
    h1: "Offres d'emploi à Toulouse",
    introFallback: "Un aperçu des offres suivies par JobRadar à Toulouse et en Haute-Garonne.",
    metaTitle: "Offres d'emploi à Toulouse",
    breadcrumbLabel: "Toulouse",
    about: {
      heading: "Trouver un emploi à Toulouse",
      paragraphs: [
        "Toulouse publie de nombreuses offres dans l'aéronautique, le spatial, l'ingénierie et les services informatiques, ainsi que dans le commerce et la santé.",
        "Les postes d'ingénieur et de technicien demandent souvent une expérience précise. Lis bien les compétences demandées avant de postuler.",
      ],
    },
  },
  {
    slug: "nantes",
    countries: ["France"],
    locationPattern: "%nantes%",
    h1: "Offres d'emploi à Nantes",
    introFallback: "Un aperçu des offres suivies par JobRadar à Nantes et en Loire-Atlantique.",
    metaTitle: "Offres d'emploi à Nantes",
    breadcrumbLabel: "Nantes",
    about: {
      heading: "Trouver un emploi à Nantes",
      paragraphs: [
        "Nantes et sa métropole publient chaque jour de nombreuses offres suivies par JobRadar, dans l'industrie, le numérique, la santé et les services.",
        "Crée une alerte pour recevoir chaque matin les nouvelles offres nantaises de ton métier, sans avoir à revenir sur le site.",
      ],
    },
  },
  {
    slug: "lille",
    countries: ["France"],
    locationPattern: "%lille%",
    h1: "Offres d'emploi à Lille",
    introFallback: "Un aperçu des offres suivies par JobRadar à Lille et dans la métropole lilloise.",
    metaTitle: "Offres d'emploi à Lille",
    breadcrumbLabel: "Lille",
    about: {
      heading: "Trouver un emploi à Lille",
      paragraphs: [
        "La métropole lilloise réunit des sièges de la grande distribution, des entreprises de logistique et du numérique. JobRadar y suit de nombreuses offres actives.",
        "Certaines annonces concernent aussi Roubaix, Tourcoing ou Villeneuve-d'Ascq. Lis bien le lieu de travail indiqué dans l'offre.",
      ],
    },
  },
  {
    slug: "bordeaux",
    countries: ["France"],
    locationPattern: "%bordeaux%",
    h1: "Offres d'emploi à Bordeaux",
    introFallback: "Un aperçu des offres suivies par JobRadar à Bordeaux et en Gironde.",
    metaTitle: "Offres d'emploi à Bordeaux",
    breadcrumbLabel: "Bordeaux",
    about: {
      heading: "Trouver un emploi à Bordeaux",
      paragraphs: [
        "Bordeaux publie des offres dans le numérique, l'aéronautique, le commerce, la santé et la filière du vin.",
        "Chaque offre se lit en entier, gratuitement et sans compte. Pour gagner du temps, crée une alerte sur ton métier.",
      ],
    },
  },
  {
    slug: "marseille",
    countries: ["France"],
    locationPattern: "%marseille%",
    h1: "Offres d'emploi à Marseille",
    introFallback: "Un aperçu des offres suivies par JobRadar à Marseille et dans les Bouches-du-Rhône.",
    metaTitle: "Offres d'emploi à Marseille",
    breadcrumbLabel: "Marseille",
    about: {
      heading: "Trouver un emploi à Marseille",
      paragraphs: [
        "Marseille offre des postes dans la logistique et le transport maritime, la santé, le commerce et les services.",
        "Les offres de la ville portent parfois sur Aix-en-Provence ou les communes voisines. Vérifie le lieu de travail avant de postuler.",
      ],
    },
  },
];

const CI_LABELS = ["CI", "Côte d'Ivoire", "Cote d'Ivoire"];

// Pages métier et télétravail (24/12/2026). Une fiche d'offre vit quelques
// jours : Google a rarement le temps de la classer avant son retrait. Ces pages
// gardent la même adresse toute l'année, avec les offres du jour.
// Règles pour en ajouter une : au moins 20 offres ouvertes le jour de l'ajout,
// un texte écrit pour elle seule, aucun chiffre qui vieillit. Sous
// MIN_JOBS_TO_INDEX offres, la page se retire seule de Google (noindex).
export const MIN_JOBS_TO_INDEX = 8;

export const PUBLIC_JOB_HUBS: PublicLocationConfig[] = [
  {
    slug: "stage-cote-divoire",
    countries: CI_LABELS,
    locationPattern: null,
    search: { query: "stage", country: "CI", keyword: "Stage" },
    h1: "Offres de stage en Côte d'Ivoire",
    introFallback:
      "Stages de validation, de qualification et stages pré-emploi ouverts en Côte d'Ivoire, avec la source et la date de chaque annonce.",
    metaTitle: "Offres de stage en Côte d'Ivoire",
    breadcrumbLabel: "Stage",
    about: {
      heading: "Trouver un stage en Côte d'Ivoire",
      paragraphs: [
        "Les annonces distinguent le stage de validation, demandé par ton école pour le diplôme, le stage de qualification et le stage pré-emploi, qui peut déboucher sur un contrat. Vérifie lequel est proposé avant d'écrire : l'entreprise te demandera souvent une lettre de ton établissement pour le premier.",
        "Tu n'as pas encore d'expérience ? Mets tes projets d'école, tes activités associatives et les logiciels que tu sais utiliser. Indique aussi tes dates de disponibilité dès la première ligne de ton message.",
        "Un stage sérieux ne se paie pas. Si on te réclame des frais de dossier ou de formation, arrête là et signale l'annonce.",
      ],
    },
  },
  {
    slug: "commercial-cote-divoire",
    countries: CI_LABELS,
    locationPattern: null,
    search: { query: "commercial", country: "CI", keyword: "Commercial" },
    h1: "Offres d'emploi commercial en Côte d'Ivoire",
    introFallback:
      "Commercial terrain, attaché commercial, technico-commercial, responsable commercial : les postes ouverts en Côte d'Ivoire.",
    metaTitle: "Emploi commercial en Côte d'Ivoire : offres du jour",
    breadcrumbLabel: "Commercial",
    about: {
      heading: "Postuler à un poste de commercial",
      paragraphs: [
        "Sous le même mot, les annonces cachent des métiers différents : vente en boutique, terrain avec moto, comptes d'entreprises, ou technico-commercial dans la fibre, l'énergie et le bâtiment. Lis d'abord les missions, le titre ne suffit pas.",
        "Regarde la rémunération de près. Certains postes combinent un fixe et des commissions : demande le montant du fixe, le calcul des commissions et qui paie le transport avant de signer.",
        "Dans ta candidature, un chiffre vaut mieux qu'un adjectif : nombre de clients suivis, ventes du mois, zone couverte.",
      ],
    },
  },
  {
    slug: "comptable-cote-divoire",
    countries: CI_LABELS,
    locationPattern: null,
    search: { query: "comptable", country: "CI", keyword: "Comptable" },
    h1: "Offres d'emploi comptable en Côte d'Ivoire",
    introFallback:
      "Assistant comptable, comptable confirmé, chef comptable, responsable administratif et financier : les postes ouverts en Côte d'Ivoire.",
    metaTitle: "Emploi comptable en Côte d'Ivoire : offres du jour",
    breadcrumbLabel: "Comptable",
    about: {
      heading: "Postuler à un poste de comptable",
      paragraphs: [
        "Les offres vont du stage d'aide-comptable au poste de chef comptable. La plupart des annonces citent un logiciel de comptabilité, et près d'une sur trois le SYSCOHADA : si tu les maîtrises, écris-le en haut de ton CV avec le nom exact du logiciel.",
        "Précise ce que tu as déjà fait seul : saisie, rapprochements bancaires, déclarations fiscales et sociales, états financiers de fin d'exercice. C'est ce qui sépare un profil junior d'un profil confirmé.",
      ],
    },
  },
  {
    slug: "assistant-administratif-cote-divoire",
    countries: CI_LABELS,
    locationPattern: null,
    search: { query: "assistante", country: "CI", keyword: "Assistante" },
    h1: "Offres d'emploi assistant et assistante en Côte d'Ivoire",
    introFallback:
      "Assistante de direction, assistant administratif, assistante commerciale, assistant RH : les postes ouverts en Côte d'Ivoire.",
    metaTitle: "Emploi assistante et assistant administratif en Côte d'Ivoire",
    breadcrumbLabel: "Assistant(e)",
    about: {
      heading: "Postuler à un poste d'assistant ou d'assistante",
      paragraphs: [
        "Assistante de direction, administrative, commerciale ou ressources humaines : chaque version demande des réflexes différents. Reprends dans ton CV le titre exact de l'annonce, puis les tâches que tu as déjà tenues (courrier, agenda, facturation, accueil, classement).",
        "Word et Excel reviennent dans une annonce sur deux, l'anglais dans quelques-unes. Donne ton vrai niveau : un recruteur peut te faire passer un test rapide à l'entretien.",
      ],
    },
  },
  {
    slug: "chauffeur-cote-divoire",
    countries: CI_LABELS,
    locationPattern: null,
    search: { query: "chauffeur", country: "CI", keyword: "Chauffeur" },
    h1: "Offres d'emploi chauffeur en Côte d'Ivoire",
    introFallback:
      "Chauffeur personnel, livreur, coursier à moto, poids lourd : les postes ouverts en Côte d'Ivoire.",
    metaTitle: "Emploi chauffeur en Côte d'Ivoire : offres du jour",
    breadcrumbLabel: "Chauffeur",
    about: {
      heading: "Postuler à un poste de chauffeur",
      paragraphs: [
        "L'annonce précise le plus souvent la catégorie de permis et le type de véhicule : voiture de direction, moto de livraison, camion, engin avec grue. Mets ces deux informations en premier dans ton message, avec ton nombre d'années de conduite.",
        "Prépare les copies qu'on te demandera : permis en cours de validité, pièce d'identité et certificats de travail. Envoie-les à l'employeur identifié, jamais à un inconnu sur WhatsApp qui ne donne pas le nom de l'entreprise.",
      ],
    },
  },
  {
    slug: "technicien-cote-divoire",
    countries: CI_LABELS,
    locationPattern: null,
    search: { query: "technicien", country: "CI", keyword: "Technicien" },
    h1: "Offres d'emploi technicien en Côte d'Ivoire",
    introFallback:
      "Électromécanique, froid, solaire, bâtiment, fibre, maintenance : les postes de technicien ouverts en Côte d'Ivoire.",
    metaTitle: "Emploi technicien en Côte d'Ivoire : offres du jour",
    breadcrumbLabel: "Technicien",
    about: {
      heading: "Postuler à un poste de technicien",
      paragraphs: [
        "Froid, énergie solaire, électromécanique, bâtiment, fibre optique, matériel biomédical : les offres sont très spécialisées. Cherche ton domaine précis, puis cite les machines et les marques sur lesquelles tu as travaillé.",
        "Une partie des postes se trouve hors d'Abidjan, sur des sites industriels ou chez des clients. Vérifie le lieu, les astreintes et la prise en charge des déplacements.",
      ],
    },
  },
  {
    slug: "ingenieur-cote-divoire",
    countries: CI_LABELS,
    locationPattern: null,
    search: { query: "ingenieur", country: "CI", keyword: "Ingénieur" },
    h1: "Offres d'emploi ingénieur en Côte d'Ivoire",
    introFallback:
      "Génie civil, énergie, production, automatisme, réseaux : les postes d'ingénieur ouverts en Côte d'Ivoire.",
    metaTitle: "Emploi ingénieur en Côte d'Ivoire : offres du jour",
    breadcrumbLabel: "Ingénieur",
    about: {
      heading: "Postuler à un poste d'ingénieur",
      paragraphs: [
        "Le génie civil, l'énergie solaire, l'agro-industrie et l'automatisme reviennent souvent dans les annonces. Certaines sont publiées par un cabinet pour un client dont le nom n'apparaît pas : demande-le avant l'entretien.",
        "Présente deux ou trois projets avec leur budget, leur durée et ton rôle exact. Pour un groupe international, prépare aussi un CV en anglais.",
      ],
    },
  },
  {
    slug: "informatique-cote-divoire",
    countries: CI_LABELS,
    locationPattern: null,
    search: { query: "informatique", country: "CI", keyword: "Informatique" },
    h1: "Offres d'emploi informatique en Côte d'Ivoire",
    introFallback:
      "Support, réseaux, développement web et mobile, gestion de projet : les postes informatiques ouverts en Côte d'Ivoire.",
    metaTitle: "Emploi informatique en Côte d'Ivoire : offres du jour",
    breadcrumbLabel: "Informatique",
    about: {
      heading: "Postuler à un poste en informatique",
      paragraphs: [
        "Dans une petite structure, un « informaticien » assure souvent le dépannage, le réseau et le site à la fois. Dans un grand groupe, le poste est spécialisé. L'annonce te dit dans quel cas tu es, adapte ton CV en conséquence.",
        "Ajoute un lien vers ce que tu as construit : dépôt de code, site en ligne, captures d'une application. Si tu es à l'aise en anglais, regarde aussi les offres en télétravail.",
      ],
    },
  },
  {
    slug: "teletravail",
    countries: ["REMOTE"],
    locationPattern: null,
    search: { query: "", country: "REMOTE", keyword: "" },
    h1: "Offres d'emploi en télétravail",
    introFallback:
      "Des postes à distance proposés par des entreprises de plusieurs pays, avec la source et la date de chaque annonce.",
    metaTitle: "Offres d'emploi en télétravail, dans plusieurs pays",
    breadcrumbLabel: "Télétravail",
    about: {
      heading: "Travailler à distance depuis ton pays",
      paragraphs: [
        "La plupart de ces annonces sont écrites en anglais et viennent d'entreprises étrangères : support client, vente, informatique, formation, marketing. Si l'annonce est en anglais, réponds en anglais, avec un CV d'une ou deux pages.",
        "« À distance » ne veut pas toujours dire « depuis n'importe où ». Certaines entreprises recrutent seulement dans leur pays ou dans un fuseau horaire. Cherche dans l'annonce les mots « location », « based in » ou « time zone » avant d'y passer une heure.",
        "Demande aussi comment tu seras payé (contrat local, prestation, plateforme de paiement) et dans quelle monnaie. Une entreprise sérieuse répond clairement et ne te fait jamais acheter ton matériel chez un fournisseur imposé.",
      ],
    },
  },
];

/** Toutes les pages de liste à adresse fixe : lieux, métiers, télétravail. */
export const PUBLIC_LISTING_PAGES: PublicLocationConfig[] = [...PUBLIC_LOCATIONS, ...PUBLIC_JOB_HUBS];

export function getPublicLocationConfig(slug: string): PublicLocationConfig | undefined {
  return PUBLIC_LISTING_PAGES.find((l) => l.slug === slug);
}

function plain(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** Page métier qui correspond à une offre (titre + pays), pour un lien interne. */
export function jobHubFor(title: string | null, country: string | null): PublicLocationConfig | null {
  const t = plain(title ?? "");
  const c = country ?? "";
  return (
    PUBLIC_JOB_HUBS.find((h) => {
      if (!h.search || !h.countries.includes(c)) return false;
      if (!h.search.query) return true;
      // « assistante » couvre « assistant », « stage » couvre « stagiaire ».
      return t.includes(plain(h.search.query).slice(0, h.slug.startsWith("stage") ? 4 : 9));
    }) ?? null
  );
}
