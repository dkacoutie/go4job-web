import { useMemo, useState } from "react";
import type { DirectApply } from "../../lib/jobDescriptionFormat";
import { lienComplet, messageCandidature, objetRempli, posteLisible, type ApplyGuide } from "../../lib/applyGuide";

/** Ce que la personne a choisi ou écrit pour une offre. Reste dans la page, jamais envoyé ni gardé. */
export type Candidature = {
  guide: ApplyGuide;
  direct: DirectApply | null;
  objet: string | null;
  message: string;
  /** Objet sans choix, pour une adresse citée dans la consigne. */
  objetSimple: string;
  /** Lien complet, ou null tant qu'il manque un choix demandé par le recruteur. */
  href: string | null;
  champs: Record<number, string>;
  nom: string;
  manque: boolean;
  setChamp: (i: number, valeur: string) => void;
  setNom: (nom: string) => void;
  signalerManque: () => void;
};

export function useCandidature(guide: ApplyGuide, direct: DirectApply | null, titre: string): Candidature {
  const [champs, setChamps] = useState<Record<number, string>>({});
  const [nom, setNom] = useState("");
  const [manque, setManque] = useState(false);
  return useMemo(() => {
    const ecrit = direct?.kind === "mail" || direct?.kind === "whatsapp";
    const objet = ecrit ? objetRempli(guide, { champs, nom }) : null;
    const message = messageCandidature(guide, { champs, nom }, titre);
    return {
      guide,
      direct,
      objet,
      message,
      objetSimple: `${guide.langue === "en" ? "Application" : "Candidature"} – ${posteLisible(titre)}`,
      href: direct ? (!ecrit ? direct.href : objet ? lienComplet(direct, objet, message) : null) : null,
      champs,
      nom,
      manque,
      setChamp: (i, valeur) => {
        setChamps((c) => ({ ...c, [i]: valeur }));
        setManque(false);
      },
      setNom: (v) => {
        setNom(v);
        setManque(false);
      },
      signalerManque: () => setManque(true),
    };
  }, [guide, direct, titre, champs, nom, manque]);
}

export function allerAPostuler() {
  const bloc = document.getElementById("postuler");
  if (!bloc) return;
  const doux = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  bloc.scrollIntoView({ behavior: doux ? "smooth" : "auto", block: "start" });
}
