import { Link } from "react-router-dom";
import { usePageMeta } from "./lib/usePageMeta";
import { GUIDE_NAME, PRICES, TRUST_LINE, whatsappLink, whatsappOffersLink } from "./lib/jobradarVoice";
import { openGuide } from "./components/guide/guideEvents";
import { passPriceLabel } from "./lib/passPrice";
import "./ServicesPage.css";

// Remplace l'ancienne page des pass (audit du 11/12/2026) : les offres sont
// gratuites pour les candidats, les services payants viennent en plus.

export default function ServicesPage() {
  usePageMeta({
    title: "Services JobRadar : gratuit pour les candidats, relecture de CV, offres pour recruteurs",
    description:
      "JobRadar est gratuit pour chercher un emploi en Côte d'Ivoire. Relecture de CV par une personne et mise à la une des offres pour les recruteurs.",
    path: "/services",
  });

  return (
    <div className="services">
      <header className="services-head">
        <h1>Gratuit pour chercher. Un coup de main si tu en veux un.</h1>
        <p>
          Pour les candidats, JobRadar ne coûte rien : tu cherches, tu lis les offres en entier et tu crées
          autant d'alertes que tu veux. Les services ci-dessous viennent en plus, pour ceux qui veulent
          aller plus vite.
        </p>
      </header>

      <section className="services-grid" aria-label="Services">
        <article className="services-card services-card--free">
          <p className="services-card__label">Candidats</p>
          <h2>Gratuit</h2>
          <ul>
            <li>Toutes les offres de Côte d'Ivoire, lisibles sans compte</li>
            <li>Alertes par e-mail sur ton métier et ta ville</li>
            <li>Les nouvelles offres chaque matin sur WhatsApp</li>
            <li>Une candidature prête par semaine</li>
          </ul>
          <div className="services-card__actions">
            <Link className="btn btnPrimary" to="/offres">
              Voir les offres
            </Link>
            <a className="services-link" href={whatsappOffersLink()} target="_blank" rel="noopener noreferrer">
              Les offres sur WhatsApp
            </a>
          </div>
        </article>

        <article className="services-card" id="candidature-prete">
          <p className="services-card__label">Candidats</p>
          <h2>Candidature prête</h2>
          <p className="services-card__price">1 gratuite par semaine</p>
          <p>
            Pour une offre, je prépare l'e-mail complet : l'adresse du recruteur, l'objet avec la référence
            et un court message adapté au poste. Tu le relis, tu joins ton CV et tu l'envoies toi-même.
            Sept jours après, je te prépare la relance.
          </p>
          <p className="services-card__extra">
            <strong>Pass 30 jours</strong> : {passPriceLabel()} pour en préparer autant que tu veux, jusqu'à 30 par mois.
          </p>
          <div className="services-card__actions">
            <Link className="btn btnPrimary" to="/offres">
              Choisir une offre
            </Link>
            <Link className="services-link" to="/pass">
              Voir le pass
            </Link>
          </div>
        </article>

        <article className="services-card">
          <p className="services-card__label">Candidats</p>
          <h2>Relecture de CV</h2>
          <p className="services-card__price">{PRICES.cvReview}</p>
          <p>
            Tu nous envoies ton CV sur WhatsApp. Une personne le lit en entier et te renvoie la liste des
            corrections à faire, avec des exemples de phrases. On t'explique comment payer quand tu nous écris.
          </p>
          <div className="services-card__actions">
            <a
              className="btn btnPrimary"
              href={whatsappLink("Bonjour JobRadar, je voudrais faire relire mon CV.")}
              target="_blank"
              rel="noopener noreferrer"
            >
              Envoyer mon CV
            </a>
            <Link className="services-link" to="/cv-ats">
              Le guide CV gratuit
            </Link>
          </div>
        </article>

        <article className="services-card" id="recruteurs">
          <p className="services-card__label">Recruteurs</p>
          <h2>Publier une offre</h2>
          <p className="services-card__price">Gratuit</p>
          <p>
            Envoie-nous ton annonce sur WhatsApp ou par e-mail. On la met en ligne et elle part dans les
            alertes des candidats concernés.
          </p>
          <p className="services-card__extra">
            <strong>À la une</strong> : ton offre passe devant les autres dans les résultats.{" "}
            {PRICES.featuredOffer} l'offre, ou {PRICES.featuredPack} les cinq.
          </p>
          <div className="services-card__actions">
            <a
              className="btn btnPrimary"
              href={whatsappLink("Bonjour JobRadar, je veux publier une offre d'emploi.")}
              target="_blank"
              rel="noopener noreferrer"
            >
              Publier sur WhatsApp
            </a>
            <Link className="services-link" to="/contact">
              Écrire par e-mail
            </Link>
          </div>
        </article>
      </section>

      <section className="services-note">
        <h2>Tu avais acheté un pass ?</h2>
        <p>
          Les offres sont maintenant ouvertes à tout le monde. Jusqu'à la fin de ton pass, tu prépares des
          candidatures prêtes sans limite (30 par mois). Ton compte, tes offres sauvegardées et tes alertes
          restent en place. Pour toute question,{" "}
          <Link to="/contact">écris-nous</Link>.
        </p>
      </section>

      <section className="services-trust">
        <p>{TRUST_LINE}</p>
        <button type="button" className="btn" onClick={() => openGuide()}>
          Une question ? Demande à {GUIDE_NAME}
        </button>
      </section>
    </div>
  );
}
