import { Link } from "react-router-dom";
import { usePageMeta } from "../lib/usePageMeta";
import {
  CC_LIMITS,
  CC_OFFERS,
  CC_PAYMENT_LINE,
  CC_SHOWN_DURATIONS,
  ccDurationWhatsappLink,
  ccDurationXof,
  ccMonthlyXof,
  CC_LINKS,
  ccPriceXof,
  ccQuestionWhatsappLink,
  ccSavingPct,
} from "./capcarriereContent";

const DOSSIER = CC_OFFERS.dossier;
const FIRST = CC_SHOWN_DURATIONS[0];

export default function CapCarriereFormulePage() {
  usePageMeta({
    title: "Formule CapCarrière : candidatures illimitées pendant 1, 3 ou 6 mois",
    description: `Dossiers au format du pays, note de lecture par les logiciels de tri et entraînements à l'entretien sans limite de nombre. Dès ${ccDurationXof(FIRST)} pour un mois.`,
    path: CC_OFFERS.formule.path,
    site: "capcarriere",
  });

  return (
    <div className="cc-container cc-page">
      <p className="cc-eyebrow">Formule CapCarrière</p>
      <h1>Postulez autant que vous voulez, avec un dossier soigné à chaque fois</h1>
      <p className="cc-lead">
        Une candidature à l'étranger ou dans une organisation internationale se joue rarement sur une seule offre.
        Pendant toute la durée de la formule, vous préparez un dossier pour chaque offre qui vous intéresse et vous
        vous entraînez avant chaque entretien, sans compter.
      </p>

      <h2>Ce qui est compris, quelle que soit la durée</h2>
      <ul className="cc-list">
        <li>
          <strong>Des dossiers sans limite de nombre</strong> : pour chaque offre, votre CV remis au format du pays
          ou de l'organisation et une lettre écrite pour le poste, prêts en quelques minutes.
        </li>
        <li>
          <strong>Des entraînements à l'entretien sans limite de nombre</strong> : des questions préparées pour le
          poste, vos réponses à voix haute, puis un retour écrit sur chacune.
        </li>
        <li>
          <strong>Une note de lecture pour chaque CV</strong> : l'outil vérifie que les logiciels de tri des
          recruteurs lisent bien votre CV, et vous dit quoi corriger s'il bloque.
        </li>
      </ul>

      <h2>Choisissez la durée</h2>
      <div className="cc-cards cc-cards--three">
        {CC_SHOWN_DURATIONS.map((d) => {
          const saving = ccSavingPct(d);
          const main = d.months === 3;
          return (
            <article key={d.months} className={main ? "cc-card cc-card--main" : "cc-card"}>
              {main && <p className="cc-card__flag">Le plus choisi pour l'étranger</p>}
              <h3>{d.label}</h3>
              <p className="cc-price">
                <span className="cc-price__main">{ccDurationXof(d)}</span>
                <span className="cc-price__alt">ou {d.eur} € depuis l'étranger</span>
              </p>
              <p>
                {d.months > 1 ? `Soit ${ccMonthlyXof(d)}, ${saving} % de moins qu'au mois.` : "Pour une recherche courte."}
              </p>
              <ul className="cc-list cc-list--compact">
                {d.perks.length === 0 && <li>Tout ce qui est compris ci-dessus</li>}
                {d.perks.map((perk) => (
                  <li key={perk}>{perk}</li>
                ))}
              </ul>
              <div className="cc-card__actions">
                <a
                  className={main ? "cc-btn" : "cc-btn cc-btn--ghost"}
                  href={ccDurationWhatsappLink(d)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Choisir {d.label}
                </a>
              </div>
            </article>
          );
        })}
      </div>
      <p className="cc-note">
        Un seul paiement, sans renouvellement automatique. {CC_PAYMENT_LINE}
      </p>

      <h2>Avant d'envoyer, c'est vous qui relisez</h2>
      <p>
        L'outil travaille à partir de ce que vous lui donnez. Il n'invente ni diplôme, ni expérience, ni chiffre.
        Quand une information manque pour bien répondre à l'offre, il vous la demande au lieu de la deviner. Chaque
        dossier arrive avec une courte liste de points à vérifier, puis c'est vous qui l'envoyez.
      </p>
      <p>
        Pour éviter les abus, un compte prépare au plus {CC_LIMITS.dossiersPerDay} dossiers et{" "}
        {CC_LIMITS.entretiensPerDay} entraînements par jour. Un candidat sérieux n'atteint jamais ce plafond.
      </p>

      <h2>Vous cherchez un emploi en Côte d'Ivoire ?</h2>
      <p>
        Le <a href={CC_LINKS.pass}>pass JobRadar</a> suffit : il vous trouve les offres d'ici et prépare un message
        de candidature pour chacune. CapCarrière sert quand le recruteur attend un dossier complet aux codes d'un
        autre pays ou d'une organisation internationale.
      </p>

      <h2>Une seule offre en vue ?</h2>
      <p>
        Le <Link to={DOSSIER.path}>dossier pour une offre</Link> suffit, à {ccPriceXof(DOSSIER)}. Une question
        avant de choisir ?{" "}
        <a href={ccQuestionWhatsappLink()} target="_blank" rel="noopener noreferrer">
          Écrivez-nous sur WhatsApp
        </a>
        .
      </p>
    </div>
  );
}
