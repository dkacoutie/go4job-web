// Parcours Ama : tous les messages que JobRadar envoie à ses inscrits pour
// les aider à régler leur compte, revenir et passer au pass.
// Un seul fichier pour les textes, afin de pouvoir les relire et les changer
// sans toucher à la logique d'envoi (voir ../../jobradar_parcours/index.ts).
//
// Règles d'écriture : docs/voix-jobradar.md (tutoiement, phrases courtes,
// pas de tirets longs, Ama se présente comme assistante automatique).
// Aucun import propre à Deno : ce fichier se lit aussi avec Node pour les aperçus.

export type ParcoursKey =
  | "ama_bienvenue"
  | "ama_alerte_j1"
  | "ama_cv_j3"
  | "ama_telegram_j4"
  | "ama_candidature_j5"
  | "ama_dernier_mot_j12"
  | "ama_offerte_utilisee"
  | "ama_relance_j7"
  | "ama_gratuite_revenue"
  | "ama_pass_fin_j2"
  | "ama_pass_termine"
  | "ama_paiement_1"
  | "ama_paiement_2"
  | "ama_jobradar_a_change"
  | "ama_retour_j14"
  | "ama_hebdo";

/** Segments acceptés par la table email_logs (contrainte existante). */
export type ParcoursSegment =
  | "incomplete_onboarding"
  | "non_paying_without_alert"
  | "interested_no_payment_attempt"
  | "payment_attempt_no_success"
  | "expired_pass"
  | "former_buyer"
  | "job_alert";

export type ParcoursContext = {
  prenom?: string | null;
  poste?: string | null;
  appUrl: string;
  avatarUrl: string;
  unsubscribeUrl: string;
  jobTitle?: string | null;
  company?: string | null;
  jobUrl?: string | null;
  dateFin?: string | null;
  jourGratuite?: string | null;
  montant?: string | null;
  nbOffres?: number | null;
  passPrix?: string | null;
  /** E-mail hebdomadaire : offres choisies pour la personne. */
  offres?: OffreCarte[] | null;
  /** true : les offres suivent son poste ou son alerte ; false : plus récentes de son pays. */
  offresCiblees?: boolean | null;
  /** La personne reçoit déjà les offres chaque matin : version courte. */
  recoitDigest?: boolean | null;
  aCv?: boolean | null;
  paysNom?: string | null;
  /** Code de partage (12 premiers caractères de son identifiant), comme sur le site. */
  codePartage?: string | null;
  /** A déjà payé un pass (actif ou terminé). */
  aPaye?: boolean | null;
  /** Pass en cours. */
  passActif?: boolean | null;
};

export type OffreCarte = {
  id: string;
  titre: string;
  entreprise?: string | null;
  lieu?: string | null;
};

/** Marque, dans les paragraphes, l'endroit où s'insère la liste des offres. */
const OFFRES = "{{OFFRES}}";

type Bouton = { label: string; path: string };

type Message = {
  segment: ParcoursSegment;
  /** Message de service (bienvenue, paiement) : hors limite mensuelle. */
  service: boolean;
  sujet: (c: ParcoursContext) => string;
  preheader: (c: ParcoursContext) => string;
  paragraphes: (c: ParcoursContext) => string[];
  bouton: (c: ParcoursContext) => Bouton;
  /** Lien secondaire, discret, sous le bouton. */
  lien?: (c: ParcoursContext) => Bouton | null;
  /** Petit mot après la signature. */
  ps?: (c: ParcoursContext) => string | null;
  /** Version courte pour Telegram (null = pas de Telegram pour ce message). */
  telegram?: (c: ParcoursContext) => string | null;
};

const PASS_PRIX = "3 900 FCFA";
export const TRUST_LINE =
  "JobRadar ne te demandera jamais d'argent pour obtenir un emploi. Si quelqu'un le fait en notre nom, réponds à cet e-mail pour nous prévenir.";

const PARTAGE =
  "Tu vois une offre qui irait mieux à un ami ou à un proche ? Sur la page de l'offre, le bouton WhatsApp la lui envoie en un geste. Elle est gratuite pour lui aussi.";

function hello(c: ParcoursContext) {
  return c.prenom ? `Bonjour ${c.prenom},` : "Bonjour,";
}

function poste(c: ParcoursContext) {
  return c.poste ? `« ${c.poste} »` : "";
}

function chez(c: ParcoursContext) {
  return c.company ? ` chez ${c.company}` : "";
}

const PAYS: Record<string, string> = {
  CI: "Côte d'Ivoire", SN: "Sénégal", ML: "Mali", BF: "Burkina Faso", BJ: "Bénin", TG: "Togo",
  CM: "Cameroun", GA: "Gabon", NE: "Niger", GN: "Guinée", MA: "Maroc", FR: "France", BE: "Belgique", CA: "Canada",
};

export function paysNomDepuis(code: string | null | undefined) {
  return PAYS[(code ?? "").toUpperCase()] ?? null;
}

function pays(c: ParcoursContext) {
  return c.paysNom || "Côte d'Ivoire";
}

function prix(c: ParcoursContext) {
  return c.passPrix || PASS_PRIX;
}

export const MESSAGES: Record<ParcoursKey, Message> = {
  // ---------------------------------------------------------------- arrivée
  ama_bienvenue: {
    segment: "incomplete_onboarding",
    service: true,
    sujet: (c) => (c.prenom ? `Bienvenue ${c.prenom}, je suis Ama` : "Bienvenue sur JobRadar, je suis Ama"),
    preheader: () => "Une minute pour me dire ce que tu cherches, et je surveille les offres pour toi.",
    paragraphes: (c) => [
      hello(c),
      "Je suis Ama, l'assistante automatique de JobRadar. Ton compte est prêt.",
      "Ici, toutes les offres se lisent gratuitement, avec le lien vers l'annonce d'origine. Mon travail est de t'éviter de chercher tous les jours : tu me dis quel poste tu veux et dans quelle ville, puis je te préviens dès qu'une offre sort.",
      "Commence par ton alerte. Ensuite, ajoute ton CV : je m'en sers pour préparer tes e-mails de candidature, et la première de chaque semaine est offerte.",
      "Si tu bloques quelque part, réponds à cet e-mail. L'équipe lit chaque réponse.",
    ],
    bouton: () => ({ label: "Créer mon alerte", path: "/jobradar/alerts" }),
    lien: () => ({ label: "Ajouter mon CV", path: "/me/cv" }),
  },

  ama_alerte_j1: {
    segment: "non_paying_without_alert",
    service: false,
    sujet: (c) => (c.poste ? `${c.poste} : je peux surveiller les offres pour toi` : "Quel poste cherches-tu ? Je surveille pour toi"),
    preheader: () => "Une alerte, et tu reçois les nouvelles offres sans avoir à chercher.",
    paragraphes: (c) => [
      hello(c),
      "Tu n'as pas encore créé d'alerte. Sans elle, je ne sais pas quoi chercher pour toi, et les nouvelles offres passent sans que tu les voies.",
      c.poste
        ? `Tu m'as dit chercher ${poste(c)}. Je peux partir de là : il te reste à choisir la ville et à valider.`
        : "Il me faut seulement le poste que tu cherches et la ville. Tu peux en mettre plusieurs.",
      "Ça prend une minute. Ensuite, je t'écris seulement quand une offre correspond.",
    ],
    bouton: () => ({ label: "Créer mon alerte", path: "/jobradar/alerts" }),
    lien: () => ({ label: "Voir les offres du jour", path: "/offres" }),
    telegram: (c) =>
      `${hello(c)} c'est Ama, de JobRadar. Tu n'as pas encore d'alerte : dis-moi le poste et la ville, et je te préviens ici dès qu'une offre sort.`,
  },

  ama_cv_j3: {
    segment: "incomplete_onboarding",
    service: false,
    sujet: () => "Ajoute ton CV, je prépare tes candidatures",
    preheader: () => "L'adresse du recruteur, l'objet et le message : je prépare, tu relis et tu envoies.",
    paragraphes: (c) => [
      hello(c),
      "Quand une offre te plaît, je peux préparer ton e-mail de candidature : l'adresse du recruteur quand l'annonce la donne, l'objet avec la référence, et un message adapté au poste. Tu le relis, tu joins ton CV et tu l'envoies depuis ta propre boîte.",
      "Pour ça, j'ai besoin de ton CV. Un PDF ou un fichier Word suffit.",
      "La première candidature de chaque semaine est offerte.",
    ],
    bouton: () => ({ label: "Ajouter mon CV", path: "/me/cv" }),
    telegram: (c) =>
      `${hello(c)} c'est Ama. Ajoute ton CV sur JobRadar et je te prépare tes e-mails de candidature. La première de chaque semaine est offerte.`,
  },

  ama_telegram_j4: {
    segment: "incomplete_onboarding",
    service: false,
    sujet: () => "Reçois tes offres sur Telegram, c'est gratuit",
    preheader: () => "Un message sur ton téléphone dès qu'une offre correspond à ton alerte.",
    paragraphes: (c) => [
      hello(c),
      "Ton alerte est active. Si tu lis plus souvent tes messages que tes e-mails, je peux aussi te prévenir sur Telegram. Ça ne coûte rien et ça consomme très peu de données.",
      "Sur ta page Profil, appuie sur « Relier Telegram ». L'application s'ouvre, tu appuies sur Démarrer, et c'est fait.",
    ],
    bouton: () => ({ label: "Relier Telegram", path: "/profile" }),
  },

  ama_candidature_j5: {
    segment: "interested_no_payment_attempt",
    service: false,
    sujet: () => "Ta candidature offerte de la semaine t'attend",
    preheader: () => "Choisis une offre, je rédige l'e-mail pour le recruteur.",
    paragraphes: (c) => [
      hello(c),
      "Ton CV est en place. Cette semaine, ta première candidature prête est offerte.",
      "Choisis une offre qui te plaît et appuie sur « Préparer ma candidature ». J'écris l'e-mail pour le recruteur, avec l'objet et la référence de l'annonce. Il te reste à le relire et à l'envoyer.",
      "Un conseil : postule dans les premiers jours. Beaucoup de recruteurs commencent à trier dès les premières réponses.",
    ],
    bouton: () => ({ label: "Voir les offres pour moi", path: "/jobradar/feed" }),
    ps: () => PARTAGE,
    telegram: (c) =>
      `${hello(c)} ta candidature offerte de la semaine t'attend sur JobRadar. Choisis une offre, je prépare l'e-mail pour le recruteur.`,
  },

  ama_dernier_mot_j12: {
    segment: "incomplete_onboarding",
    service: false,
    sujet: (c) => (c.prenom ? `${c.prenom}, ton compte JobRadar t'attend` : "Ton compte JobRadar t'attend"),
    preheader: () => "Une alerte suffit pour que je cherche à ta place.",
    paragraphes: (c) => [
      hello(c),
      "Ton compte JobRadar est ouvert, mais il n'a encore ni alerte ni CV. Je ne peux donc rien t'envoyer d'utile.",
      "Si tu cherches toujours, crée une alerte. Tu recevras les nouvelles offres de ton métier sans avoir à revenir sur le site chaque jour.",
      "Si ta recherche est terminée, félicitations. Le lien en bas de cet e-mail arrête mes messages.",
    ],
    bouton: () => ({ label: "Créer mon alerte", path: "/jobradar/alerts" }),
  },

  // -------------------------------------------------------- conversion pass
  ama_offerte_utilisee: {
    segment: "interested_no_payment_attempt",
    service: false,
    sujet: () => "Ta candidature est prête. Et pour les suivantes ?",
    preheader: (c) => `La prochaine candidature offerte revient ${c.jourGratuite || "lundi"}.`,
    paragraphes: (c) => [
      hello(c),
      c.jobTitle
        ? `Tu as utilisé ta candidature offerte de la semaine pour « ${c.jobTitle} »${chez(c)}. Bonne chance !`
        : "Tu as utilisé ta candidature offerte de la semaine. Bonne chance !",
      `La prochaine revient ${c.jourGratuite || "lundi"}. Si d'autres offres te plaisent d'ici là, le pass 30 jours te permet d'en préparer jusqu'à 30, pour ${prix(c)}.`,
      "Tu paies une seule fois, par Mobile Money ou par carte. Le pass ne se renouvelle pas tout seul, et les offres restent gratuites avec ou sans lui.",
    ],
    bouton: () => ({ label: "Voir le pass 30 jours", path: "/pass" }),
    lien: () => ({ label: "Retrouver ma candidature", path: "/jobradar/applications" }),
  },

  ama_relance_j7: {
    segment: "interested_no_payment_attempt",
    service: false,
    sujet: (c) => (c.jobTitle ? `${c.jobTitle} : c'est le moment de relancer` : "C'est le moment de relancer le recruteur"),
    preheader: () => "Ton message de relance est déjà écrit.",
    paragraphes: (c) => [
      hello(c),
      c.jobTitle
        ? `Il y a une semaine, tu as préparé ta candidature pour « ${c.jobTitle} »${chez(c)}.`
        : "Il y a une semaine, tu as préparé une candidature sur JobRadar.",
      "Si tu n'as pas eu de réponse, une relance courte et polie montre ton intérêt. Ton message est déjà écrit : ouvre-le, relis-le, puis envoie-le depuis ta boîte, en réponse à ton premier e-mail.",
      "Si tu as eu une réponse, tu peux marquer la candidature comme close. Je ne te la rappellerai plus.",
    ],
    bouton: () => ({ label: "Ouvrir ma relance", path: "/jobradar/applications" }),
    lien: (c) => (c.jobUrl ? { label: "Revoir l'offre", path: c.jobUrl } : null),
    telegram: (c) =>
      `${hello(c)} ça fait 7 jours que tu as préparé ta candidature${c.jobTitle ? ` pour « ${c.jobTitle} »` : ""}. Ton message de relance est prêt sur JobRadar.`,
  },

  ama_gratuite_revenue: {
    segment: "interested_no_payment_attempt",
    service: false,
    sujet: () => "Ta candidature offerte est revenue",
    preheader: () => "Une nouvelle semaine, une nouvelle candidature prête offerte.",
    paragraphes: (c) => [
      hello(c),
      "Nouvelle semaine : ta candidature prête offerte est de nouveau disponible.",
      c.poste
        ? `J'ai regardé les nouvelles offres pour ${poste(c)}. Choisis celle qui te plaît, je prépare l'e-mail.`
        : "Choisis l'offre qui te plaît le plus, je prépare l'e-mail.",
    ],
    bouton: () => ({ label: "Voir les offres pour moi", path: "/jobradar/feed" }),
    ps: () => PARTAGE,
    telegram: (c) => `${hello(c)} nouvelle semaine : ta candidature prête offerte est revenue sur JobRadar.`,
  },

  ama_pass_fin_j2: {
    segment: "expired_pass",
    service: false,
    sujet: (c) => `Ton pass JobRadar se termine ${c.dateFin || "bientôt"}`,
    preheader: () => "Les offres restent gratuites après cette date.",
    paragraphes: (c) => [
      hello(c),
      `Ton pass se termine ${c.dateFin || "dans deux jours"}. Après, tu gardes les offres gratuites, ton alerte et ta candidature offerte chaque semaine.`,
      `Si tu postules encore beaucoup en ce moment, tu peux reprendre un pass 30 jours pour ${prix(c)}.`,
    ],
    bouton: () => ({ label: "Reprendre un pass", path: "/pass" }),
    telegram: (c) => `${hello(c)} ton pass JobRadar se termine ${c.dateFin || "bientôt"}. Les offres restent gratuites après.`,
  },

  ama_pass_termine: {
    segment: "former_buyer",
    service: false,
    sujet: () => "Ton pass est terminé, tes offres restent gratuites",
    preheader: () => "Ton alerte continue. Ta candidature offerte revient chaque semaine.",
    paragraphes: (c) => [
      hello(c),
      `Ton pass s'est terminé${c.dateFin ? ` ${c.dateFin}` : ""}. Pour les offres, rien ne change : tu les lis toujours gratuitement et ton alerte continue.`,
      "Ta candidature offerte revient chaque lundi. Si tu as besoin d'en préparer plus, le pass se reprend quand tu veux.",
      "Une question ou un avis sur le pass ? Réponds à cet e-mail. L'équipe lit chaque réponse.",
    ],
    bouton: () => ({ label: "Reprendre un pass", path: "/pass" }),
    lien: () => ({ label: "Voir les offres pour moi", path: "/jobradar/feed" }),
  },

  // -------------------------------------------------------------- paiement
  ama_paiement_1: {
    segment: "payment_attempt_no_success",
    service: true,
    sujet: () => "Ton paiement JobRadar n'a pas été confirmé",
    preheader: () => "Si tu as validé sur ton téléphone, attends quelques minutes avant de repayer.",
    paragraphes: (c) => [
      hello(c),
      `Ton paiement${c.montant ? ` de ${c.montant}` : ""} sur JobRadar n'a pas encore été confirmé. Avec Mobile Money, ça arrive souvent quand la validation n'a pas été faite sur le téléphone.`,
      "Si tu as déjà validé, attends quelques minutes. Je vérifie automatiquement et ton pass s'active dès que la confirmation arrive. Ne paie pas une deuxième fois.",
      "Sinon, tu peux reprendre ton paiement. Rien n'est prélevé tant qu'il n'est pas confirmé.",
    ],
    bouton: () => ({ label: "Reprendre mon paiement", path: "/pass?utm_source=email&utm_campaign=ama_paiement_1" }),
    ps: () => "Un souci avec le paiement ? Réponds à cet e-mail, l'équipe t'aide.",
    telegram: (c) => `${hello(c)} ton paiement JobRadar n'a pas été confirmé. Si tu as validé sur ton téléphone, attends quelques minutes : ne paie pas deux fois.`,
  },

  ama_paiement_2: {
    segment: "payment_attempt_no_success",
    service: true,
    sujet: () => "Ton pass JobRadar n'est toujours pas activé",
    preheader: () => "Tu peux reprendre le paiement quand tu veux.",
    paragraphes: (c) => [
      hello(c),
      "Ton paiement d'hier n'a pas été confirmé, donc ton pass n'est pas activé. Aucun montant n'a été pris.",
      "Si tu veux toujours le pass, tu peux reprendre le paiement. Si tu as changé d'avis, ne fais rien : les offres restent gratuites et ta candidature offerte revient chaque semaine.",
    ],
    bouton: () => ({ label: "Reprendre mon paiement", path: "/pass?utm_source=email&utm_campaign=ama_paiement_2" }),
    ps: () => "Un souci avec Mobile Money ou ta carte ? Réponds à cet e-mail, l'équipe t'aide.",
  },

  // ------------------------------------------------- retour des anciens inscrits
  ama_jobradar_a_change: {
    segment: "interested_no_payment_attempt",
    service: false,
    sujet: (c) => (c.prenom ? `${c.prenom}, les offres JobRadar sont maintenant gratuites` : "Les offres JobRadar sont maintenant gratuites"),
    preheader: () => "Plus besoin de pass pour lire les offres. Et je prépare tes candidatures.",
    paragraphes: (c) => [
      hello(c),
      "Tu as créé un compte JobRadar il y a quelque temps. Le site a changé depuis, et je voulais te le dire.",
      c.nbOffres && c.nbOffres >= 200
        ? `Toutes les offres se lisent maintenant gratuitement, sans pass. Il y en a ${c.nbOffres.toLocaleString("fr-FR")} en Côte d'Ivoire en ce moment, chacune avec le lien vers l'annonce d'origine.`
        : "Toutes les offres se lisent maintenant gratuitement, sans pass, chacune avec le lien vers l'annonce d'origine.",
      "Je suis Ama, l'assistante automatique du site. Je peux te prévenir dès qu'une offre de ton métier sort, et préparer tes e-mails de candidature. La première de chaque semaine est offerte.",
      c.passActif
        ? `Merci d'avoir pris un pass. Il reste actif${c.dateFin ? ` jusqu'au ${c.dateFin.replace(/^le /, "")}` : ""} et garde tout son intérêt : avec lui, je prépare jusqu'à 30 candidatures, l'e-mail au recruteur rédigé pour toi à chaque fois.`
        : c.aPaye
          ? "Merci d'avoir pris un pass avant ce changement. Aujourd'hui, le pass sert aux candidatures prêtes : pendant 30 jours, je rédige jusqu'à 30 e-mails au recruteur pour toi. Sans pass, la première de chaque semaine reste offerte."
          : "",
      "Si tu ne cherches plus, le lien en bas de cet e-mail arrête mes messages.",
    ],
    bouton: () => ({ label: "Voir les offres", path: "/offres" }),
    lien: () => ({ label: "Créer mon alerte", path: "/jobradar/alerts" }),
    ps: () => PARTAGE,
  },

  ama_retour_j14: {
    segment: "incomplete_onboarding",
    service: false,
    sujet: () => "Je te laisse tranquille après celui-ci",
    preheader: () => "Une alerte, et je t'envoie seulement les offres de ton métier.",
    paragraphes: (c) => [
      hello(c),
      "Je t'ai écrit il y a deux semaines au sujet du nouveau JobRadar. Je ne vais pas insister.",
      "Si tu cherches encore, crée une alerte. C'est la seule façon pour moi de t'envoyer les offres qui te concernent.",
      "Sans alerte de ta part, c'est mon dernier message de ce genre.",
    ],
    bouton: () => ({ label: "Créer mon alerte", path: "/jobradar/alerts" }),
  },

  // ------------------------------------------------- offres de la semaine
  ama_hebdo: {
    segment: "job_alert",
    service: false,
    sujet: (c) => {
      const n = c.offres?.length ?? 0;
      if (c.recoitDigest) return "Les offres de ta semaine que je regarderais en premier";
      if (!c.offresCiblees) return `${n} offres publiées cette semaine en ${pays(c)}`;
      return c.prenom ? `${c.prenom}, ${n} offres de la semaine pour toi` : `${n} offres de la semaine pour toi`;
    },
    preheader: (c) =>
      c.recoitDigest
        ? "Tu reçois déjà mes offres le matin. Voici celles que je retiens sur la semaine."
        : "Je les ai triées pour toi. Ta première candidature prête de la semaine est offerte.",
    paragraphes: (c) => [
      hello(c),
      c.recoitDigest
        ? "Tu reçois déjà mes offres chaque matin. Sur toute la semaine, voici celles que je regarderais en premier à ta place."
        : c.offresCiblees
          ? c.poste
            ? `Voici les offres de cette semaine pour ton poste, ${poste(c)}. Les plus proches de ce que tu cherches sont en haut.`
            : "Voici les offres de cette semaine qui vont avec ton alerte. Les plus proches sont en haut."
          : `Voici des offres publiées cette semaine en ${pays(c)}. Je ne sais pas encore quel poste tu cherches, alors j'ai pris les plus récentes.`,
      OFFRES,
      c.aCv
        ? "Une offre te plaît ? Ouvre-la et demande ta candidature prête : je rédige ton e-mail au recruteur à partir de ton CV. La première de la semaine est offerte."
        : "Une offre te plaît ? Ajoute ton CV, et je rédige ton e-mail au recruteur. La première candidature prête de la semaine est offerte.",
      c.offresCiblees ? "" : "Dis-moi quel poste tu cherches. La semaine prochaine, je ne t'enverrai que les offres de ton métier.",
    ],
    bouton: (c) =>
      c.offresCiblees
        ? { label: "Voir toutes mes offres", path: "/jobradar/feed" }
        : { label: "Créer mon alerte", path: "/jobradar/alerts" },
    lien: (c) =>
      !c.offresCiblees
        ? { label: "Voir toutes les offres", path: "/offres" }
        : c.aCv
          ? null
          : { label: "Ajouter mon CV", path: "/me/cv" },
    ps: () =>
      "Une de ces offres irait mieux à un ami ou à un proche ? Le lien « Envoyer sur WhatsApp » sous chaque offre la lui transmet. Elle est gratuite pour lui aussi.",
    telegram: (c) =>
      c.recoitDigest ? null : `🗂 Tes ${c.offres?.length ?? 0} offres de la semaine sont prêtes. Je les ai triées pour toi.`,
  },
};

export const PARCOURS_KEYS = Object.keys(MESSAGES) as ParcoursKey[];

// --------------------------------------------------------------- rendu

function esc(v: string) {
  return v
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function abs(c: ParcoursContext, path: string) {
  if (/^https?:\/\//.test(path)) return path;
  const base = c.appUrl.endsWith("/") ? c.appUrl.slice(0, -1) : c.appUrl;
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

function withUtm(url: string, key: string) {
  if (url.includes("utm_source=")) return url;
  const sep = url.includes("?") ? "&" : "?";
  const [beforeHash, hash] = url.split("#");
  return `${beforeHash}${sep}utm_source=email&utm_medium=parcours&utm_campaign=${key}${hash ? `#${hash}` : ""}`;
}

/** Premier prénom lisible : saute les mots tout en capitales et les initiales. */
export function prenomDepuis(fullName: string | null | undefined, email?: string | null): string {
  const words = (fullName ?? "").trim().split(/\s+/).filter(Boolean);
  const pick = words.find((w) => w.length > 1 && !(w === w.toUpperCase() && /[A-ZÀ-Ý]/.test(w))) ?? words.find((w) => w.length > 1);
  let p = pick ?? "";
  if (!p && email) {
    const local = email.split("@")[0].split(/[._\-+0-9]/)[0];
    p = local.length >= 3 ? local : "";
  }
  if (!p) return "";
  const lower = p.toLocaleLowerCase("fr-FR");
  return lower.charAt(0).toLocaleUpperCase("fr-FR") + lower.slice(1);
}

function lienOffre(c: ParcoursContext, o: OffreCarte, key: string) {
  return withUtm(abs(c, `/offres/${encodeURIComponent(o.id)}`), key);
}

/** Même lien et même texte que le bouton de partage du site (src/lib/jobShare.ts). */
function lienWhatsApp(c: ParcoursContext, o: OffreCarte) {
  const base = abs(c, `/offres/${encodeURIComponent(o.id)}`);
  const url = c.codePartage ? `${base}?par=${c.codePartage}` : base;
  const titre = o.titre.trim() || "une offre d'emploi";
  const ou = [o.entreprise?.trim(), o.lieu?.trim()].filter(Boolean).join(", ");
  const message =
    `J'ai vu cette offre et j'ai pensé à toi : ${titre}${ou ? ` (${ou})` : ""}.\n` +
    `Tu peux la lire en entier et postuler, c'est gratuit : ${url}`;
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

function offresHtml(c: ParcoursContext, offres: OffreCarte[], key: string) {
  if (!offres.length) return "";
  const lignes = offres
    .map((o) => {
      const ou = [o.entreprise, o.lieu].map((v) => (v ?? "").trim()).filter(Boolean).join(" · ");
      return `<tr><td style="padding:12px 14px;border:1px solid #dce6ec;border-radius:10px;background:#fbfdfe;">
  <a href="${esc(lienOffre(c, o, key))}" style="font-size:16px;font-weight:700;color:#0b1420;text-decoration:none;">${esc(o.titre)}</a>
  ${ou ? `<div style="margin-top:4px;font-size:14px;color:#5b6877;">${esc(ou)}</div>` : ""}
  <div style="margin-top:8px;font-size:13px;"><a href="${esc(lienOffre(c, o, key))}" style="color:#0b5ed7;">Voir l'offre</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="${esc(lienWhatsApp(c, o))}" style="color:#128c4a;">Envoyer sur WhatsApp</a></div>
</td></tr>
<tr><td style="height:10px;line-height:10px;font-size:0;">&nbsp;</td></tr>`;
    })
    .join("\n");
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:4px 0 12px;">\n${lignes}\n</table>`;
}

function offresTexte(c: ParcoursContext, offres: OffreCarte[], key: string) {
  return offres.flatMap((o) => {
    const ou = [o.entreprise, o.lieu].map((v) => (v ?? "").trim()).filter(Boolean).join(", ");
    return [`- ${o.titre}${ou ? ` (${ou})` : ""}`, `  ${lienOffre(c, o, key)}`];
  }).concat([""]);
}

export function renderEmail(key: ParcoursKey, c: ParcoursContext) {
  const m = MESSAGES[key];
  const subject = m.sujet(c);
  const preheader = m.preheader(c);
  const paras = m.paragraphes(c).filter(Boolean);
  const btn = m.bouton(c);
  const btnUrl = withUtm(abs(c, btn.path), key);
  const second = m.lien ? m.lien(c) : null;
  const secondUrl = second ? withUtm(abs(c, second.path), key) : "";
  const ps = m.ps ? m.ps(c) : null;

  const offres = c.offres ?? [];
  const pHtml = paras
    .map((p) =>
      p === OFFRES
        ? offresHtml(c, offres, key)
        : `<p style="margin:0 0 14px;font-size:16px;line-height:1.6;color:#1f2937;">${esc(p)}</p>`
    )
    .join("\n");

  const html = `<!doctype html>
<html lang="fr">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#eef4f7;font-family:Arial,Helvetica,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#eef4f7;">
<tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;">
<tr><td style="padding:0 4px 14px;">
  <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
    <td style="padding-right:12px;"><img src="${esc(c.avatarUrl)}" width="52" height="52" alt="Ama" style="display:block;width:52px;height:52px;border-radius:26px;border:0;"></td>
    <td><div style="font-size:16px;font-weight:700;color:#0b1420;">Ama</div><div style="font-size:13px;color:#5b6877;">assistante automatique de JobRadar</div></td>
  </tr></table>
</td></tr>
<tr><td style="background:#ffffff;border:1px solid #dce6ec;border-radius:14px;padding:26px 24px;">
${pHtml}
<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:8px 0 6px;"><tr>
  <td style="background:#0b5ed7;border-radius:10px;"><a href="${esc(btnUrl)}" style="display:inline-block;padding:14px 22px;color:#ffffff;font-size:16px;font-weight:700;text-decoration:none;">${esc(btn.label)}</a></td>
</tr></table>
${second ? `<p style="margin:12px 0 0;font-size:14px;"><a href="${esc(secondUrl)}" style="color:#0b5ed7;">${esc(second.label)}</a></p>` : ""}
<p style="margin:22px 0 0;font-size:15px;line-height:1.5;color:#1f2937;">Ama</p>
${ps ? `<p style="margin:18px 0 0;padding:12px 14px;background:#f3f7fa;border-radius:10px;font-size:14px;line-height:1.55;color:#374151;">${esc(ps)}</p>` : ""}
</td></tr>
<tr><td style="padding:16px 6px 0;font-size:12px;line-height:1.6;color:#64748b;">
${esc(TRUST_LINE)}<br><br>
Tu reçois cet e-mail parce que tu as un compte JobRadar. <a href="${esc(c.unsubscribeUrl)}" style="color:#64748b;">Ne plus recevoir ces messages</a>.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    ...paras.flatMap((p) => (p === OFFRES ? offresTexte(c, offres, key) : [p])),
    "",
    `${btn.label} : ${btnUrl}`,
    second ? `${second.label} : ${secondUrl}` : "",
    "",
    "Ama, assistante automatique de JobRadar",
    ps ? `\n${ps}` : "",
    "",
    TRUST_LINE,
    `Ne plus recevoir ces messages : ${c.unsubscribeUrl}`,
  ]
    .filter((l, i, arr) => !(l === "" && arr[i - 1] === ""))
    .join("\n");

  return { subject, preheader, html, text, segment: m.segment, service: m.service };
}

export function renderTelegram(key: ParcoursKey, c: ParcoursContext): string | null {
  const m = MESSAGES[key];
  if (!m.telegram) return null;
  const t = m.telegram(c);
  if (!t) return null;
  const btn = m.bouton(c);
  return `${t}\n${btn.label} : ${withUtm(abs(c, btn.path), `${key}_telegram`).replace("utm_source=email", "utm_source=telegram")}`;
}
