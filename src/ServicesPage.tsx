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
      "JobRadar est gratuit pour chercher un emploi, dans tous les pays couverts. Guide CV gratuit, e-mails aux recruteurs écrits par Ama et mise à la une des offres pour les recruteurs.",
    path: "/services",
  });

  return (
    <div className="services">
      <header className="services-head">
        <h1>Gratuit pour chercher. Un coup de main si tu en veux un.</h1>
        <p>
          Chercher, lire les offres, postuler et recevoir les nouvelles par e-mail : tout ça est gratuit. Le reste est là si tu veux aller plus vite.
        </p>
      </header>

      <section className="services-grid" aria-label="Services">
        <article className="services-card services-card--free">
          <p className="services-card__label">Candidats</p>
          <h2>Gratuit</h2>
          <ul>
            <li>Toutes les offres, sans compte</li>
            <li>Les nouvelles offres de ton métier, le matin par e-mail</li>
            <li>Des offres de Côte d'Ivoire sur la chaîne WhatsApp</li>
            <li>Un e-mail au recruteur écrit par Ama chaque semaine</li>
          </ul>
          <div className="services-card__actions">
            <Link className="btn btnPrimary" to="/offres">
              Voir les offres
            </Link>
            <a className="services-link" href={whatsappOffersLink()} target="_blank" rel="noopener noreferrer">
              La chaîne WhatsApp
            </a>
          </div>
        </article>

        <article className="services-card" id="candidature-prete">
          <p className="services-card__label">Candidats</p>
          <h2>Ama écrit ton e-mail au recruteur</h2>
          <p className="services-card__price">Gratuit pour une offre par semaine</p>
          <p>
            Tu choisis une offre. J'écris l'e-mail : l'objet, un court message adapté au poste, et l'adresse quand l'annonce la donne. Tu le relis, tu joins ton CV et tu l'envoies toi-même. Sept jours après, je te donne le message pour relancer.
          </p>
          <p className="services-card__extra">
            <strong>Pass 30 jours</strong> : {passPriceLabel()} pour 30 e-mails en 30 jours.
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
            Il te montre ce qui empêche un recruteur ou son logiciel de bien lire ton CV, avec des phrases à reprendre.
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
            Dans l'espace recruteur, vous collez votre fiche de poste, {GUIDE_NAME} en fait une offre claire, vous corrigez et vous publiez. Les candidats de ce métier la reçoivent ensuite par e-mail.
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
          Les offres sont maintenant ouvertes à tout le monde. Tant que ton pass est actif, Ama écrit pour toi 30 e-mails aux recruteurs tous les 30 jours. Ton compte, tes offres sauvegardées et tes alertes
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
