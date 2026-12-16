import { Link } from "react-router-dom";
import { requestOpenConsentBanner } from "../lib/consent";
import { TRUST_LINE, WHATSAPP_CHANNEL_URL } from "../lib/jobradarVoice";
import GlobalDreamsServices from "./GlobalDreamsServices";

type Social = {
  label: string;
  href: string;
  icon: "linkedin" | "facebook" | "instagram" | "tiktok" | "whatsapp";
};

type SiteFooterVariant = "app" | "public";

function SocialIcon({ name }: { name: Social["icon"] }) {
  switch (name) {
    case "linkedin":
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4.98 3.5C4.98 4.88 3.87 6 2.5 6S0 4.88 0 3.5 1.11 1 2.48 1h.02C3.87 1 4.98 2.12 4.98 3.5ZM.5 8h4V24h-4V8Zm7.5 0h3.84v2.18h.05c.53-1 1.83-2.18 3.77-2.18 4.03 0 4.78 2.65 4.78 6.09V24h-4v-8.5c0-2.03-.04-4.64-2.83-4.64-2.83 0-3.27 2.2-3.27 4.5V24h-4V8Z" />
        </svg>
      );
    case "facebook":
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M13.5 24v-10h3.3l.5-3.9h-3.8V7.6c0-1.1.3-1.9 1.9-1.9h2V2.2c-.4-.1-1.8-.2-3.4-.2-3.4 0-5.7 2.1-5.7 5.9V10H5v4h3.3v10h5.2Z" />
        </svg>
      );
    case "instagram":
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7.5 2h9A5.5 5.5 0 0 1 22 7.5v9A5.5 5.5 0 0 1 16.5 22h-9A5.5 5.5 0 0 1 2 16.5v-9A5.5 5.5 0 0 1 7.5 2Zm0 2A3.5 3.5 0 0 0 4 7.5v9A3.5 3.5 0 0 0 7.5 20h9a3.5 3.5 0 0 0 3.5-3.5v-9A3.5 3.5 0 0 0 16.5 4h-9ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm6.2-2.7a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z" />
        </svg>
      );
    case "tiktok":
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M16.6 3c.6 2.7 2.3 4.4 5.1 4.6V11c-1.8 0-3.3-.6-4.5-1.5v6.7c0 3.5-2.8 6.3-6.3 6.3S4.6 19.7 4.6 16.2s2.8-6.3 6.3-6.3c.4 0 .8 0 1.2.1v3.6c-.4-.1-.8-.2-1.2-.2-1.5 0-2.8 1.2-2.8 2.8S9.4 19 10.9 19s2.8-1.2 2.8-2.8V3h2.9Z" />
        </svg>
      );
    case "whatsapp":
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.08-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.7.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2-1.41.25-.7.25-1.29.18-1.41-.08-.13-.27-.2-.57-.35Zm-5.42 7.4h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.89-9.88 2.64 0 5.12 1.03 6.99 2.9a9.82 9.82 0 0 1 2.89 6.99c0 5.45-4.44 9.88-9.88 9.88Zm8.41-18.3A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.88 11.88 0 0 0 5.68 1.45h.01c6.55 0 11.89-5.34 11.89-11.9 0-3.18-1.24-6.17-3.48-8.41Z" />
        </svg>
      );
    default:
      return null;
  }
}

export default function SiteFooter({ variant = "app" }: { variant?: SiteFooterVariant }) {
  const year = new Date().getFullYear();
  const isPublic = variant === "public";

  // Pages officielles de JobRadar, vérifiées le 16/12/2026 : la page Facebook
  // et la chaîne WhatsApp (celle du 01 51). LinkedIn, Instagram et TikTok
  // n'ont pas encore de page JobRadar : on n'affiche rien plutôt qu'un lien
  // vide. Ajouter l'entrée ici dès qu'une page officielle existe (les icônes
  // sont déjà prêtes dans SocialIcon).
  const socials: Social[] = [
    { label: "Facebook", href: "https://www.facebook.com/profile.php?id=61585633683227", icon: "facebook" },
    ...(WHATSAPP_CHANNEL_URL
      ? [{ label: "Chaîne WhatsApp", href: WHATSAPP_CHANNEL_URL, icon: "whatsapp" as const }]
      : []),
  ];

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
                    <Link className="site-footer__link" to="/landing">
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
            © {year} Go4Job. JobRadar est un produit Go4Job.
          </div>

          <div className="site-footer__copy">
            Contact: <strong>contact@go4jobapp.com</strong>
          </div>

          <div className="site-footer__note">{TRUST_LINE}</div>
        </div>
      </div>
    </footer>
  );
}