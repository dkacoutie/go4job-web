import { Link } from "react-router-dom";
import { usePageMeta } from "../lib/usePageMeta";
import {
  CC_LIMITS,
  CC_OFFERS,
  CC_PAYMENT_LINE,
  CC_SHOWN_DURATIONS,
  ccDurationWhatsappLink,
  ccDurationXof,
  CC_LINKS,
  ccPriceXof,
  ccQuestionWhatsappLink,
  ccDurationNote,
} from "./capcarriereContent";

const DOSSIER = CC_OFFERS.dossier;
const FIRST = CC_SHOWN_DURATIONS[0];
const LIMITE_DOSSIERS = CC_LIMITS.dossiersPerWeek;
const LIMITE_ENTRETIENS = CC_LIMITS.entretiensPerWeek;

export default function CapCarriereFormulePage() {
  usePageMeta({
    title: "Formule CapCarrière : une semaine, un mois ou 3 mois",
    description: `Jusqu'à ${LIMITE_DOSSIERS} dossiers au format du pays et ${LIMITE_ENTRETIENS} entraînements à l'entretien par semaine, avec une note de lecture par les logiciels de tri. Dès ${ccDurationXof(FIRST)} pour une semaine.`,
    path: CC_OFFERS.formule.path,
    site: "capcarriere",
  });

  return (
    <div className="cc-container cc-page">
      <p className="cc-eyebrow">Formule CapCarrière</p>
      <h1>Un dossier soigné pour chaque offre qui compte</h1>
      <p className="cc-lead">
        Une candidature à l'étranger ou dans une organisation internationale se joue rarement sur une seule offre.
        Pendant la durée de la formule, vous préparez jusqu'à {LIMITE_DOSSIERS} dossiers par semaine, un pour chaque
        offre qui vous intéresse, et vous vous entraînez avant vos entretiens.
      </p>

      <h2>Ce qui est compris, quelle que soit la durée</h2>
      <ul className="cc-list">
        <li>
          <strong>Jusqu'à {LIMITE_DOSSIERS} dossiers par semaine</strong> : pour chaque offre, votre CV remis au format du pays
          ou de l'organisation et une lettre écrite pour le poste, prêts en quelques minutes.
        </li>
        <li>
          <strong>Jusqu'à {LIMITE_ENTRETIENS} entraînements à l'entretien par semaine</strong> : des questions préparées pour le
          poste, vos réponses à voix haute, puis un retour écrit sur chacune. Vos notes sont gardées d'une séance
          à l'autre.
        </li>
        <li>
          <strong>Une note de lecture pour chaque CV</strong> : l'outil vérifie que les logiciels de tri des
          recruteurs lisent bien votre CV, et vous dit quoi corriger s'il bloque.
        </li>
      </ul>

      <h2>Choisissez la durée</h2>
      <div className="cc-cards cc-cards--three">
        {CC_SHOWN_DURATIONS.map((d) => {
          const main = d.code === "mois";
          return (
            <article key={d.code} className={main ? "cc-card cc-card--main" : "cc-card"}>
              {main && <p className="cc-card__flag">Conseillé</p>}
              <h3>{d.label}</h3>
              <p className="cc-price">
                <span className="cc-price__main">{ccDurationXof(d)}</span>
                <span className="cc-price__alt">ou {d.eur} € depuis l'étranger</span>
              </p>
              <p>{ccDurationNote(d)}</p>
              <ul className="cc-list cc-list--compact">
                <li>Tout ce qui est compris ci-dessus</li>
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
        Les limites comptent du lundi au dimanche : {LIMITE_DOSSIERS} dossiers et {LIMITE_ENTRETIENS} entraînements
        par semaine et par compte. Le compteur repart à zéro chaque lundi.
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
