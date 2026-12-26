import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useSession } from "../lib/useSession";
import { JOBRADAR_SOCIALS } from "../lib/jobradarSocials";
import { GUIDE_NAME } from "../lib/jobradarVoice";
import { openGuide } from "./guide/guideEvents";
import { SocialIcon } from "./SocialIcon";
import "./PublicHeader.css";

// Refonte du 19/12/2026 : le logo carré de 500 px (avec ses grandes marges)
// devenait minuscule. On affiche maintenant le symbole JobRadar et le nom en texte.
// Sur téléphone, les liens passent dans un menu (le bandeau tenait sur deux lignes).
const PUBLIC_NAV_ITEMS = [
  { label: "Offres d'emploi", to: "/offres" },
  { label: "Conseils", to: "/conseils-carriere" },
  { label: "Services", to: "/services" },
  { label: "Observatoire", to: "/observatoire-emploi" },
  { label: "Qui sommes-nous", to: "/qui-sommes-nous" },
] as const;

export function JobRadarBrand({ subtitle = true }: { subtitle?: boolean }) {
  return (
    <span className="jr-brand">
      <img className="jr-brand__mark" src="/icons/jobradar-icon-192.png" alt="" width={34} height={34} />
      <span className="jr-brand__text">
        <strong>JobRadar</strong>
        {subtitle && <span>Les offres d'emploi, chaque matin</span>}
      </span>
    </span>
  );
}

export default function PublicHeader() {
  const { session } = useSession();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const actionTo = session ? "/jobradar/feed" : "/auth";
  const actionLabel = session ? "Mon espace" : "Se connecter";

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.classList.add("jr-noScroll");
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.classList.remove("jr-noScroll");
    };
  }, [open]);

  return (
    <div className="public-header">
      <NavLink className="public-header__brand" to="/" aria-label="JobRadar, retour à l'accueil">
        <JobRadarBrand />
      </NavLink>

      <nav className="public-header__nav" aria-label="Navigation principale">
        {PUBLIC_NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            className={({ isActive }) => `public-header__link${isActive ? " is-active" : ""}`}
            to={item.to}
          >
            {item.label}
          </NavLink>
        ))}
      </nav>

      <div className="public-header__actions">
        <NavLink className="public-header__recruit" to="/recruteurs">
          Vous recrutez ?
        </NavLink>
        <NavLink className="public-header__signin" to={actionTo}>
          {actionLabel}
        </NavLink>
        <button
          type="button"
          className="public-header__burger"
          aria-expanded={open}
          aria-controls="jr-mobile-menu"
          aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
          onClick={() => setOpen((v) => !v)}
        >
          <span aria-hidden="true" className={`public-header__burgerIcon${open ? " is-open" : ""}`} />
        </button>
      </div>

      {open && (
        <div className="public-header__sheetBackdrop" onClick={() => setOpen(false)} aria-hidden="true" />
      )}
      <div
        id="jr-mobile-menu"
        className={`public-header__sheet${open ? " is-open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        hidden={!open}
      >
        <nav className="public-header__sheetNav" aria-label="Menu">
          {PUBLIC_NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              className={({ isActive }) => `public-header__sheetLink${isActive ? " is-active" : ""}`}
              to={item.to}
            >
              {item.label}
            </NavLink>
          ))}
          <NavLink className="public-header__sheetLink" to="/recruteurs">
            Espace recruteur
          </NavLink>
          <button
            type="button"
            className="public-header__sheetLink public-header__sheetButton"
            onClick={() => {
              setOpen(false);
              openGuide();
            }}
          >
            Une question ? Demande à {GUIDE_NAME}
          </button>
          <NavLink className="public-header__sheetLink" to="/contact">
            Nous écrire
          </NavLink>
        </nav>
        <NavLink className="btn btnPrimary btnLg public-header__sheetCta" to={actionTo}>
          {session ? "Ouvrir mon espace" : "Se connecter ou créer un compte"}
        </NavLink>
        {JOBRADAR_SOCIALS.length > 0 && (
          <div className="public-header__sheetSocial">
            <span>Suis JobRadar</span>
            <div>
              {JOBRADAR_SOCIALS.map((s) => (
                <a
                  key={s.label}
                  className={`public-header__social public-header__social--${s.icon}`}
                  href={s.href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`JobRadar sur ${s.label}`}
                >
                  <SocialIcon name={s.icon} />
                  <span>{s.label}</span>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
