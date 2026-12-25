import { Link } from "react-router-dom";
import { usePageMeta } from "../lib/usePageMeta";
import {
  CC_LINKS,
  CC_OFFER_LIST,
  CC_OFFERS,
  CC_PAYMENT_LINE,
  CC_SHOWN_DURATIONS,
  ccDurationXof,
  ccOfferWhatsappLink,
  CC_EEF,
  ccEefPriceXof,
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
      "CV au format du pays visé, lettre et entraînement à l'entretien, préparés selon les codes du recruteur. À la semaine, au mois ou sur 3 mois, avec tout JobRadar, dès 2 900 FCFA.",
    path: "/",
    site: "capcarriere",
  });


  return (
    <>
      <section className="cc-hero">
        <div className="cc-container cc-hero__inner">
          <p className="cc-eyebrow">CapCarrière, par Go4Job</p>
          <h1>Pour les candidatures où un CV moyen coûte cher.</h1>
          <p className="cc-lead">
            Un poste au Canada, une offre des Nations unies, un concours, une bourse d'études. Ces dossiers sont lus
            de près, et chaque pays ou organisation a ses codes. CapCarrière prépare le vôtre selon ces codes, comme
            le ferait un recruteur qui connaît le pays. Vous relisez, puis vous l'envoyez.
          </p>
          <div className="cc-priceBox" style={{ margin: "16px 0" }}>
            <p style={{ margin: 0 }}>
              <strong>Nouveau : le pack Études en France.</strong> Projet d'études, texte de chaque vœu, CV et
              entraînement à l'entretien, pour {ccEefPriceXof()}. Essai gratuit de l'entretien.
            </p>
            <Link className="cc-btn cc-btn--small" to={CC_EEF.path} style={{ marginTop: 10 }}>
              Découvrir le pack
            </Link>
          </div>
          <div className="cc-actions">
            <Link className="cc-btn" to={CC_OFFERS.formule.path}>
              Voir la formule
            </Link>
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
            La formule prépare jusqu'à 40 dossiers par mois, pour une semaine, un mois ou 3 mois, et comprend tout
            JobRadar pour la même durée. Sur 3 mois, le mois coûte moins cher.
          </p>
          <div className="cc-cards">
            {CC_OFFER_LIST.map((offer) => (
              <article key={offer.code} className={offer.code === "formule" ? "cc-card cc-card--main" : "cc-card"}>
                {offer.code === "formule" && <p className="cc-card__flag">Dès {ccDurationXof(CC_SHOWN_DURATIONS[0])} la semaine</p>}
                <h3>{offer.name}</h3>
                <CcPrice offer={offer} />
                {offer.code === "formule" && (
                  <p className="cc-card__delay">
                    Aussi sur {CC_SHOWN_DURATIONS.filter((d) => d.code !== "mois").map((d) => `${d.label} (${ccDurationXof(d)})`).join(" et ")}.
                  </p>
                )}
                <p>{offer.summary}</p>
                <p className="cc-card__delay">{offer.cardDelay}</p>
                <div className="cc-card__actions">
                  <a
                    className={offer.code === "formule" ? "cc-btn" : "cc-btn cc-btn--ghost"}
                    href={ccOfferWhatsappLink(offer.code)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {offer.code === "formule" ? "Prendre la formule" : "Commander sur WhatsApp"}
                  </a>
                  <Link className="cc-link" to={offer.path}>
                    {offer.code === "formule" ? "Voir les durées" : "Le détail"}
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
          <h2>Comment se prépare un dossier</h2>
          <ol className="cc-steps">
            <li>
              <strong>Vous donnez l'offre visée et votre CV actuel</strong>, en PDF ou en Word, avec le pays ou
              l'organisation qui recrute.
            </li>
            <li>
              <strong>L'outil vous pose les questions qui manquent</strong> : un résultat chiffré, une langue, une
              date. Il n'invente rien à votre place.
            </li>
            <li>
              <strong>Il prépare le CV et la lettre</strong> au format attendu, avec une note de lecture par les
              logiciels de tri des recruteurs.
            </li>
            <li>
              <strong>Vous relisez la liste des points à vérifier</strong>, vous corrigez si besoin, puis vous
              envoyez votre candidature vous-même.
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
