// Pack « Etudier a l'etranger » : prix et regles valides par Dieudonne le 24/12/2026.
// 9 900 FCFA pour les trois pays, acces jusqu'au 30/09/2027, rembourse sous
// 7 jours tant qu'aucun texte n'est demande et qu'aucune seance n'est finie.
// Le code du plan reste cc_eef (fiche de construction, 24/12/2026).
import { FICHES } from "../parcours/donnees.ts";
import { PAYS_ETUDE, type PaysEtude } from "../parcours/types.ts";
import { EMPLOI_OUVERT, IA_OUVERTE } from "./ouverture.ts";

export { EMPLOI_OUVERT, IA_OUVERTE };

export const PACK = {
  planCode: "cc_eef",
  nom: "Pack Étudier à l'étranger",
  xof: 9900,
  eur: 15,
  fin: "30 septembre 2027",
  candidatures: 7,
  remboursementJours: 7,
  essaiQuestions: 5,
  textes: 20,
  seances: 40,
  joursJobradar: 30,
  /** Le serveur ferme la vente ce jour-la : il reste alors moins de deux mois. */
  finVente: "2027-08-01",
} as const;
export const prixPack = () => `${PACK.xof.toLocaleString("fr-FR")} FCFA`.replace(/[ \u202f]/g, "\u00a0");

export const CHEMINS = {
  accueil: "/",
  pack: "/etudes",
  parcours: "/etudes/parcours",
  espace: "/etudes/espace",
  /** Page fabriquee par le guide (public/guide-etudes/), hors de l'application. */
  guide: "/guide-etudes/",
} as const;

export const GARANTIE = "Remboursé sous 7 jours si tu changes d'avis, tant que tu n'as demandé aucun texte et que tu n'as pas fait une séance d'entretien complète.";
export const INDEPENDANT =
  "CapCarrière est un service indépendant de GLOBAL DREAMS & CO. Il n'est ni Campus France, ni agréé par Campus France, par un État ou par un établissement. Tu crées ton dossier, tu paies les frais officiels et tu passes l'entretien toi-même.";

export const COMMENT: Record<PaysEtude, string> = {
  France: "Dossier sur la plateforme Études en France si ton pays y participe, puis un entretien.",
  Canada: "Demande d'admission auprès de chaque établissement, puis permis d'études une fois accepté.",
  Belgique: "Demande d'admission auprès de l'université ou de la haute école, avec parfois une équivalence de diplôme.",
};

const EXEMPLES: Record<PaysEtude, string[]> = {
  France: ["FR-F13", "FR-F20", "FR-F04"],
  Canada: ["CA-F11", "CA-F06", "CA-F07"],
  Belgique: ["BE-F06", "BE-F08", "BE-F10"],
};
const formations = FICHES.filter((f) => f.type === "formation");
/** Trois vraies fiches par pays. Une fiche retiree de la selection est remplacee toute seule. */
export const VITRINE = Object.fromEntries(
  PAYS_ETUDE.map((p) => {
    const du = formations.filter((f) => f.pays === p);
    const choisies = EXEMPLES[p].map((id) => du.find((f) => f.id === id)).filter((f) => f !== undefined);
    return [p, { total: du.length, exemples: [...choisies, ...du.filter((f) => !choisies.includes(f))].slice(0, 3) }];
  }),
) as Record<PaysEtude, { total: number; exemples: typeof formations }>;
export const NB_FORMATIONS = formations.length;
export const NB_BOURSES = FICHES.length - formations.length;

/** Ce qui se fait sans payer, puis ce que le pack ajoute : une seule version, partout. */
export const SANS_PAYER = `les formations et les bourses qui te correspondent, le budget de ta première année, la fiche pour ta famille, l'aperçu de ton CV et une séance d'entretien de ${PACK.essaiQuestions} questions`;
export const AVEC_PACK = `les textes écrits à partir de ton parcours, ton CV en PDF et en Word, ${PACK.seances} séances d'entretien et le suivi de tes pièces`;

const FAQ_PACK: [string, string][] = [
  ["Qu'est-ce qui est gratuit, et qu'est-ce qui est payant ?", `Tu as sans payer ${SANS_PAYER}. Le guide des études est gratuit aussi. Le pack à ${prixPack()} ajoute ${AVEC_PACK}.`],
  ["CapCarrière dépose-t-il mon dossier ?", "Non. Tu le déposes toi-même, sur la plateforme officielle ou sur le site de l'établissement. CapCarrière est indépendant : il n'est lié ni à Campus France, ni à un ministère, ni à une université."],
  ["Mon texte ressemblera-t-il à celui des autres ?", "Il part de ton diplôme, de tes stages et de ton projet. Si tu n'as pas dit quelque chose, ce n'est pas écrit. L'entraînement te fait ensuite défendre ce qui est écrit."],
  ["Je n'ai pas encore choisi mes formations.", `Réponds aux questions, ou ajoute une formation trouvée ailleurs. Tu peux en changer jusqu'au ${PACK.fin}.`],
  ["Et si une école interdit l'IA ?", "On te le dit avant que tu la choisisses. Tu écris alors ton texte toi-même : Ama te pose des questions pour trouver tes idées, puis on contrôle la longueur et les pièces."],
  ["Que deviennent mes informations ?", "Tes textes, ton CV et tes notes restent sur ton appareil. Avec un compte, la liste de tes écoles, de tes pièces et de tes dates y est gardée aussi, pour la retrouver sur un autre téléphone. Tu peux tout effacer. Quand tu demandes un texte ou un retour, ton parcours est transmis à une IA. Avant cet envoi, le site retire ton nom, tes coordonnées et tes numéros quand il les reconnaît. Relis quand même ce que tu écris."],
  ["Est-ce que je suis sûr d'être admis ?", "Non, et personne ne peut te le garantir. Tu arrives avec un dossier clair et des réponses déjà travaillées. La décision revient à l'établissement, puis au service des visas."],
  ["Quand est-ce que je paie ?", `Après l'essai, si tu veux continuer. Un seul paiement de ${prixPack()}, par Wave, Orange Money, MTN ou carte. ${GARANTIE}`],
  ["Quel âge faut-il avoir ?", "Le résultat et le guide sont ouverts à tous. Les textes et l'entraînement avec l'IA demandent d'avoir 18 ans, car le service d'IA que nous utilisons l'exige."],
];
/** Tant que l'IA est fermee : aucune question sur l'achat, les textes ou l'entrainement. */
const FAQ_GRATUIT: [string, string][] = [
  ["C'est vraiment gratuit ?", "Oui. Le parcours, les formations, les bourses, le budget, ton CV, la liste des pièces et le guide sont gratuits. Aucune carte ne t'est demandée."],
  ["Est-ce que CapCarrière écrit ma lettre ?", "Pas pour l'instant. L'écriture des textes et l'entraînement à l'entretien avec l'IA ne sont pas encore ouverts. Tu écris ton texte, et la page contrôle sa longueur, les noms et les dates."],
  FAQ_PACK[0],
  ["Je n'ai pas encore choisi mes formations.", "Réponds aux questions, ou ajoute une formation trouvée ailleurs. Tu peux en changer quand tu veux."],
  ["Que deviennent mes informations ?", "Tes textes, ton CV et tes notes restent sur ton appareil. Avec un compte, la liste de tes écoles, de tes pièces et de tes dates y est gardée aussi, pour la retrouver sur un autre téléphone. Tu peux tout effacer."],
  ["Est-ce que je suis sûr d'être admis ?", "Non, et personne ne peut te le garantir. Tu arrives avec un dossier clair et complet. La décision revient à l'établissement, puis au service des visas."],
];
export const FAQ = IA_OUVERTE ? FAQ_PACK : FAQ_GRATUIT;
