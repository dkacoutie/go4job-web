import { Link } from "react-router-dom";
import { usePageMeta } from "../lib/usePageMeta";
import {
  CC_DURATIONS,
  CC_LIMITS,
  CC_OFFERS,
  CC_PAYMENT_LINE,
  ccDurationXof,
  ccRechargeLine,
  ccOfferWhatsappLink,
  ccPriceXof,
  ccQuestionWhatsappLink,
} from "./capcarriereContent";
import CcPrice from "./CcPrice";

const OFFER = CC_OFFERS.dossier;

const FORMATS = [
  {
    name: "France",
    text: "Une page, deux si l'expérience est longue. Un titre clair en haut, la photo devient facultative, et ni l'âge ni la situation familiale ne sont attendus.",
  },
  {
    name: "Canada et Québec",
    text: "Pas de photo, pas de date de naissance, pas de situation familiale. Deux pages sont admises si chaque ligne montre un résultat.",
  },
  {
    name: "Belgique et Suisse",
    text: "Proches du modèle français, avec des usages à part : en Suisse, la photo et le permis de séjour figurent souvent sur le CV.",
  },
  {
    name: "Europass",
    text: "Le modèle commun de l'Union européenne, demandé par certains programmes, bourses et organismes publics.",
  },
  {
    name: "Nations unies et grandes ONG",
    text: "Un formulaire en ligne rempli rubrique par rubrique, et des compétences décrites avec des exemples précis. L'entretien suit souvent la même grille.",
  },
];

export default function CapCarriereDossierPage() {
  usePageMeta({
    title: "Dossier pour une offre : CV au format du pays et lettre",
    description:
      "Pour un poste à l'étranger, une organisation internationale ou un concours : CV au format attendu et lettre écrite pour l'offre, prêts en quelques minutes.",
    path: OFFER.path,
    site: "capcarriere",
  });

  return (
    <div className="cc-container cc-page">
      <p className="cc-eyebrow">Dossier pour une offre</p>
      <h1>Un dossier préparé pour une offre précise, aux normes de ceux qui vont le lire</h1>
      <p className="cc-lead">
        Vous nous donnez l'offre et votre CV actuel. L'outil vous rend un CV au format du pays ou de
        l'organisation et une lettre écrite pour ce poste. Vous les relisez avant de les envoyer.
      </p>

      <div className="cc-priceBox">
        <CcPrice offer={CC_OFFERS.formule} />
        <p>
          Le dossier est compris dans la <Link to={CC_OFFERS.formule.path}>formule CapCarrière</Link> : jusqu'à{" "}
          {CC_LIMITS.mois.dossiers} dossiers par mois, prêts {OFFER.delay}, que vous relisez et corrigez vous-même
          avant l'envoi. Tout JobRadar est compris. {CC_PAYMENT_LINE}
        </p>
        <a className="cc-btn" href={ccOfferWhatsappLink("formule")} target="_blank" rel="noopener noreferrer">
          Choisir la formule sur WhatsApp
        </a>
      </div>

      <h2>Ce que vous recevez</h2>
      <ul className="cc-list">
        <li>
          <strong>Le CV</strong>, remis au format attendu et réorganisé pour que le lecteur trouve vite ce que
          l'offre demande. Vous le recevez en Word et en PDF.
        </li>
        <li>
          <strong>La lettre</strong>, écrite pour ce poste, avec des exemples tirés de votre parcours.
        </li>
        <li>
          <strong>Une note de lecture</strong> qui dit si les logiciels de tri des recruteurs lisent bien votre CV,
          et quoi corriger sinon.
        </li>
        <li>
          <strong>La liste des points à vérifier</strong> avant l'envoi : les informations à confirmer et celles
          qui manquent encore.
        </li>
      </ul>

      <h2>Les formats que nous connaissons</h2>
      <div className="cc-formats">
        {FORMATS.map((format) => (
          <div key={format.name} className="cc-format">
            <h3>{format.name}</h3>
            <p>{format.text}</p>
          </div>
        ))}
      </div>
      <p>
        Vous visez un autre pays ou un concours précis ? L'outil vous indique avant le paiement s'il connaît ses
        règles.
      </p>

      <h2>Ce que nous ne faisons pas</h2>
      <p>
        L'outil n'invente ni diplôme, ni expérience, ni chiffre, et il n'envoie rien à votre place. Personne ne peut vous
        promettre un poste ou un visa : un bon dossier augmente vos chances d'être lu, la suite dépend du recruteur.
      </p>

      <h2>Vous postulez à plusieurs offres ?</h2>
      <p>
        La <Link to={CC_OFFERS.formule.path}>formule CapCarrière</Link> vous laisse préparer jusqu'à{" "}
        {CC_LIMITS.mois.dossiers} dossiers et {CC_LIMITS.mois.entretiens} entraînements par mois. Elle coûte{" "}
        {ccPriceXof(CC_OFFERS.formule)} pour un mois, ou {ccDurationXof(CC_DURATIONS[0])} pour une semaine avec{" "}
        {CC_LIMITS.semaine.dossiers} dossiers. Si vous avez tout utilisé, une recharge coûte{" "}
        {ccRechargeLine()}.
      </p>

      <h2>Et après le dossier ?</h2>
      <p>
        Si vous êtes convoqué, l'<Link to={CC_OFFERS.entretien.path}>entraînement à l'entretien</Link> vous fait
        répéter sur les questions probables du poste. Une question avant de commander ?{" "}
        <a href={ccQuestionWhatsappLink()} target="_blank" rel="noopener noreferrer">
          Écrivez-nous sur WhatsApp
        </a>
        .
      </p>
    </div>
  );
}
