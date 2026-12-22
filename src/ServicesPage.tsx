import { Link } from "react-router-dom";
import { GlobalDreamsCard } from "./components/GlobalDreamsServices";
import { GLOBAL_DREAMS_PRODUCTS } from "./lib/globalDreamsProducts";
import { usePageMeta } from "./lib/usePageMeta";
import { GUIDE_NAME, PRICES, FEATURED_PRICE_LINE, TRUST_LINE, whatsappOffersLink } from "./lib/jobradarVoice";
import { openGuide } from "./components/guide/guideEvents";
import { passPriceLabel } from "./lib/passPrice";
import "./ServicesPage.css";

const FACTURION = GLOBAL_DREAMS_PRODUCTS.find((p) => p.id === "facturion")!;

// Remplace l'ancienne page des pass (audit du 11/12/2026) : les offres sont
// gratuites pour les candidats, les services payants viennent en plus.

export default function ServicesPage() {
  usePageMeta({
    title: "Services JobRadar : gratuit pour les candidats, guide CV, offres pour recruteurs",
    description:
      "JobRadar est gratuit pour chercher un emploi, dans tous les pays couverts. Guide CV gratuit, candidatures prêtes et mise à la une des offres pour les recruteurs.",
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
            <li>Toutes les offres de tous les pays couverts, lisibles sans compte</li>
            <li>Alertes par e-mail sur ton métier et ta ville</li>
            <li>Les nouvelles offres plusieurs fois par semaine sur WhatsApp</li>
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
            <strong>Pass 30 jours</strong> : {passPriceLabel()} pour en préparer jusqu'à 30 par mois.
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
          <h2>Guide CV gratuit</h2>
          <p className="services-card__price">Gratuit</p>
          <p>
            Le guide te montre ce qui empêche un recruteur ou son logiciel de tri de bien lire ton CV, avec des
            exemples de phrases à reprendre. Tu corriges ton CV toi-même, à ton rythme.
          </p>
          <div className="services-card__actions">
            <Link className="btn btnPrimary" to="/cv-ats">
              Lire le guide
            </Link>
          </div>
        </article>

        <article className="services-card" id="recruteurs">
          <p className="services-card__label">Recruteurs</p>
          <h2>Publier une offre</h2>
          <p className="services-card__price">Gratuit</p>
          <p>
            Dans l'espace recruteur, vous collez vos TDR ou votre fiche de poste, {GUIDE_NAME} en fait une offre claire,
            vous corrigez et vous publiez. Elle part ensuite dans les alertes des candidats concernés.
          </p>
          <p className="services-card__extra">
            <strong>À la une</strong> : pendant {PRICES.featuredDays} jours, votre offre s'affiche en tête de l'accueil,
            des recherches et des pages ville, avec le badge « À la une », et nous la partageons sur Facebook et
            WhatsApp. {FEATURED_PRICE_LINE}, paiement unique. Moins de {PRICES.featuredGuaranteeViews} vues :{" "}
            {PRICES.featuredGuaranteeDays} jours de plus offerts.
          </p>
          <div className="services-card__actions">
            <Link className="btn btnPrimary" to="/recruteurs">
              Publier une offre
            </Link>
          </div>
        </article>
      </section>

      <section className="gd-context" aria-labelledby="gd-facturion-title">
        <h2 id="gd-facturion-title" className="gd-context__title">Tu vends aussi à ton compte ?</h2>
        <p className="gd-context__lead">
          En attendant le bon poste, ou à côté de ton travail, Facturion t'aide à faire tes factures et à
          suivre ce que tes clients te doivent.
        </p>
        <GlobalDreamsCard product={FACTURION} place="page-services" />
      </section>

      <section className="services-note">
        <h2>Tu avais acheté un pass ?</h2>
        <p>
          Les offres sont maintenant ouvertes à tout le monde. Jusqu'à la fin de ton pass, tu prépares jusqu'à
          30 candidatures prêtes. Ton compte, tes offres sauvegardées et tes alertes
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
