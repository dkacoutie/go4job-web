import { Link } from "react-router-dom";
import { usePageMeta } from "../lib/usePageMeta";
import {
  CC_LIMITS,
  CC_OFFERS,
  CC_PAYMENT_LINE,
  ccOfferWhatsappLink,
  ccPriceXof,
  ccQuestionWhatsappLink,
} from "./capcarriereContent";
import CcPrice from "./CcPrice";

const OFFER = CC_OFFERS.formule;
const DOSSIER = CC_OFFERS.dossier;

export default function CapCarriereFormulePage() {
  usePageMeta({
    title: "Formule 30 jours : dossiers, LinkedIn et entraînement à l'entretien",
    description: `Jusqu'à ${CC_LIMITS.formuleDossiers} dossiers de candidature, votre profil LinkedIn et ${CC_LIMITS.formuleEntretiens} entraînements à l'entretien pendant 30 jours, pour ${ccPriceXof(OFFER)}.`,
    path: OFFER.path,
    site: "capcarriere",
  });

  return (
    <div className="cc-container cc-page">
      <p className="cc-eyebrow">Formule 30 jours</p>
      <h1>Un mois pour postuler sérieusement, du dossier à l'entretien</h1>
      <p className="cc-lead">
        Une candidature à l'étranger ou dans une organisation internationale se joue rarement sur une seule offre.
        La formule vous accompagne pendant 30 jours sur plusieurs candidatures, avec la même personne qui relit vos
        dossiers.
      </p>

      <div className="cc-priceBox">
        <CcPrice offer={OFFER} />
        <p>
          Un seul paiement pour 30 jours, sans renouvellement automatique. {CC_PAYMENT_LINE}
        </p>
        <a className="cc-btn" href={ccOfferWhatsappLink("formule")} target="_blank" rel="noopener noreferrer">
          Prendre la formule sur WhatsApp
        </a>
      </div>

      <h2>Ce qui est compris</h2>
      <ul className="cc-list">
        <li>
          <strong>Jusqu'à {CC_LIMITS.formuleDossiers} dossiers</strong>, un par offre : le CV au format du pays ou de
          l'organisation et la lettre, relus par une personne et livrés {DOSSIER.delay}.
        </li>
        <li>
          <strong>Votre profil LinkedIn</strong> : le titre, le résumé et les expériences, prêts à copier dans votre
          compte.
        </li>
        <li>
          <strong>{CC_LIMITS.formuleEntretiens} entraînements à l'entretien</strong> sur WhatsApp, avec un retour
          écrit sur chaque réponse.
        </li>
      </ul>

      <h2>Pourquoi une limite</h2>
      <p>
        Chaque dossier est relu par une personne, et cette relecture prend du temps. La limite garantit que le
        troisième dossier du mois est soigné comme le premier. Trois dossiers à l'unité coûteraient{" "}
        {ccPriceXof({ ...DOSSIER, xof: DOSSIER.xof * CC_LIMITS.formuleDossiers })} : la formule revient moins cher
        dès le deuxième.
      </p>

      <h2>Une seule offre en vue ?</h2>
      <p>
        Le <Link to={DOSSIER.path}>dossier pour une offre</Link> suffit. Une question avant de choisir ?{" "}
        <a href={ccQuestionWhatsappLink()} target="_blank" rel="noopener noreferrer">
          Écrivez-nous sur WhatsApp
        </a>
        .
      </p>
    </div>
  );
}
