// Fiches pays et organisations de l'outil CapCarriere.
//
// Chaque fiche dit comment un recruteur de ce pays ou de cette organisation
// lit un dossier. Les regles viennent du cahier docs/capcarriere/cahier-ia.md
// et doivent etre confirmees sur la source officielle avant l'ouverture
// (champ `verifiedOn` vide tant que ce n'est pas fait).
//
// Fichier sans import Deno : il sert aussi au site et aux tests sous Node.

export type CcTargetCode =
  | "france"
  | "belgique"
  | "suisse"
  | "canada"
  | "quebec"
  | "europass"
  | "onu"
  | "ong"
  | "afrique_ouest"
  | "anglophone"
  | "etudes_france"
  | "etudes_canada"
  | "etudes_belgique";

export type CcTarget = {
  code: CcTargetCode;
  label: string;
  /** Langue du dossier. "offre" = celle de l'offre. */
  language: "fr" | "en" | "offre";
  /** Nombre de pages vise pour le CV, au plus. */
  maxPages: number;
  /** Retirer photo, age, date de naissance, etat civil, nationalite ? */
  personalData: "retirer" | "facultatif" | "attendu";
  /** Rubriques que le CV doit contenir, dans cet ordre. */
  sections: string[];
  /** Regles d'ecriture du CV, une par ligne, donnees telles quelles a l'IA. */
  cvRules: string[];
  /** Regles de la lettre. */
  letterRules: string[];
  /** Pieces a joindre que le candidat doit reunir lui-meme. */
  attachments: string[];
  /** Ce que l'entretien attend en general. */
  interviewStyle: string;
  /** Date de verification sur la source officielle (AAAA-MM-JJ), vide sinon. */
  verifiedOn: string;
  /** Pays des etudes, pour adapter les consignes. */
  etudesPays?: "France" | "Canada" | "Belgique";
  /**
   * Candidature a une formation (procedure Etudes en France) et non a un emploi :
   * l'« offre » est la formation visee, le lecteur est le responsable
   * pedagogique, puis le conseiller qui mene l'entretien.
   */
  etudes?: boolean;
};

const CHRONO = "Expériences de la plus récente à la plus ancienne.";
const NO_FAKE =
  "Chaque fait (poste, employeur, date, diplôme, chiffre, langue, certification) doit venir des informations du candidat.";

export const CC_TARGETS: Record<CcTargetCode, CcTarget> = {
  france: {
    code: "france",
    label: "France",
    language: "fr",
    maxPages: 1,
    personalData: "retirer",
    sections: ["Titre", "Profil", "Expérience professionnelle", "Formation", "Compétences", "Langues"],
    cvRules: [
      "Une page. Deux pages seulement au-delà de dix ans d'expérience.",
      "En haut, l'intitulé du poste visé, repris de l'offre quand il correspond au parcours.",
      CHRONO,
      "Chaque poste : intitulé, employeur, ville, mois et année de début et de fin, puis deux à quatre réalisations concrètes.",
      "Pas de photo, d'âge ni de situation familiale.",
      "Langues avec le niveau du cadre européen (A1 à C2) quand le candidat le donne.",
      "Diplôme obtenu hors de France : garder l'intitulé d'origine, ajouter l'équivalence seulement si le candidat la donne.",
    ],
    letterRules: [
      "Une page au plus, trois ou quatre paragraphes.",
      "Ouverture liée au poste, deux preuves tirées du parcours, ce que le candidat apporte, demande d'entretien.",
      "Formule de politesse complète à la fin.",
    ],
    attachments: [],
    interviewStyle: "Entretien de motivation et de compétences, souvent en deux temps (RH puis manager).",
    verifiedOn: "",
  },
  belgique: {
    code: "belgique",
    label: "Belgique",
    language: "fr",
    maxPages: 2,
    personalData: "facultatif",
    sections: ["Titre", "Profil", "Expérience professionnelle", "Formation", "Langues", "Compétences"],
    cvRules: [
      "Une à deux pages.",
      CHRONO,
      "Les langues comptent beaucoup : niveau précis pour le français, le néerlandais et l'anglais quand le candidat les donne.",
      "Photo et date de naissance facultatives : ne les ajouter que si le candidat le demande.",
    ],
    letterRules: [
      "Une page au plus.",
      "Ton courtois et direct, formule de politesse complète.",
    ],
    attachments: [],
    interviewStyle: "Entretien de compétences, parfois tests écrits ou de langue.",
    verifiedOn: "",
  },
  suisse: {
    code: "suisse",
    label: "Suisse",
    language: "offre",
    maxPages: 2,
    personalData: "attendu",
    sections: ["Coordonnées", "Profil", "Expérience professionnelle", "Formation", "Compétences", "Langues", "Références"],
    cvRules: [
      "Deux pages.",
      CHRONO,
      "Nationalité et type de permis de travail indiqués si le candidat les donne.",
      "Photo courante : le signaler au candidat, ne pas l'inventer.",
      "Mention « Références sur demande » quand le candidat n'en donne pas.",
    ],
    letterRules: [
      "Une page, ton sobre et précis.",
      "Rappeler le permis de travail ou la disponibilité si le candidat les donne.",
    ],
    attachments: ["Certificats de travail des employeurs précédents", "Copies des diplômes"],
    interviewStyle: "Entretien structuré, attention à la précision et à la ponctualité, références souvent appelées.",
    verifiedOn: "",
  },
  canada: {
    code: "canada",
    label: "Canada (hors Québec)",
    language: "en",
    maxPages: 2,
    personalData: "retirer",
    sections: ["Header", "Summary", "Professional Experience", "Education", "Skills", "Languages"],
    cvRules: [
      "Two pages at most.",
      "Never add a photo, age, date of birth, marital status or nationality.",
      "Reverse chronological order.",
      "Each job: title, employer, city, month and year, then three to five bullet points starting with an action verb, with results the candidate gave.",
      "Mention work authorization (work permit, permanent residence) only if the candidate gives it.",
      "End with « References available upon request ».",
    ],
    letterRules: [
      "One page, direct tone, three or four short paragraphs.",
      "Open with the role and why the candidate fits, close with a clear request for an interview.",
    ],
    attachments: [],
    interviewStyle: "Behavioural interview: « Tell me about a time when... », answers expected in STAR form.",
    verifiedOn: "",
  },
  quebec: {
    code: "quebec",
    label: "Québec",
    language: "fr",
    maxPages: 2,
    personalData: "retirer",
    sections: ["Titre", "Profil", "Expérience professionnelle", "Formation", "Compétences", "Langues"],
    cvRules: [
      "Deux pages au plus, en français.",
      "Jamais de photo, d'âge, de date de naissance, d'état civil ni de nationalité.",
      CHRONO,
      "Réalisations courtes qui commencent par un verbe d'action, avec les résultats donnés par le candidat.",
      "Statut de travail (permis, résidence permanente) seulement si le candidat le donne.",
      "Finir par « Références disponibles sur demande ».",
    ],
    letterRules: [
      "Une page, ton direct, formule de politesse courte.",
    ],
    attachments: [],
    interviewStyle: "Entretien comportemental, réponses attendues avec des exemples précis (méthode STAR).",
    verifiedOn: "",
  },
  europass: {
    code: "europass",
    label: "Format Europass (Union européenne)",
    language: "offre",
    maxPages: 3,
    personalData: "facultatif",
    sections: ["Informations personnelles", "Expérience professionnelle", "Éducation et formation", "Compétences linguistiques", "Compétences numériques", "Autres compétences"],
    cvRules: [
      "Suivre les rubriques Europass dans cet ordre.",
      "Langues avec la grille d'auto-évaluation européenne (compréhension, expression orale, écrit) quand le candidat la donne.",
      CHRONO,
    ],
    letterRules: ["Une page, ton formel."],
    attachments: [],
    interviewStyle: "Entretien structuré, souvent devant un panel.",
    verifiedOn: "",
  },
  onu: {
    code: "onu",
    label: "Nations unies",
    language: "offre",
    maxPages: 3,
    personalData: "attendu",
    sections: ["Profil", "Expérience professionnelle", "Formation", "Langues", "Compétences"],
    cvRules: [
      "La candidature se fait par formulaire en ligne : préparer le texte de chaque rubrique, poste par poste.",
      "Pour chaque poste : fonctions, responsabilités et résultats, avec des exemples précis.",
      "Relier l'expérience aux compétences demandées dans l'offre, avec les mots de l'offre.",
      "Langues officielles des Nations unies avec le niveau donné par le candidat.",
    ],
    letterRules: [
      "Souvent remplacée par des questions dans le formulaire : y répondre une par une.",
      "Si une lettre est demandée : une page, liée au mandat de l'organisation et au poste.",
    ],
    attachments: ["Copies des diplômes", "Attestations de travail si demandées"],
    interviewStyle: "Entretien par compétences devant un panel, réponses attendues en méthode STAR.",
    verifiedOn: "",
  },
  ong: {
    code: "ong",
    label: "ONG internationale",
    language: "offre",
    maxPages: 3,
    personalData: "facultatif",
    sections: ["Profil", "Expérience professionnelle", "Formation", "Compétences", "Langues"],
    cvRules: [
      "Deux à trois pages acceptées.",
      CHRONO,
      "Mettre en avant le terrain, les bailleurs connus, la gestion de projet, les langues et la mobilité, seulement si le candidat les donne.",
    ],
    letterRules: [
      "Une page, liée à la mission de l'ONG et au contexte du poste.",
    ],
    attachments: [],
    interviewStyle: "Entretien de compétences, mises en situation sur le terrain, parfois test écrit.",
    verifiedOn: "",
  },
  afrique_ouest: {
    code: "afrique_ouest",
    label: "Afrique de l'Ouest (secteur privé et concours)",
    language: "fr",
    maxPages: 2,
    personalData: "facultatif",
    sections: ["Titre", "Profil", "Expérience professionnelle", "Formation", "Compétences", "Langues"],
    cvRules: [
      "Une à deux pages.",
      "Diplômes et établissements bien visibles.",
      CHRONO,
      "Photo et état civil au choix du candidat : ne rien ajouter qu'il n'a pas donné.",
      "Pour un concours : lister dans les points à vérifier les pièces demandées par l'avis de concours, sans jamais les fabriquer.",
    ],
    letterRules: [
      "Une page, ton respectueux, formule de politesse complète.",
      "Pour un concours : demande adressée à l'autorité indiquée dans l'avis.",
    ],
    attachments: [],
    interviewStyle: "Entretien de motivation, parfois oral devant un jury pour les concours.",
    verifiedOn: "",
  },
  anglophone: {
    code: "anglophone",
    label: "Pays anglophone, bourse ou fellowship",
    language: "en",
    maxPages: 2,
    personalData: "retirer",
    sections: ["Header", "Summary", "Experience", "Education", "Skills", "Languages"],
    cvRules: [
      "One to two pages, no photo, no age.",
      "Reverse chronological order, bullet points starting with an action verb.",
      "For a scholarship or fellowship, answer each selection criterion of the call.",
    ],
    letterRules: [
      "Cover letter or statement of purpose that follows the criteria of the call point by point.",
      "Respect the word limit of the call strictly.",
    ],
    attachments: [],
    interviewStyle: "Behavioural or motivation interview, often a panel for scholarships.",
    verifiedOn: "",
  },
  etudes_france: {
    code: "etudes_france",
    label: "Études en France (candidature à une formation)",
    language: "fr",
    maxPages: 1,
    personalData: "retirer",
    sections: ["Titre", "Profil", "Formation", "Expérience et stages", "Compétences", "Langues"],
    cvRules: [
      "Une page.",
      "En haut, la formation visée en France, par exemple « Candidat au Master 1 Économie du développement ».",
      "La formation passe avant l'expérience : diplômes du plus récent au plus ancien, avec la mention, la moyenne ou le rang seulement si le candidat les donne.",
      "Stages, emplois, bénévolat et projets d'école : intitulé, structure, ville, dates, puis une ou deux réalisations concrètes.",
      "Niveau de français : résultat du TCF, du DELF ou du DALF seulement si le candidat le donne, sinon « langue d'enseignement » quand c'est vrai.",
      "Pas de photo, d'âge ni de situation familiale.",
      "Diplôme obtenu hors de France : garder l'intitulé d'origine, sans inventer d'équivalence.",
    ],
    letterRules: [
      "Texte de motivation propre à cette formation et à cet établissement : jamais le même texte pour deux vœux.",
      "Environ 1 500 caractères, ou moins si le candidat donne une limite plus courte. Pas d'en-tête, pas de date, pas de formule d'appel.",
      "Dire pourquoi cette formation (son contenu, ses cours, ses débouchés, ce que dit sa présentation), en quoi le parcours y prépare, et ce que le candidat veut faire après.",
      "Relier la formation au projet professionnel et, si le candidat le donne, à un retour ou à un métier dans son pays.",
      "Employer l'intitulé exact de la formation et le nom exact de l'établissement.",
      "Formule de politesse courte à la fin seulement si le candidat dit que la plateforme demande une lettre classique.",
    ],
    attachments: [
      "Relevés de notes et diplômes demandés par la procédure",
      "Attestation de niveau de français (TCF, DELF ou DALF) si elle est demandée",
      "Justificatifs prévus par la procédure de votre pays",
    ],
    interviewStyle:
      "Entretien pédagogique d'environ 20 minutes avec un conseiller : parcours, choix et cohérence des formations, projet d'études et projet professionnel, connaissance des établissements et de la ville, organisation du séjour et financement, solution prévue en cas de refus.",
    verifiedOn: "",
    etudes: true,
    etudesPays: "France",
  },
  etudes_canada: {
    code: "etudes_canada",
    label: "Études au Canada (demande d'admission)",
    language: "fr",
    maxPages: 1,
    personalData: "retirer",
    sections: ["Titre", "Profil", "Formation", "Expérience et stages", "Compétences", "Langues"],
    cvRules: [
      "Une page.",
      "En haut, le programme visé, avec son nom exact.",
      "La formation passe avant l'expérience : diplômes du plus récent au plus ancien, avec la moyenne ou la mention seulement si le candidat les donne.",
      "Stages, emplois, bénévolat et projets d'école : intitulé, structure, ville, dates, puis une ou deux réalisations concrètes.",
      "Langues : résultat d'un test seulement si le candidat le donne.",
      "Jamais de photo, d'âge, de date de naissance, d'état civil ni de nationalité.",
      "Diplôme obtenu hors du Canada : garder l'intitulé d'origine, sans inventer d'équivalence.",
    ],
    letterRules: [
      "Lettre d'intention propre à ce programme et à cet établissement : jamais le même texte pour deux demandes.",
      "Une page au plus, ou moins si le candidat donne une limite plus courte. Pas d'en-tête ni de date.",
      "Dire pourquoi ce programme (son contenu, ses cours, ce que dit sa présentation), en quoi le parcours y prépare, et ce que le candidat veut faire après.",
      "Pour une maîtrise avec recherche : le sujet qui intéresse le candidat, seulement s'il le donne.",
      "Employer le nom exact du programme et de l'établissement.",
      "Ne rien écrire sur le permis d'études, le certificat du Québec ou l'immigration.",
    ],
    attachments: ["Relevés de notes et diplômes demandés par l'établissement", "Preuve de langue si le programme la demande"],
    interviewStyle:
      "La plupart des programmes décident sur dossier. Quand un échange a lieu, un professeur ou un responsable du programme interroge sur le parcours, le choix du programme, les intérêts et le projet après le diplôme.",
    verifiedOn: "",
    etudes: true,
    etudesPays: "Canada",
  },
  etudes_belgique: {
    code: "etudes_belgique",
    label: "Études en Belgique francophone (demande d'admission)",
    language: "fr",
    maxPages: 1,
    personalData: "retirer",
    sections: ["Titre", "Profil", "Formation", "Expérience et stages", "Compétences", "Langues"],
    cvRules: [
      "Une page.",
      "En haut, la formation visée, avec son nom exact.",
      "La formation passe avant l'expérience : diplômes du plus récent au plus ancien, avec la moyenne ou la mention seulement si le candidat les donne.",
      "Stages, emplois, bénévolat et projets d'école : intitulé, structure, ville, dates, puis une ou deux réalisations concrètes.",
      "Langues avec le niveau du cadre européen (A1 à C2) seulement si le candidat le donne.",
      "Pas de photo, d'âge ni de situation familiale.",
      "Diplôme obtenu hors de Belgique : garder l'intitulé d'origine. Ne jamais écrire qu'une équivalence est obtenue si le candidat ne le dit pas.",
    ],
    letterRules: [
      "Lettre de motivation propre à cette formation et à cet établissement : jamais le même texte pour deux demandes.",
      "Une page au plus, ou moins si le candidat donne une limite plus courte. Pas d'en-tête ni de date.",
      "Dire pourquoi cette formation (son contenu, ses cours, ce que dit sa présentation), en quoi le parcours y prépare, et ce que le candidat veut faire après.",
      "Employer l'intitulé exact de la formation et le nom exact de l'établissement.",
      "Formule de politesse courte à la fin.",
    ],
    attachments: ["Relevés de notes et diplômes de toutes les années", "Équivalence du bac pour entrer en première année, si l'établissement la demande"],
    interviewStyle:
      "La plupart des établissements décident sur dossier. Quand un échange a lieu, on interroge sur le parcours, le choix de la formation, l'organisation des études et le projet professionnel.",
    verifiedOn: "",
    etudes: true,
    etudesPays: "Belgique",
  },
};

export const CC_TARGET_LIST: CcTarget[] = Object.values(CC_TARGETS);

export const CC_COMMON_RULES: string[] = [
  NO_FAKE,
  "Reformuler et réorganiser, oui. Ajouter un fait, jamais.",
  "Reprendre les mots-clés de l'offre tels qu'ils sont écrits, seulement quand ils décrivent un fait vrai du parcours.",
  "Écrire un sigle une fois en entier.",
  "Une seule colonne, titres de rubrique classiques, même format de date partout (mois en lettres et année).",
  "Pas de barres ni d'étoiles de niveau de compétence.",
  "Accorder selon le genre que le candidat indique. S'il ne l'indique pas, choisir des tournures neutres (« J'ai mené », pas « Motivé »).",
  "Pas de tiret cadratin, pas de formule creuse (dynamique, motivé, rigoureux en série).",
];

export function ccTarget(code: string): CcTarget | null {
  return (CC_TARGETS as Record<string, CcTarget>)[code] ?? null;
}
