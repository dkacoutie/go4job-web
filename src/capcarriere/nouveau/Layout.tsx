import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import logo from "../../assets/capcarriere-logo.png";
import { requestOpenConsentBanner } from "../../lib/consent";
import { useSession } from "../../lib/useSession";
import { CC_LINKS } from "../capcarriereContent";
import { CHEMINS, EMPLOI_OUVERT } from "./contenu.ts";
import "../capcarriere.css";
import "./nouveau.css";
import "./plus.css";

const MENU: [string, string][] = [
  [CHEMINS.pack, "Étudier à l'étranger"],
  ...(EMPLOI_OUVERT ? [["/formule-30-jours", "Emploi et concours"] as [string, string]] : []),
];

export default function NouveauLayout() {
  const { pathname, hash } = useLocation();
  const { session } = useSession();
  // Le menu se ferme des que l'adresse change.
  const [ouvertSur, setOuvertSur] = useState("");
  const ouvert = ouvertSur === pathname;
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash, pathname]);
  return (
    <div className="cc-site cc-site--nouveau">
      <a className="cc-evite" href="#contenu">
        Aller au contenu
      </a>
      <header className="ccn head">
        <div className="w">
          <Link to="/" aria-label="Accueil CapCarrière">
            <img src={logo} alt="CapCarrière" width={281} height={214} />
          </Link>
          <nav aria-label="Navigation CapCarrière">
            {MENU.map(([a, t]) => (
              <NavLink key={a} to={a}>
                {t}
              </NavLink>
            ))}
            <a href={CHEMINS.guide}>Guide gratuit</a>
            <a href={CC_LINKS.offers}>Offres d'emploi</a>
          </nav>
          <Link className="login" to={session ? CHEMINS.espace : "/auth"} state={session ? undefined : { from: CHEMINS.espace }}>
            {session ? "Mon dossier" : "Se connecter"}
          </Link>
          <Link className="btn s" to={CHEMINS.parcours}>
            Trouver mes formations
          </Link>
          <button type="button" className="menu-b" aria-expanded={ouvert} aria-controls="menu-tel" onClick={() => setOuvertSur(ouvert ? "" : pathname)}>
            Menu
          </button>
        </div>
        {ouvert ? (
          <nav id="menu-tel" className="menu-tel" aria-label="Menu">
            {MENU.map(([a, t]) => (
              <Link key={a} to={a} onClick={() => setOuvertSur("")}>
                {t}
              </Link>
            ))}
            <Link to={CHEMINS.espace} onClick={() => setOuvertSur("")}>
              Mon dossier
            </Link>
            <a href={CHEMINS.guide}>Guide gratuit</a>
            <a href={CC_LINKS.offers}>Offres d'emploi</a>
          </nav>
        ) : null}
      </header>
      <main className="cc-main" id="contenu">
        <Outlet />
      </main>
      <footer className="ccn foot">
        <div className="w">
          <div className="cols">
            <div>
              <img src={logo} alt="" width={281} height={214} />
              <p className="confiance">CapCarrière ne te demandera jamais d'argent pour obtenir un emploi. Nos services portent sur ton dossier.</p>
            </div>
            <div>
              <b>CapCarrière</b>
              <ul>
                <li>
                  <Link to={CHEMINS.pack}>Étudier à l'étranger</Link>
                </li>
                {EMPLOI_OUVERT ? (
                  <li>
                    <Link to="/formule-30-jours">Formule emploi et concours</Link>
                  </li>
                ) : null}
                <li>
                  <a href={CHEMINS.guide}>Guide gratuit des études</a>
                </li>
                <li>
                  <Link to="/guide-cv">Guide CV gratuit</Link>
                </li>
                <li>
                  <a href={CC_LINKS.offers}>Offres sur JobRadar</a>
                </li>
              </ul>
            </div>
            <div>
              <b>Aide</b>
              <ul>
                <li>
                  <Link to="/contact">Contact</Link>
                </li>
                <li>
                  <Link to="/terms">Conditions d'utilisation</Link>
                </li>
                <li>
                  <Link to="/refund-policy">Remboursement</Link>
                </li>
                <li>
                  <Link to="/privacy">Confidentialité</Link>
                </li>
                <li>
                  <Link to="/legal">Mentions légales</Link>
                </li>
                <li>
                  <button type="button" onClick={() => requestOpenConsentBanner()}>
                    Cookies
                  </button>
                </li>
              </ul>
            </div>
          </div>
          <p className="legal small">Les personnes sur les photos sont des images créées par IA, pas des clients. Un service de Go4Job, comme JobRadar. Opéré par GLOBAL DREAMS &amp; CO. © {new Date().getFullYear()}</p>
        </div>
      </footer>
    </div>
  );
}
