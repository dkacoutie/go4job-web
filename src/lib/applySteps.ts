import type { AccountRequired } from "./accountRequired";
import type { DirectApply } from "./jobDescriptionFormat";

// « Comment postuler », étape par étape, avant le bouton (28/12/2026).
//
// Constat dans les messages reçus : des personnes ouvrent l'offre, touchent
// « Postuler », arrivent sur un autre site et ne savent plus quoi faire.
// On dit donc avant le clic où elles arrivent et ce qui reste à faire.
// Chaque phrase doit rester vraie pour tous les sites du même type.

export type EtapesPostuler = {
  label: string;
  etapes: string[];
  /** Une ligne au-dessus du bouton collé en bas, quand il mène tout droit à un autre site. */
  enBref?: string;
};

type Demande = {
  direct: DirectApply | null;
  account: AccountRequired | null;
  /** L'annonce demande un choix (le poste, la ville) avant d'écrire. */
  aChoisir: boolean;
  /** Plusieurs documents demandés, pas seulement un CV. */
  plusieursPieces: boolean;
  /** Aucun texte d'annonce chez nous : tout est sur le site d'origine. */
  sansTexte: boolean;
  /** Nom lisible du site d'origine. */
  site: string | null;
};

export function etapesPostuler({ direct, account, aChoisir, plusieursPieces, sansTexte, site }: Demande): EtapesPostuler {
  const pieces = plusieursPieces ? "Ajoute ton CV et les documents demandés" : "Ajoute ton CV";
  const sur = site ? `sur ${site}` : "sur le site d'origine";

  if (account) {
    return {
      label: account.label,
      etapes: [
        `Touche « ${account.label} ».`,
        `Pas encore de compte là-bas ? Crée-le gratuitement, ${account.avec}.`,
        "Ta candidature n'est pas encore partie : reviens ici et touche encore le bouton.",
      ],
    };
  }

  switch (direct?.kind) {
    case "mail":
      return {
        label: direct.label,
        etapes: [
          aChoisir ? "Choisis le poste que tu veux et écris ton nom, juste en dessous." : "Écris ton nom juste en dessous.",
          `Touche « ${direct.label} ». Ton e-mail s'ouvre déjà rempli.`,
          `${pieces}, puis touche Envoyer.`,
        ],
      };
    case "whatsapp":
      return {
        label: direct.label,
        etapes: [
          `Touche « ${direct.label} ». La discussion avec le recruteur s'ouvre.`,
          `Dis quel poste t'intéresse. ${pieces}, puis envoie.`,
        ],
      };
    case "phone":
      return {
        label: direct.label,
        etapes: [`Touche « ${direct.label} ».`, "Dis quel poste t'intéresse et demande où envoyer ton CV."],
      };
    case "web":
      return {
        label: direct.label,
        etapes: [
          `Touche « ${direct.label} ». La page du recruteur s'ouvre.`,
          "Si tu y vois encore « Postuler », touche-le aussi.",
          `Remplis le formulaire. ${pieces}, puis envoie.`,
        ],
        enBref: "La page du recruteur s'ouvre. Remplis-la, puis envoie.",
      };
  }

  if (sansTexte) {
    const label = "Voir l'annonce et postuler";
    return {
      label,
      etapes: [
        `Touche « ${label} ». Elle s'ouvre ${sur}.`,
        "Descends jusqu'en bas. Cherche un e-mail, un numéro WhatsApp ou le mot « Postuler ».",
        "Envoie ton CV comme l'annonce le demande.",
      ],
    };
  }

  return {
    label: "Postuler",
    etapes: [
      `Touche « Postuler ». L'annonce s'ouvre ${sur}.`,
      "Là-bas, cherche le bouton ou l'adresse pour postuler.",
      `Remplis ce qu'on te demande. ${pieces}, puis envoie.`,
    ],
    enBref: `L'annonce s'ouvre ${sur}. Tu postules là-bas.`,
  };
}

// --- Retour après « Postuler » ------------------------------------------------
// Dans le navigateur de Facebook, le site du recruteur remplace la page : au
// retour, tout a été rechargé. On garde donc le départ dans la session du
// navigateur (aucune donnée personnelle, effacé à la fermeture).

const CLE = "jr_postule_";
/** La question reste posée une demi-journée. */
const DUREE_MS = 12 * 60 * 60 * 1000;
/** Retour immédiat : on amène la question sous les yeux. Plus tard, la personne relit l'annonce sans être déplacée. */
export const RETOUR_MS = 15 * 60 * 1000;

export function noterDepart(jobId: string) {
  try {
    sessionStorage.setItem(CLE + jobId, String(Date.now()));
  } catch {
    // stockage indisponible : la question s'affiche quand même tant que la page reste ouverte
  }
}

export function oublierDepart(jobId: string) {
  try {
    sessionStorage.removeItem(CLE + jobId);
  } catch {
    // ignore
  }
}

export function departRecent(jobId: string, duree = DUREE_MS): boolean {
  try {
    const at = Number(sessionStorage.getItem(CLE + jobId));
    return at > 0 && Date.now() - at < duree;
  } catch {
    return false;
  }
}
