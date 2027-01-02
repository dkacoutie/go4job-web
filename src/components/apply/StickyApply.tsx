import { useEffect, useState, type MouseEvent } from "react";
import { allerAPostuler } from "./useCandidature";
import "./ApplyBox.css";

type Props = {
  label: string;
  /** Lien direct, ou null quand il faut d'abord passer par le bloc (choix, compte à créer). */
  href: string | null;
  onPostuler?: (e: MouseEvent<HTMLAnchorElement>) => void;
  /** Où l'on arrive et quoi faire, pour qui ne passe pas par les étapes. */
  enBref?: string;
  /** Date limite passée : le bouton du bas ne pousse plus à postuler. */
  depassee?: boolean;
};

/** Bouton du bas sur téléphone ; il s'efface quand le bloc « Postuler » est à l'écran. */
export default function StickyApply({ label, href, onPostuler, enBref, depassee }: Props) {
  const [blocVisible, setBlocVisible] = useState(false);
  useEffect(() => {
    const bloc = document.getElementById("postuler");
    if (!bloc || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(([e]) => setBlocVisible(e.isIntersecting), { rootMargin: "0px 0px -120px 0px" });
    obs.observe(bloc);
    return () => obs.disconnect();
  }, []);
  if (depassee) return null;
  return (
    <div className={`jobDetail__stickyApply${blocVisible ? " is-cache" : ""}`}>
      {href && enBref && <p className="jobDetail__stickyAide">{enBref}</p>}
      {href ? (
        <a
          className="btn btnPrimary btnLg"
          href={href}
          target={/^https?:/i.test(href) ? "_blank" : undefined}
          rel="noopener noreferrer nofollow"
          onClick={onPostuler}
        >
          {label}
        </a>
      ) : (
        <button type="button" className="btn btnPrimary btnLg" onClick={allerAPostuler}>
          {label}
        </button>
      )}
    </div>
  );
}
