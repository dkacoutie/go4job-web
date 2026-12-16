import { useEffect, useRef, useState } from "react";
import { JOBRADAR_SOCIALS } from "../lib/jobradarSocials";
import { SocialIcon } from "./SocialIcon";
import "./SocialRail.css";

// Petite barre flottante « Suis-nous » (demande du 16/12/2026) : les réseaux
// officiels de JobRadar restent à portée de clic pendant tout le défilement.
// Grand écran : colonne d'icônes collée au bord gauche, centrée en hauteur,
// là où elle ne cache pas le contenu (1280 px et plus).
// Écran plus étroit : un seul petit bouton en bas à gauche (Ama occupe la droite), qui
// ouvre les icônes au-dessus de lui. Rien ne s'affiche sans page officielle.
export default function SocialRail() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
    };
  }, [open]);

  if (JOBRADAR_SOCIALS.length === 0) return null;

  return (
    <div ref={ref} className={`socialRail ${open ? "is-open" : ""}`} data-testid="social-rail">
      <button
        type="button"
        className="socialRail__toggle"
        aria-expanded={open}
        aria-controls="socialRail-links"
        aria-label={open ? "Fermer Suis-nous" : "Suis JobRadar sur les réseaux sociaux"}
        onClick={() => setOpen((v) => !v)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M18 16a3 3 0 0 0-2.4 1.2l-6.7-3.4a3 3 0 0 0 0-1.6l6.7-3.4A3 3 0 1 0 15 7c0 .3 0 .5.1.8L8.4 11.2a3 3 0 1 0 0 3.6l6.7 3.4A3 3 0 1 0 18 16Z" />
        </svg>
        <span className="socialRail__toggleText">Suis-nous</span>
      </button>
      <nav id="socialRail-links" className="socialRail__links" aria-label="Suis JobRadar sur les réseaux sociaux">
        <span className="socialRail__label" aria-hidden="true">
          Suis-nous
        </span>
        {JOBRADAR_SOCIALS.map((s) => (
          <a
            key={s.label}
            className={`socialRail__link socialRail__link--${s.icon}`}
            href={s.href}
            target="_blank"
            rel="noreferrer"
            aria-label={`JobRadar sur ${s.label}`}
            title={`JobRadar sur ${s.label}`}
          >
            <SocialIcon name={s.icon} />
          </a>
        ))}
      </nav>
    </div>
  );
}
