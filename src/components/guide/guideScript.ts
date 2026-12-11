// Script du guide Ama. Tout est ecrit a l'avance : aucun modele d'IA n'est
// appele, donc aucun cout. Ton et regles : docs/voix-jobradar.md.
//
// Pour modifier une reponse, changer le texte du noeud. Pour ajouter un
// sujet, ajouter un noeud et, si besoin, une regle dans INTENTS.

import { GUIDE_NAME, PRICES, whatsappLink, whatsappOffersLink } from "../../lib/jobradarVoice";
import { CC_OFFERS, ccPriceEur, ccPriceXof } from "../../capcarriere/capcarriereContent";
import { capcarriereHref, isCapCarrierePromoOn } from "../../capcarriere/capcarrierePromo";

// Proposition CapCarriere (offre premium). Eteinte tant que
// CAPCARRIERE_PROMO_ENABLED vaut false dans capcarrierePromo.ts.
const CC_PROMO_ON = isCapCarrierePromoOn();

export type GuideReply = {
  label: string;
  /** Noeud suivant du script. */
  next?: string;
  /** Lance une recherche d'offres avec ces mots. */
  search?: string;
  /** Page interne du site. */
  to?: string;
  /** Lien externe (WhatsApp), ouvert dans un nouvel onglet. */
  href?: string;
};

export type GuideNode = {
  text: string;
  replies: GuideReply[];
};

const ALERTS_PATH = "/jobradar/alerts";

export const NODES: Record<string, GuideNode> = {
  welcome: {
    text: `Salut ! Moi c'est ${GUIDE_NAME}, l'assistante automatique de JobRadar. Tu cherches quoi aujourd'hui ?`,
    replies: [
      { label: "Un emploi", next: "askJob" },
      { label: "Un stage", search: "stage" },
      { label: "Faire relire mon CV", next: "cv" },
      { label: "Je recrute", next: "recruiter" },
    ],
  },
  menu: {
    text: "Dis-moi ce dont tu as besoin, ou écris directement un métier.",
    replies: [
      { label: "Chercher une offre", next: "askJob" },
      { label: "Éviter les arnaques", next: "scam" },
      { label: "Mon CV", next: "cv" },
      { label: "Être prévenu des offres", next: "alerts" },
    ],
  },
  askJob: {
    text: "Écris-moi le poste ou le métier, avec la ville si tu veux. Par exemple « comptable » ou « stage marketing ». Je te montre ce qui est ouvert.",
    replies: [
      { label: "À Abidjan", search: "abidjan" },
      { label: "Commercial", search: "commercial" },
      { label: "Informatique", search: "informatique" },
    ],
  },
  offers: {
    text: "Tape un métier ou une ville dans la barre de recherche. Si tu préfères, écris-le ici et je cherche pour toi.",
    replies: [
      { label: "Les stages", search: "stage" },
      { label: "À Abidjan", search: "abidjan" },
      { label: "Les offres sur WhatsApp", href: whatsappOffersLink() },
    ],
  },
  job: {
    text: "Avant de postuler, lis l'offre jusqu'au bout et regarde sa date. Si l'annonce te demande de payer quoi que ce soit, n'y va pas.",
    replies: [
      { label: "Conseils pour mon CV", next: "cv" },
      { label: "Repérer une arnaque", next: "scam" },
      { label: "Offres similaires par e-mail", next: "alerts" },
    ],
  },
  scam: {
    text: "Une vraie offre ne te demande jamais d'argent. Pas de frais de dossier, pas de formation payante obligatoire, pas de caution avant l'embauche. Méfie-toi aussi des annonces sans nom d'entreprise et des salaires trop beaux pour le poste. Un doute ? Envoie-nous l'annonce, on regarde.",
    replies: [
      { label: "Signaler une annonce", href: whatsappLink("Bonjour JobRadar, je veux signaler une annonce suspecte : ") },
      { label: "Retour aux offres", to: "/offres" },
    ],
  },
  cv: {
    text: "Un recruteur lit un CV très vite. Mets en haut le poste que tu vises, puis tes expériences les plus proches de l'offre, avec des résultats concrets. Si tu as moins de cinq ans d'expérience, une page suffit.",
    replies: [
      { label: "Le guide CV gratuit", to: "/cv-ats" },
      { label: `Faire relire mon CV (${PRICES.cvReview})`, href: whatsappLink("Bonjour JobRadar, je voudrais faire relire mon CV.") },
      ...(CC_PROMO_ON ? [{ label: "Je vise l'étranger ou une ONG", next: "premium" }] : []),
      { label: "Autre chose", next: "menu" },
    ],
  },
  premium: {
    text: `Pour un poste à l'étranger, une organisation internationale, un concours ou une bourse, il y a CapCarrière, notre service premium. On met ton CV au format du pays ou de l'organisation, on écrit ta lettre pour l'offre, et une personne relit tout. Un dossier coûte ${ccPriceXof(CC_OFFERS.dossier)}, ou ${ccPriceEur(CC_OFFERS.dossier)} depuis l'étranger. Si tu postules à plusieurs offres, la formule 30 jours coûte ${ccPriceXof(CC_OFFERS.formule)}.`,
    replies: [
      { label: "Voir le dossier", href: capcarriereHref(CC_OFFERS.dossier.path) },
      { label: "Voir la formule 30 jours", href: capcarriereHref(CC_OFFERS.formule.path) },
      { label: "M'entraîner à l'entretien", href: capcarriereHref(CC_OFFERS.entretien.path) },
      { label: "Une autre question", next: "menu" },
    ],
  },
  alerts: {
    text: "Avec un compte gratuit, tu crées une alerte : un métier, une ville, et on t'écrit par e-mail quand une offre sort. Tu peux aussi suivre les offres du jour sur WhatsApp.",
    replies: [
      { label: "Créer mon alerte", to: ALERTS_PATH },
      { label: "Les offres sur WhatsApp", href: whatsappOffersLink() },
    ],
  },
  whatsapp: {
    text: "Chaque matin, on partage une sélection des nouvelles offres de Côte d'Ivoire sur WhatsApp. Ça consomme très peu de données.",
    replies: [
      { label: "Recevoir les offres", href: whatsappOffersLink() },
      { label: "Autre chose", next: "menu" },
    ],
  },
  recruiter: {
    text: `Bienvenue ! Publier une offre sur JobRadar est gratuit : envoie-nous l'annonce sur WhatsApp et on la met en ligne. Si tu veux qu'elle passe devant les autres, la mise à la une coûte ${PRICES.featuredOffer}.`,
    replies: [
      { label: "Envoyer mon offre", href: whatsappLink("Bonjour JobRadar, je veux publier une offre d'emploi.") },
      { label: "Voir les détails", to: "/services#recruteurs" },
    ],
  },
  price: {
    text: `Chercher et lire les offres, c'est gratuit, et tu as une candidature prête offerte chaque semaine. Ce qui est payant : le pass 30 jours (3 900 FCFA) pour plus de candidatures prêtes, la relecture de CV (${PRICES.cvReview}) et la mise à la une pour les recruteurs.`,
    replies: [
      { label: "C'est quoi une candidature prête ?", next: "apply" },
      { label: "Voir les services", to: "/services" },
      { label: "Chercher une offre", next: "askJob" },
    ],
  },
  apply: {
    text: "Sur chaque offre, je peux te préparer l'e-mail de candidature : l'adresse du recruteur, l'objet avec la référence et un court message adapté au poste. Tu le relis, tu joins ton CV et tu l'envoies depuis ta propre boîte. JobRadar n'envoie rien à ta place. Une par semaine est offerte, et je te prépare la relance 7 jours après.",
    replies: [
      { label: "Choisir une offre", to: "/offres" },
      { label: "Voir le pass", to: "/pass" },
      { label: "Une autre question", next: "menu" },
    ],
  },
  services: {
    text: "Ici, tu trouves les services payants de JobRadar. Les offres, elles, restent gratuites pour tout le monde.",
    replies: [
      { label: "Faire relire mon CV", next: "cv" },
      { label: "Je recrute", next: "recruiter" },
      { label: "Une autre question", next: "menu" },
    ],
  },
  app: {
    text: "Tu es dans ton espace JobRadar. Je peux t'aider à régler une alerte ou à retrouver tes offres.",
    replies: [
      { label: "Mes alertes", to: ALERTS_PATH },
      { label: "Mes offres", to: "/jobradar/feed" },
      { label: "Conseils CV", next: "cv" },
    ],
  },
  human: {
    text: `Je suis une assistante automatique, je ne sais pas tout. Pour parler à quelqu'un de l'équipe, écris-nous sur WhatsApp.`,
    replies: [
      { label: "Écrire sur WhatsApp", href: whatsappLink("Bonjour JobRadar, j'ai une question : ") },
      { label: "Retour", next: "menu" },
    ],
  },
  hello: {
    text: "Salut ! Dis-moi le métier que tu cherches, ou choisis un sujet.",
    replies: [
      { label: "Chercher une offre", next: "askJob" },
      { label: "Mon CV", next: "cv" },
      { label: "Éviter les arnaques", next: "scam" },
    ],
  },
  thanks: {
    text: "Avec plaisir. Bon courage pour ta recherche !",
    replies: [{ label: "Une autre question", next: "menu" }],
  },
};

/** Noeud d'accueil selon la page ouverte. */
export function nodeForPath(pathname: string): string {
  if (pathname === "/landing") return "welcome";
  if (pathname === "/services") return "services";
  if (pathname.startsWith("/conseils-carriere") || pathname.startsWith("/cv-ats")) return "cv";
  if (/^\/offres\/[0-9a-f-]{36}$/i.test(pathname)) return "job";
  if (pathname.startsWith("/offres")) return "offers";
  if (
    pathname === "/" ||
    pathname.startsWith("/jobradar") ||
    pathname.startsWith("/alerts") ||
    pathname.startsWith("/applications") ||
    pathname.startsWith("/profile") ||
    pathname.startsWith("/me/")
  ) {
    return "app";
  }
  return "menu";
}

/** Pages ou le guide ne s'affiche pas. */
export function isGuideHidden(pathname: string): boolean {
  return (
    pathname.startsWith("/auth") ||
    pathname.startsWith("/reset-password") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/jobradar/onboarding")
  );
}

// Comprehension du texte libre : quelques mots-cles suffisent. Tout ce qui
// ne correspond a rien est traite comme une recherche d'offre.
const INTENTS: Array<{ node: string; pattern: RegExp }> = [
  { node: "thanks", pattern: /^(merci|thanks|ok merci|super merci)\b/ },
  { node: "hello", pattern: /^(salut|bonjour|bonsoir|hello|coucou|cc|yo|hey)[\s!.?]*$/ },
  { node: "human", pattern: /(humain|vraie personne|conseiller|parler a quelqu|quelqu.un de l.equipe|appeler)/ },
  { node: "scam", pattern: /(arnaque|escroc|escroquerie|frais de dossier|louche|suspect|faux recrut|on me demande (de l.argent|de payer))/ },
  { node: "recruiter", pattern: /(je recrute|recruteur|publier (une|mon|l.) ?(offre|annonce)|deposer une offre|employeur|on recrute)/ },
  { node: "apply", pattern: /(candidature prete|postuler|candidater|envoyer (ma|une) candidature|relance)/ },
  { node: "price", pattern: /(c.est (gratuit|payant)|combien|prix|tarif|pass\b|abonnement|ca coute)/ },
  ...(CC_PROMO_ON
    ? [{ node: "premium", pattern: /(capcarriere|dossier complet|cv (canadien|quebecois|europass|pour l.etranger)|(postuler|candidater) (a l.etranger|a l.onu|dans une ong)|preparer (un|mon) concours|bourse d.etudes)/ }]
    : []),
  { node: "cv", pattern: /(\bcv\b|curriculum|lettre de motivation|entretien d.embauche|entretien)/ },
  { node: "alerts", pattern: /(alerte|me prevenir|prevenez|notification|par mail|par e-mail)/ },
  { node: "whatsapp", pattern: /(whatsapp|chaine|groupe)/ },
  { node: "menu", pattern: /^(aide|help|menu|\?+)$/ },
];

export function normalizeForIntent(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’']/g, "'")
    .trim();
}

export function detectIntent(text: string): string | null {
  const t = normalizeForIntent(text);
  for (const intent of INTENTS) {
    if (intent.pattern.test(t)) return intent.node;
  }
  return null;
}

/** Retire les mots de liaison d'une phrase pour garder les mots utiles a la recherche. */
export function toSearchQuery(text: string): string {
  const stop = new Set([
    "je", "j", "cherche", "recherche", "un", "une", "des", "de", "du", "le", "la", "les", "l", "d",
    "poste", "emploi", "travail", "job", "boulot", "offre", "offres", "a", "au", "aux", "en", "pour",
    "dans", "sur", "comme", "veux", "voudrais", "trouver", "moi", "svp", "stp", "s'il", "vous", "plait",
    "il", "y", "est", "ce", "qui", "que", "quoi", "avez", "as", "tu", "et", "ou",
  ]);
  const words = normalizeForIntent(text)
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stop.has(w));
  return words.slice(0, 4).join(" ");
}
