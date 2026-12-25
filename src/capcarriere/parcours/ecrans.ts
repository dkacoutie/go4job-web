// Textes de chaque ecran, et resume court des reponses.
import { listeDomaines } from "./domaines.ts";
import { etapes } from "./etapes.ts";
import { acquis, enPays, nomCible, nomPays } from "./moteur.ts";
import type { EtapeId, Niveau, Reponses } from "./types.ts";

export const ANNEES: [Niveau, string][] = [
  ["lycee", "Terminale"],
  ["bac", "Bac obtenu"],
  ["1", "1re année"],
  ["2", "2e année"],
  ["3", "3e année"],
  ["4", "4e année"],
  ["5", "5e année ou plus"],
];

export const ECRANS: Record<EtapeId, { titre: (r: Reponses) => string; ama: (r: Reponses) => string; champs: (keyof Reponses)[] }> = {
  pays: {
    titre: () => "Où veux-tu étudier\u00a0?",
    ama: () => "Bonjour, moi c'est Ama. Réponds à ton rythme, ta liste change à chaque réponse.",
    champs: ["pays"],
  },
  etudes: {
    titre: () => "Qu'est-ce que tu étudies, ou qu'as-tu étudié en dernier\u00a0?",
    ama: (r) => (r.pays?.length ? `Va pour ${r.pays.length > 1 ? "ces pays" : `étudier ${enPays(r.pays[0])}`}. Parle-moi de toi.` : "Je garde les trois pays ouverts. Parle-moi de toi."),
    champs: ["etudes", "domaines", "niveau", "etat"],
  },
  cible: {
    titre: () => "Que veux-tu étudier maintenant\u00a0?",
    ama: (r) => (r.etudes ? `«\u00a0${r.etudes}\u00a0», c'est noté. Tu peux continuer ou changer de voie.` : "On peut partir de tes envies."),
    champs: ["cible", "cibleTexte"],
  },
  entree: {
    titre: (r) => ((acquis(r) ?? 0) >= 3 ? "Tu continues, ou tu changes de voie\u00a0?" : "À quel niveau veux-tu reprendre\u00a0?"),
    ama: (r) => ((acquis(r) ?? 0) >= 3 ? "Avec une licence, deux chemins s'ouvrent." : "En changeant de pays, on ne passe pas toujours dans l'année suivante. Regardons les deux."),
    champs: ["entree"],
  },
  nationalite: {
    titre: () => "Quelle est ta nationalité\u00a0?",
    ama: (r) => (r.pays?.length === 1 && r.pays[0] !== "Belgique" ? "Certaines bourses sont réservées à des pays précis." : "Elle change les bourses ouvertes, et les droits d'inscription en Belgique."),
    champs: ["nationalite", "residence"],
  },
  moyenne: {
    titre: () => "Quelle est ta moyenne\u00a0?",
    ama: () => "Une moyenne approximative suffit. Je la compare seulement aux notes publiées par les écoles.",
    champs: ["moyenne", "matieres"],
  },
  langues: {
    titre: () => "Et côté langues\u00a0?",
    ama: (r) => `Je regarde ce que demandent les formations en ${nomCible(r)}.`,
    champs: ["francais", "anglais"],
  },
  projet: {
    titre: () => "Quand veux-tu partir, et avec quel budget\u00a0?",
    ama: () => "Ces réponses servent à classer ta liste.",
    champs: ["rentree", "budget"],
  },
  precisions: {
    titre: () => "Une dernière précision",
    ama: () => "Elle permet de trancher pour des fiches de ta liste.",
    champs: ["equivalence", "age"],
  },
};

/** Ce qu'il a repondu, en court, pour corriger d'un geste. */
export function resume(r: Reponses, jour: string): { etape: EtapeId; texte: string }[] {
  const t: Partial<Record<EtapeId, string>> = {
    pays: r.pays?.length ? r.pays.join(", ") : "Trois pays",
    etudes: r.etudes ?? (r.domaines ? listeDomaines(r.domaines) : undefined) ?? ANNEES.find((a) => a[0] === r.niveau)?.[1],
    cible: r.cible === "ouvert" ? "J'hésite encore" : r.cible ? `Vise\u00a0: ${listeDomaines(r.cible.slice(0, 3))}` : undefined,
    entree: r.entree && { suite: "Continuer", reprise: "Reprendre au début", tout: "Continuer ou reprendre" }[r.entree],
    nationalite: r.nationalite && nomPays(r.nationalite),
    moyenne: r.moyenne && `Moyenne ${String(r.moyenne.valeur).replace(".", ",")} / ${r.moyenne.echelle}`,
    langues: [r.francais && (r.francais === "etudes" ? "Études en français" : `Français ${r.francais}`), r.anglais && r.anglais !== "aucun" && `Anglais ${r.anglais}`].filter(Boolean).join(", ") || undefined,
    projet: [r.rentree && `Rentrée ${r.rentree}`, r.budget && { bourse: "bourse nécessaire", partie: "avec une aide", finance: "financement prêt", nsp: "" }[r.budget]].filter(Boolean).join(", ") || undefined,
  };
  return etapes(r, jour).filter((e) => t[e]).map((e) => ({ etape: e, texte: t[e]! }));
}
