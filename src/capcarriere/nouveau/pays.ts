// Etapes d'envoi et suite apres la reponse, pays par pays.
// Canada : liens officiels seulement, aucun conseil personnel sur le permis d'etudes.
import type { PaysEtude } from "../parcours/types.ts";

export const ENVOI: Record<PaysEtude, [string, string][]> = {
  France: [
    ["Créer ton dossier sur la plateforme Études en France", "Si ton pays ne participe pas à la procédure, tu postules directement auprès de l'établissement."],
    ["Joindre les pièces", "Relevés de notes, diplômes, attestation de français si elle est demandée."],
    ["Coller tes textes et relire une dernière fois", "Un texte par vœu, avec le nom exact de la formation."],
    ["Passer l'entretien", "Répéter à voix haute la veille aide à parler sans réciter."],
  ],
  Canada: [
    ["Créer un compte sur le site de l'établissement", "Chaque université a son formulaire et ses dates."],
    ["Joindre les pièces", "Relevés, CV, lettre, preuve de langue si elle est demandée."],
    ["Relire et envoyer", "Tu paies les frais de dossier à l'établissement."],
    ["Attendre la lettre d'acceptation", "Le permis d'études se demande seulement après, sur le site officiel."],
  ],
  Belgique: [
    ["Créer ta demande d'admission", "Sur le site de l'université ou de la haute école."],
    ["Vérifier l'équivalence", "Elle peut être demandée pour entrer en première année."],
    ["Joindre les pièces et envoyer", "Relevés, diplômes, CV et lettre."],
    ["Préparer le visa", "Après la réponse de l'établissement."],
  ],
};
export const ADMIS: Record<PaysEtude, [string, string][]> = {
  France: [
    ["Ton visa pour études, sur France-Visas", "https://france-visas.gouv.fr/"],
    ["L'argent à prouver et les pièces, sur Service-Public", "https://www.service-public.gouv.fr/particuliers/vosdroits/F2231"],
  ],
  Canada: [
    ["Le permis d'études, sur le site du gouvernement du Canada", "https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/study-permit/get-documents/financial-support.html"],
    ["Étudier au Québec, sur le site du gouvernement du Québec", "https://www.quebec.ca/education/etudier-quebec/conditions-requises/cout-etudes"],
  ],
  Belgique: [["Les frais d'inscription, sur Enseignement.be", "https://www.enseignement.be/parcours-dapprentissage/enseignement-superieur/inscription/frais-dinscription"]],
};
/** Questions pour ecrire soi-meme, quand l'ecole interdit l'IA. */
export const IDEES = [
  "Quel moment de tes études ou de ton stage t'a donné envie de ce programme\u00a0?",
  "Quel cours de ce programme te manque aujourd'hui, et pourquoi\u00a0?",
  "Quel résultat concret as-tu déjà obtenu, avec un chiffre ou une date\u00a0?",
  "Que feras-tu de ce diplôme dans les deux ans qui suivent\u00a0?",
];
