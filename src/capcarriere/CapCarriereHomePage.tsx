import { Link } from "react-router-dom";
import { usePageMeta } from "../lib/usePageMeta";
import { listCareerArticles } from "../lib/careerArticlesContent";
import { jobradarHref } from "../lib/brand";
import { CC_LINKS, CC_PRICES, ccReviewWhatsappLink } from "./capcarriereContent";

export default function CapCarriereHomePage() {
  usePageMeta({
    title: "Préparer sa candidature : relecture de CV et e-mail prêt à envoyer",
    description:
      "Une personne relit votre CV et vous dit quoi corriger. Pour chaque offre, CapCarrière vous prépare aussi l'e-mail de candidature.",
    path: "/",
    site: "capcarriere",
  });

  const latestArticle = listCareerArticles(false)[0];

  return (
    <>
      <section className="cc-hero">
        <div className="cc-container cc-hero__inner">
          <p className="cc-eyebrow">CapCarrière, par Go4Job</p>
          <h1>Un recruteur passe quelques secondes sur votre CV. Donnez-lui envie de lire la suite.</h1>
          <p className="cc-lead">
            CapCarrière vous aide à préparer vos candidatures. Une personne relit votre CV et vous dit
            précisément quoi corriger. Quand une offre vous plaît, vous pouvez aussi recevoir l'e-mail de
            candidature déjà rédigé.
          </p>
          <div className="cc-actions">
            <a className="cc-btn" href={ccReviewWhatsappLink()} target="_blank" rel="noopener noreferrer">
              Faire relire mon CV
            </a>
            <Link className="cc-btn cc-btn--ghost" to="/guide-cv">
              Le guide CV gratuit
            </Link>
          </div>
          <p className="cc-hero__note">
            Relecture : {CC_PRICES.cvReview}. On vous explique comment payer quand vous nous écrivez.
          </p>
        </div>
      </section>

      <section className="cc-section">
        <div className="cc-container">
          <h2>Ce que CapCarrière fait pour vous</h2>
          <div className="cc-cards">
            <article className="cc-card cc-card--main">
              <p className="cc-card__price">{CC_PRICES.cvReview}</p>
              <h3>Relecture de CV</h3>
              <p>
                Envoyez votre CV sur WhatsApp. Une personne le lit en entier et vous renvoie les corrections à
                faire, avec des exemples de phrases à reprendre.
              </p>
              <div className="cc-card__actions">
                <a className="cc-btn" href={ccReviewWhatsappLink()} target="_blank" rel="noopener noreferrer">
                  Envoyer mon CV
                </a>
                <Link className="cc-link" to="/relecture-cv">
                  Comment ça se passe
                </Link>
              </div>
            </article>

            <article className="cc-card">
              <p className="cc-card__price">1 gratuite par semaine</p>
              <h3>Candidature prête</h3>
              <p>
                Choisissez une offre sur JobRadar. Vous recevez l'e-mail complet, avec l'adresse du recruteur et
                un message adapté au poste. Vous le relisez, vous joignez votre CV et vous l'envoyez vous-même.
              </p>
              <div className="cc-card__actions">
                <a className="cc-btn cc-btn--ghost" href={CC_LINKS.offers}>
                  Choisir une offre
                </a>
                <a className="cc-link" href={CC_LINKS.readyApplication}>
                  En savoir plus
                </a>
              </div>
            </article>

            <article className="cc-card">
              <p className="cc-card__price">Gratuit</p>
              <h3>Le guide « Votre CV mérite d'être lu »</h3>
              <p>
                Pourquoi un CV reste sans réponse, et ce qu'il faut corriger en premier. Le guide arrive sur
                WhatsApp ou par e-mail.
              </p>
              <div className="cc-card__actions">
                <Link className="cc-btn cc-btn--ghost" to="/guide-cv">
                  Recevoir le guide
                </Link>
              </div>
            </article>

            <article className="cc-card">
              <p className="cc-card__price">Gratuit</p>
              <h3>Des conseils chaque semaine</h3>
              <p>
                Un nouvel article paraît chaque semaine sur le blog de JobRadar.
                {latestArticle ? <> Le dernier : « {latestArticle.title} ».</> : null}
              </p>
              <div className="cc-card__actions">
                <a
                  className="cc-btn cc-btn--ghost"
                  href={latestArticle ? jobradarHref(`/conseils-carriere/${latestArticle.slug}`) : CC_LINKS.blog}
                >
                  Lire l'article
                </a>
                <a className="cc-link" href={CC_LINKS.blog}>
                  Tous les conseils
                </a>
              </div>
            </article>
          </div>
        </div>
      </section>

      <section className="cc-section cc-section--soft">
        <div className="cc-container">
          <h2>Comment se passe une relecture</h2>
          <ol className="cc-steps">
            <li>
              <strong>Vous envoyez votre CV sur WhatsApp</strong>, en PDF ou en Word.
            </li>
            <li>
              <strong>On vous indique comment payer</strong> les {CC_PRICES.cvReview}.
            </li>
            <li>
              <strong>Une personne lit votre CV en entier</strong>, avec le regard d'un recruteur qui en reçoit
              des dizaines.
            </li>
            <li>
              <strong>Vous recevez la liste des corrections</strong>, dans l'ordre où les faire, avec des exemples
              de phrases.
            </li>
          </ol>
          <a className="cc-btn" href={ccReviewWhatsappLink()} target="_blank" rel="noopener noreferrer">
            Faire relire mon CV
          </a>
        </div>
      </section>

      <section className="cc-section">
        <div className="cc-container cc-bridge">
          <div>
            <h2>Vous cherchez encore des offres ?</h2>
            <p>
              JobRadar réunit chaque jour les offres d'emploi de Côte d'Ivoire et d'ailleurs. Tout se lit
              gratuitement, sans créer de compte.
            </p>
          </div>
          <a className="cc-btn cc-btn--ghost" href={CC_LINKS.offers}>
            Voir les offres sur JobRadar
          </a>
        </div>
      </section>
    </>
  );
}
