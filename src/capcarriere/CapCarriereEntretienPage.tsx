import { Link } from "react-router-dom";
import { usePageMeta } from "../lib/usePageMeta";
import { CC_LIMITS, CC_OFFERS, CC_PAYMENT_LINE, ccOfferWhatsappLink, ccQuestionWhatsappLink } from "./capcarriereContent";
import CcPrice from "./CcPrice";

const OFFER = CC_OFFERS.entretien;

export default function CapCarriereEntretienPage() {
  usePageMeta({
    title: "Entraînement à l'entretien, à voix haute depuis votre téléphone",
    description:
      "Des questions adaptées au poste, vos réponses à voix haute, puis un retour écrit sur chacune. Compris dans la formule CapCarrière.",
    path: OFFER.path,
    site: "capcarriere",
  });

  return (
    <div className="cc-container cc-page">
      <p className="cc-eyebrow">Entraînement à l'entretien</p>
      <h1>Répétez l'entretien avant le jour J, depuis votre téléphone</h1>
      <p className="cc-lead">
        Vous êtes convoqué, et vous savez que tout va se jouer sur quelques réponses. Nous vous posons les questions
        que ce recruteur a de bonnes chances de poser. Vous répondez à voix haute, en messages vocaux, comme le jour
        de l'entretien.
      </p>

      <div className="cc-priceBox">
        <CcPrice offer={CC_OFFERS.formule} />
        <p>
          L'entraînement est compris dans la <Link to={CC_OFFERS.formule.path}>formule CapCarrière</Link> : jusqu'à
          {CC_LIMITS.mois.entretiens} séances par mois, avec tout JobRadar. {CC_PAYMENT_LINE}
        </p>
        <a className="cc-btn" href={ccOfferWhatsappLink("formule")} target="_blank" rel="noopener noreferrer">
          Prendre la formule
        </a>
      </div>

      <h2>Comment ça se passe</h2>
      <ol className="cc-steps">
        <li>
          <strong>Vous nous envoyez l'offre</strong> et, si vous l'avez, la convocation.
        </li>
        <li>
          <strong>Vous recevez huit à douze questions</strong>, choisies pour ce poste et ce type de recruteur.
        </li>
        <li>
          <strong>Vous répondez à voix haute</strong>, depuis votre téléphone, une question après l'autre.
        </li>
        <li>
          <strong>Vous recevez un retour écrit</strong> sur chaque réponse : ce qui convainc, ce qui manque, et une
          façon de mieux le dire.
        </li>
      </ol>

      <h2>Pour quels entretiens</h2>
      <p>
        Un entretien avec un employeur à l'étranger, un entretien par compétences comme ceux des Nations unies et des
        grandes ONG, l'oral d'un concours ou d'une bourse. Il marche aussi pour un premier entretien en Côte d'Ivoire,
        si l'enjeu est important pour vous.
      </p>

      <h2>Vous n'avez pas encore de dossier prêt ?</h2>
      <p>
        La même <Link to={CC_OFFERS.formule.path}>formule</Link> prépare aussi le CV et la lettre pour chaque
        offre.
        Une question ?{" "}
        <a href={ccQuestionWhatsappLink()} target="_blank" rel="noopener noreferrer">
          Écrivez-nous sur WhatsApp
        </a>
        .
      </p>
    </div>
  );
}
