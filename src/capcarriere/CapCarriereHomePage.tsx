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
      "CV au format du pays visé, lettre et entraînement à l'entretien, sans limite pendant 1, 3 ou 6 mois, avec des relectures par une personne. Dès 9 900 FCFA.",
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
            La formule vous laisse postuler autant que vous voulez, sur 1, 3 ou 6 mois. Plus la durée est longue,
            moins le mois coûte cher. Si vous n'avez qu'une offre en vue, un dossier relu suffit.
          </p>
          <div className="cc-cards cc-cards--two">
            {CC_OFFER_LIST.map((offer) => (
              <article key={offer.code} className={offer.code === "formule" ? "cc-card cc-card--main" : "cc-card"}>
                {offer.code === "formule" && <p className="cc-card__flag">Candidatures illimitées</p>}
                <h3>{offer.name}</h3>
                <CcPrice offer={offer} />
                {offer.code === "formule" && (
                  <p className="cc-card__delay">
                    Aussi sur {CC_SHOWN_DURATIONS.slice(1).map((d) => `${d.label} (${ccDurationXof(d)})`).join(" et ")}.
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
          <h2>Comment se passe un dossier relu</h2>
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
              <strong>Nous préparons le CV et la lettre</strong> au format attendu par le pays ou
              l'organisation.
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
