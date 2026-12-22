import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { startQuickAlert } from "../../lib/quickAlert";
import "./QuickAlertCard.css";

// Barre « Reçois ces offres chaque matin » en bas de l'écran du téléphone,
// visible une fois que le visiteur a fait défiler la page. Elle se ferme d'un
// geste et ne revient pas pendant la session.

const CLOSED_KEY = "jr_qa_sticky_closed";

export default function QuickAlertSticky({ keyword = "", country = null, place }: { keyword?: string; country?: string | null; place: string }) {
  const navigate = useNavigate();
  const [visible, setVisible] = useState(false);
  const [closed, setClosed] = useState(() => {
    try {
      return sessionStorage.getItem(CLOSED_KEY) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (closed) return;
    const onScroll = () => setVisible(window.scrollY > 700);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [closed]);

  if (closed) return null;

  const close = () => {
    setClosed(true);
    try {
      sessionStorage.setItem(CLOSED_KEY, "1");
    } catch {
      // ignore
    }
  };

  return (
    <div className={`qaSticky${visible ? " is-on" : ""}`} role="region" aria-label="Alerte emploi gratuite">
      <p className="qaSticky__text">Reçois ces offres chaque matin, gratuitement</p>
      <button type="button" className="qaSticky__btn" onClick={() => startQuickAlert((path) => navigate(path), keyword, country, place)}>
        Créer mon alerte
      </button>
      <button type="button" className="qaSticky__close" onClick={close} aria-label="Fermer">
        ×
      </button>
    </div>
  );
}
