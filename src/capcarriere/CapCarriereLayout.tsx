import { Link, NavLink, Outlet } from "react-router-dom";
import capCarriereLogo from "../assets/capcarriere-logo.png";
import { requestOpenConsentBanner } from "../lib/consent";
import { CC_LINKS, CC_TRUST_LINE } from "./capcarriereContent";
import "./capcarriere.css";

function navClass({ isActive }: { isActive: boolean }) {
  return isActive ? "is-active" : undefined;
}

export default function CapCarriereLayout() {
  const year = new Date().getFullYear();

  return (
    <div className="cc-site">
      <header className="cc-header">
        <div className="cc-container cc-header__inner">
          <Link className="cc-header__brand" to="/" aria-label="Accueil CapCarrière">
            <img src={capCarriereLogo} alt="CapCarrière" width={70} height={53} />
          </Link>
          <nav className="cc-header__nav" aria-label="Navigation CapCarrière">
            <NavLink to="/etudes-en-france" className={navClass}>
              Études en France
            </NavLink>
            <NavLink to="/formule-30-jours" className={navClass}>
              Formule
            </NavLink>
            <NavLink to="/dossier-complet" className={navClass}>
              Dossier
            </NavLink>
            <NavLink to="/entretien" className={navClass}>
              Entretien
            </NavLink>
            <NavLink to="/guide-cv">Guide CV gratuit</NavLink>
            <a href={CC_LINKS.offers}>Offres d'emploi</a>
          </nav>
          <Link className="cc-btn cc-btn--small" to="/etudes-en-france">
            Études en France
          </Link>
        </div>
      </header>

      <main className="cc-main">
        <Outlet />
      </main>

      <footer className="cc-footer">
        <div className="cc-container cc-footer__inner">
          <div className="cc-footer__about">
            <img src={capCarriereLogo} alt="" width={84} height={64} />
            <p>
              CapCarrière est un service de Go4Job, comme JobRadar. Les deux sont opérés par GLOBAL DREAMS &amp; CO.
            </p>
            <p className="cc-footer__trust">{CC_TRUST_LINE}</p>
          </div>
          <nav className="cc-footer__links" aria-label="Liens utiles">
            <Link to="/etudes-en-france">Pack Études en France</Link>
            <Link to="/formule-30-jours">Formule CapCarrière</Link>
            <Link to="/dossier-complet">Dossier pour une offre</Link>
            <Link to="/entretien">Entraînement à l'entretien</Link>
            <Link to="/guide-cv">Guide CV gratuit</Link>
            <a href={CC_LINKS.blog}>Conseils carrière</a>
            <a href={CC_LINKS.offers}>JobRadar, les offres d'emploi</a>
            <Link to="/contact">Contact</Link>
            <Link to="/legal">Mentions légales</Link>
            <Link to="/privacy">Confidentialité</Link>
            <Link to="/terms">Conditions d'utilisation</Link>
            <button type="button" className="cc-footer__linkButton" onClick={() => requestOpenConsentBanner()}>
              Cookies
            </button>
          </nav>
        </div>
        <p className="cc-footer__copy">© {year} Go4Job</p>
      </footer>
    </div>
  );
}
