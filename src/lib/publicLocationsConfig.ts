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

export function getPublicLocationConfig(slug: string): PublicLocationConfig | undefined {
  return PUBLIC_LOCATIONS.find((l) => l.slug === slug);
}
