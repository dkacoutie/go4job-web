import { Link, useLocation } from "react-router-dom";
import { requestOpenConsentBanner } from "../lib/consent";
import { GUIDE_NAME, TRUST_LINE } from "../lib/jobradarVoice";
import { openGuide } from "./guide/guideEvents";
import { isGuideHidden } from "./guide/guideScript";
import { JOBRADAR_SOCIALS } from "../lib/jobradarSocials";
import { SocialIcon } from "./SocialIcon";
import SocialRail from "./SocialRail";
import GlobalDreamsServices from "./GlobalDreamsServices";
import { JobRadarBrand } from "./PublicHeader";

type SiteFooterVariant = "app" | "public";
type FooterLink = { label: string; to: string };

// Refonte du 19/12/2026 : chaque lien n'apparaît qu'une fois (« Contact »
// était répété trois fois) et les colonnes suivent ce que la personne vient faire.
const PUBLIC_COLUMNS: Array<{ title: string; links: FooterLink[] }> = [
  {
    title: "Trouver un emploi",
    links: [
      { label: "Toutes les offres", to: "/offres" },
      { label: "Offres en Côte d'Ivoire", to: "/offres/cote-divoire" },
      { label: "Offres en France", to: "/offres/france" },
      { label: "Le Pass JobRadar", to: "/pass" },
      { label: "Guide CV gratuit", to: "/cv-ats" },
      { label: "Conseils emploi", to: "/conseils-carriere" },
    ],
  },
  {
    title: "Recruter et s'associer",
    links: [
      { label: "Publier une offre", to: "/recruteurs" },
      { label: "Devenir partenaire", to: "/devenir-partenaire" },
      { label: "Observatoire de l'emploi", to: "/observatoire-emploi" },
      { label: "Tous les services", to: "/services" },
    ],
  },
];

const APP_COLUMNS: Array<{ title: string; links: FooterLink[] }> = [
  {
    title: "Mon espace",
    links: [
      { label: "Mes offres", to: "/jobradar/feed" },
      { label: "Mes alertes", to: "/jobradar/alerts" },
      { label: "Mes candidatures", to: "/jobradar/applications" },
      { label: "Mon CV", to: "/me/cv" },
      { label: "Mon profil", to: "/profile" },
      { label: "Mon pass", to: "/me/subscription" },
    ],
  },
  {
    title: "Aide",
    links: [
      { label: "Conseils emploi", to: "/conseils-carriere" },
      { label: "Guide CV gratuit", to: "/cv-ats" },
      { label: "Toutes les offres", to: "/offres" },
    ],
  },
];

const ABOUT_LINKS: FooterLink[] = [
  { label: "Qui sommes-nous", to: "/qui-sommes-nous" },
  { label: "Nous écrire", to: "/contact" },
  { label: "Mentions légales", to: "/legal" },
  { label: "Conditions d'utilisation et de vente", to: "/terms" },
  { label: "Confidentialité", to: "/privacy" },
  { label: "Remboursement", to: "/refund-policy" },
];

export default function SiteFooter({ variant = "app" }: { variant?: SiteFooterVariant }) {
  const year = new Date().getFullYear();
  // Ama est absente de l'inscription : pas de bouton qui n'ouvrirait rien.
  const guideHidden = isGuideHidden(useLocation().pathname);
  const columns = variant === "public" ? PUBLIC_COLUMNS : APP_COLUMNS;

  return (
    <footer className="site-footer" aria-label="Pied de page">
      <div className="app-container">
        <div className="site-footer__grid">
          <section className="site-footer__brand" aria-label="JobRadar">
            <Link to="/" className="site-footer__brandLink" aria-label="JobRadar, retour à l'accueil">
              <JobRadarBrand subtitle={false} />
            </Link>
            <p className="site-footer__desc">
              Les offres d'emploi de plusieurs pays, réunies chaque matin et lisibles gratuitement. Ama, l'assistante
              de JobRadar, t'aide à préparer ta candidature.
            </p>
            {JOBRADAR_SOCIALS.length > 0 && (
              <>
                <div className="site-footer__followTitle">Suis JobRadar</div>
                <div className="site-footer__socialIcons" aria-label="JobRadar sur les réseaux sociaux">
                  {JOBRADAR_SOCIALS.map((s) => (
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
              </>
            )}
          </section>

          {columns.map((col) => (
            <nav className="site-footer__col" aria-label={col.title} key={col.title}>
              <div className="site-footer__title">{col.title}</div>
              <ul className="site-footer__list">
                {col.links.map((l) => (
                  <li key={l.to}>
                    <Link className="site-footer__link" to={l.to}>
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}

          <nav className="site-footer__col" aria-label="JobRadar">
            <div className="site-footer__title">JobRadar</div>
            <ul className="site-footer__list">
              {!guideHidden && (
                <li>
                  <button type="button" className="site-footer__link site-footer__linkButton" onClick={() => openGuide()}>
                    Une question ? Demande à {GUIDE_NAME}
                  </button>
                </li>
              )}
              {ABOUT_LINKS.map((l) => (
                <li key={l.to}>
                  <Link className="site-footer__link" to={l.to}>
                    {l.label}
                  </Link>
                </li>
              ))}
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
          <div className="site-footer__note">{TRUST_LINE}</div>
          <div className="site-footer__copy">
            © {year} Global Dreams & Co. · JobRadar est un produit de Global Dreams & Co. ·{" "}
            <a className="site-footer__mail" href="mailto:contact@go4jobapp.com">
              contact@go4jobapp.com
            </a>
          </div>
        </div>
      </div>
      <SocialRail />
    </footer>
  );
}
