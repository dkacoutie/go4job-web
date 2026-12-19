import { Link } from "react-router-dom";
import { requestOpenConsentBanner } from "../lib/consent";
import { TRUST_LINE } from "../lib/jobradarVoice";
import { JOBRADAR_SOCIALS } from "../lib/jobradarSocials";
import { SocialIcon } from "./SocialIcon";
import SocialRail from "./SocialRail";
import GlobalDreamsServices from "./GlobalDreamsServices";

type SiteFooterVariant = "app" | "public";

export default function SiteFooter({ variant = "app" }: { variant?: SiteFooterVariant }) {
  const year = new Date().getFullYear();
  const isPublic = variant === "public";

  const socials = JOBRADAR_SOCIALS;

  return (
    <footer className="site-footer" aria-label="Pied de page">
      <div className="app-container">
        <div className="site-footer__grid">
          <section className="site-footer__brand" aria-label="JobRadar">
            <div className="site-footer__logoText">JobRadar</div>
            <p className="site-footer__desc">
              Des offres d'emploi de plusieurs pays, réunies chaque matin et lisibles gratuitement.
              Ama, l'assistante de JobRadar, t'aide à postuler.
            </p>

            <div className="site-footer__followTitle">Suis-nous</div>
            <div className="site-footer__socialIcons" aria-label="Suis JobRadar sur les réseaux sociaux">
              {socials.map((s) => (
                <a
                  key={s.label}
                  className="site-footer__iconLink"
                  href={s.href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`JobRadar sur ${s.label}`}
                  title={`JobRadar sur ${s.label}`}
                >
                  <SocialIcon name={s.icon} />
                </a>
              ))}
            </div>
          </section>

          {isPublic ? (
            <>
              <nav className="site-footer__col" aria-label="Découvrir">
                <div className="site-footer__title">Découvrir</div>
                <ul className="site-footer__list">
                  <li>
                    <Link className="site-footer__link" to="/">
                      Accueil
                    </Link>
                  </li>
                  <li>
                    <Link className="site-footer__link" to="/qui-sommes-nous">
                      Qui sommes-nous
                    </Link>
                  </li>
                  <li>
                    <Link className="site-footer__link" to="/observatoire-emploi">
                      Observatoire de l'emploi
                    </Link>
                  </li>
                  <li>
                    <Link className="site-footer__link" to="/conseils-carriere">
                      Blog emploi
                    </Link>
                  </li>
                  <li>
                    <Link className="site-footer__link" to="/services">
                      Services
                    </Link>
                  </li>
                  <li>
                    <Link className="site-footer__link" to="/contact">
                      Contact
                    </Link>
                  </li>
                  <li>
                    <Link className="site-footer__link" to="/auth">
                      Connexion
                    </Link>
                  </li>
                </ul>
              </nav>

              <nav className="site-footer__col" aria-label="Ressources">
                <div className="site-footer__title">Ressources</div>
                <ul className="site-footer__list">
                  <li>
                    <Link className="site-footer__link" to="/contact">
                      Support / Contact
                    </Link>
                  </li>
                  <li>
                    <Link className="site-footer__link" to="/recruteurs">
                      Espace recruteur
                    </Link>
                  </li>
                </ul>
              </nav>
            </>
          ) : (
            <>
              <nav className="site-footer__col" aria-label="Fonctionnalités">
                <div className="site-footer__title">Fonctionnalités</div>
                <ul className="site-footer__list">
                  <li>
                    <Link className="site-footer__link" to="/jobradar/feed">
                      Mes offres
                    </Link>
                  </li>
                  <li>
                    <Link className="site-footer__link" to="/jobradar/alerts">
                      Mes alertes
                    </Link>
                  </li>
                  <li>
                    <Link className="site-footer__link" to="/jobradar/applications">
                      Mes candidatures
                    </Link>
                  </li>
                  <li>
                    <Link className="site-footer__link" to="/me/cv">
                      Mon CV
                    </Link>
                  </li>
                </ul>
              </nav>

              <nav className="site-footer__col" aria-label="Liens rapides">
                <div className="site-footer__title">Liens rapides</div>
                <ul className="site-footer__list">
                  <li>
                    <Link className="site-footer__link" to="/">
                      Dashboard
                    </Link>
                  </li>
                  <li>
                    <Link className="site-footer__link" to="/jobradar/feed">
                      Offres recommandées
                    </Link>
                  </li>
                  <li>
                    <Link className="site-footer__link" to="/jobradar/profile">
                      Mon profil
                    </Link>
                  </li>
                  <li>
                    <Link className="site-footer__link" to="/contact">
                      Support / Contact
                    </Link>
                  </li>
                </ul>
              </nav>
            </>
          )}

          <nav className="site-footer__col" aria-label="Légal">
            <div className="site-footer__title">Légal</div>
            <ul className="site-footer__list">
              <li>
                <Link className="site-footer__link" to="/legal">
                  Mentions légales
                </Link>
              </li>
              <li>
                <Link className="site-footer__link" to="/terms">
                  Conditions d'utilisation et de vente
                </Link>
              </li>
              <li>
                <Link className="site-footer__link" to="/privacy">
                  Politique de confidentialité
                </Link>
              </li>
              <li>
                <Link className="site-footer__link" to="/refund-policy">
                  Politique de remboursement
                </Link>
              </li>
              <li>
                <Link className="site-footer__link" to="/contact">
                  Contact
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  className="site-footer__link site-footer__linkButton"
                  onClick={() => requestOpenConsentBanner()}
                >
                  Gérer les cookies
                </button>
              </li>
            </ul>
          </nav>
        </div>

        <GlobalDreamsServices />

        <div className="site-footer__bottom" aria-label="Informations légales">
          <div className="site-footer__copy">
            © {year} Global Dreams & Co. JobRadar est un produit de Global Dreams & Co.
          </div>

          <div className="site-footer__copy">
            Contact: <strong>contact@go4jobapp.com</strong>
          </div>

          <div className="site-footer__note">{TRUST_LINE}</div>
        </div>
      </div>
      <SocialRail />
    </footer>
  );
}