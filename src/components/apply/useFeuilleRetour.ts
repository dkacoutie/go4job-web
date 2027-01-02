import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Écran posé sur la page, que le bouton « Retour » du téléphone ferme au lieu
 * de quitter l'offre : une étape est ajoutée à l'historique à l'ouverture.
 */
export function useFeuilleRetour() {
  const [href, setHref] = useState<string | null>(null);
  const sauter = useRef(false);

  useEffect(() => {
    const retour = () => {
      // L'étape ajoutée est restée après « Continuer sans compte » : un seul « Retour » suffit quand même.
      if (sauter.current) {
        sauter.current = false;
        window.history.back();
        return;
      }
      setHref(null);
    };
    window.addEventListener("popstate", retour);
    return () => window.removeEventListener("popstate", retour);
  }, []);

  const ouvrir = useCallback((adresse: string) => {
    window.history.pushState(window.history.state, "");
    setHref(adresse);
  }, []);

  const fermer = useCallback(() => window.history.back(), []);

  /** La personne part vers l'offre. Revenir en arrière maintenant annulerait ce départ dans Facebook. */
  const quitter = useCallback(() => {
    sauter.current = true;
    setHref(null);
  }, []);

  return { href, ouvrir, fermer, quitter };
}
