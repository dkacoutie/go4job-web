import { Link } from "react-router-dom";
import { usePageMeta } from "../lib/usePageMeta";
import {
  CC_LINKS,
  CC_OFFER_LIST,
  CC_OFFERS,
  CC_PAYMENT_LINE,
  ccOfferWhatsappLink,
  ccPriceEur,
  ccPriceXof,
} from "./capcarriereContent";
import CcPrice from "./CcPrice";

const TARGETS = [
  {
    title: "Un poste à l'étranger",
    text: "Un recruteur canadien ou français attend un CV à ses normes. Photo, âge, longueur, ordre des rubriques : les règles changent d'un pays à l'autre.",
  },
  {
    title: "Une ONG ou une organisation internationale",
    text: "Les Nations unies, la Banque mondiale ou une grande ONG ont leurs propres formulaires et leurs propres mots. Un CV classique y passe mal.",
  },
  {
    title: "Un concours ou une bourse",
    text: "Le dossier est lu par un jury, souvent avec une grille. Chaque pièce doit répondre à ce qu'elle demande, sans rien laisser au hasard.",
  },
  {
    title: "Une reconversion",
    text: "Votre expérience vient d'un autre métier. Il faut la présenter pour que le recruteur voie tout de suite ce qu'elle apporte au nouveau poste.",
  },
];

export default function CapCarriereHomePage() {
  usePageMeta({
    title: "Dossier de candidature pour l'étranger, les ONG et les concours",
    description:
      "CV au format du pays visé, lettre, profil LinkedIn et entraînement à l'entretien, relus par une personne. Pour les candidatures qui comptent.",
    path: "/",
    site: "capcarriere",
  });

  const dossier = CC_OFFERS.dossier;

  return (
    <>
      <section className="cc-hero">
        <div className="cc-container cc-hero__inner">
          <p className="cc-eyebrow">CapCarrière, par Go4Job</p>
          <h1>Pour les candidatures où un CV moyen coûte cher.</h1>
          <p className="cc-lead">
            Un poste au Canada, une offre des Nations unies, un concours, une bourse d'études. Ces dossiers sont lus
            de près, et chaque pays ou organisation a ses codes. CapCarrière prépare le vôtre selon ces codes, et une
            personne le relit avant que vous l'envoyiez.
          </p>
          <div className="cc-actions">
            <a className="cc-btn" href={ccOfferWhatsappLink("dossier")} target="_blank" rel="noopener noreferrer">
              Préparer mon dossier
            </a>
            <a className="cc-btn cc-btn--ghost" href="#offres">
              Voir les offres et les prix
            </a>
          </div>
        </div>
      </section>

      <section className="cc-section">
        <div className="cc-container">
          <h2>Les candidatures que nous préparons</h2>
          <div className="cc-cards cc-cards--targets">
            {TARGETS.map((target) => (
              <article key={target.title} className="cc-card">
                <h3>{target.title}</h3>
                <p>{target.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="cc-section cc-section--soft" id="offres">
        <div className="cc-container">
          <h2>Nos offres</h2>
          <p className="cc-sectionLead">
            Commencez par la relecture si votre CV existe déjà et que vous voulez savoir où il bloque. Prenez le
            dossier complet quand vous visez une offre précise.
          </p>
          <div className="cc-cards cc-cards--three">
            {CC_OFFER_LIST.map((offer) => (
              <article key={offer.code} className={offer.code === "dossier" ? "cc-card cc-card--main" : "cc-card"}>
                {offer.code === "dossier" && <p className="cc-card__flag">Le plus utile pour l'étranger</p>}
                <h3>{offer.name}</h3>
                <CcPrice offer={offer} />
                <p>{offer.summary}</p>
                <p className="cc-card__delay">Livré {offer.delay}.</p>
                <div className="cc-card__actions">
                  <a
                    className={offer.code === "dossier" ? "cc-btn" : "cc-btn cc-btn--ghost"}
                    href={ccOfferWhatsappLink(offer.code)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Commander sur WhatsApp
                  </a>
                  <Link className="cc-link" to={offer.path}>
                    Le détail
                  </Link>
                </div>
              </article>
            ))}
          </div>
          <p className="cc-note">{CC_PAYMENT_LINE}</p>
        </div>
      </section>

      <section className="cc-section">
        <div className="cc-container">
          <h2>Comment se passe un dossier complet</h2>
          <ol className="cc-steps">
            <li>
              <strong>Vous nous écrivez sur WhatsApp</strong> avec l'offre visée et votre CV actuel, en PDF ou en
              Word.
            </li>
            <li>
              <strong>Vous réglez {ccPriceXof(dossier)}</strong>, ou {ccPriceEur(dossier)} depuis l'étranger, par
              Mobile Money ou par carte.
            </li>
            <li>
              <strong>Nous préparons le CV, la lettre et le profil LinkedIn</strong> au format attendu par le pays
              ou l'organisation.
            </li>
            <li>
              <strong>Une personne relit l'ensemble</strong>, puis vous recevez les fichiers prêts à envoyer. Vous
              pouvez demander une correction.
            </li>
          </ol>
          <a className="cc-btn" href={ccOfferWhatsappLink("dossier")} target="_blank" rel="noopener noreferrer">
            Préparer mon dossier
          </a>
        </div>
      </section>

      <section className="cc-section cc-section--soft">
        <div className="cc-container cc-bridge">
          <div>
            <h2>Pas encore d'offre en vue ?</h2>
            <p>
              JobRadar réunit chaque jour les offres d'emploi de Côte d'Ivoire, de France, du Canada et d'ailleurs.
              Tout se lit gratuitement. Le <Link to="/guide-cv">guide CV gratuit</Link> vous aide aussi à corriger
              l'essentiel par vous-même.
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
