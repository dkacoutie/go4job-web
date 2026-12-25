import { useEffect } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

// Chaque nouvelle page s'ouvre en haut (25/12/2026). Sans cela, un clic au milieu
// de la liste des offres ouvrait la page suivante trop bas, formulaire hors écran.
// Le bouton « Retour » du navigateur garde la position où l'on était.
export default function ScrollToTop() {
  const { pathname, hash } = useLocation();
  const navigationType = useNavigationType();

  useEffect(() => {
    if (navigationType === "POP" || hash) return;
    window.scrollTo({ top: 0 });
    // Seul un changement de page compte, pas un filtre ou un paramètre.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return null;
}
