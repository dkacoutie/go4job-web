import { Link } from "react-router-dom";
import { usePageMeta } from "../lib/usePageMeta";
import { CC_OFFERS, CC_PAYMENT_LINE, ccPriceXof, ccQuestionWhatsappLink, ccReviewWhatsappLink } from "./capcarriereContent";
import CcPrice from "./CcPrice";

const OFFER = CC_OFFERS.relecture;

export default function CapCarriereRelecturePage() {
  usePageMeta({
    title: `Relecture de CV par une personne, ${ccPriceXof(OFFER)}`,
    description:
      "Envoyez votre CV sur WhatsApp. Une personne le lit en entier et vous renvoie les corrections à faire, avec des exemples de phrases.",
    path: "/relecture-cv",
    site: "capcarriere",
  });

  return (
    <div className="cc-container cc-page">
      <p className="cc-eyebrow">Relecture de CV</p>
      <h1>Votre CV relu par une personne, avec les corrections à faire</h1>
      <p className="cc-lead">
        Beaucoup de CV restent sans réponse alors que le profil correspond. Souvent, le recruteur ne trouve pas
        vite ce qu'il cherche, ou le logiciel de tri n'arrive pas à lire le fichier. La relecture sert à repérer ces
        blocages et à vous dire comment les lever.
      </p>

      <div className="cc-priceBox">
        <CcPrice offer={OFFER} />
        <p>
          Une relecture complète de votre CV, renvoyée {OFFER.delay}. {CC_PAYMENT_LINE}
        </p>
        <a className="cc-btn" href={ccReviewWhatsappLink()} target="_blank" rel="noopener noreferrer">
          Envoyer mon CV sur WhatsApp
        </a>
      </div>

      <h2>Ce que nous regardons</h2>
      <ul className="cc-list">
        <li>Ce qu'un recruteur voit dans les premières secondes, en haut de la page.</li>
        <li>Si les logiciels de tri des recruteurs peuvent lire votre fichier sans perdre d'information.</li>
        <li>La façon dont vous présentez vos expériences : ce que vous avez fait, et ce que ça a donné.</li>
        <li>Les fautes, les répétitions et tout ce qui fait perdre du temps au lecteur.</li>
      </ul>

      <h2>Ce que vous recevez</h2>
      <p>
        Une liste de corrections classées de la plus utile à la moins urgente. Pour les points importants, nous
        vous proposons une phrase que vous pouvez reprendre telle quelle ou adapter. Vous gardez la main sur votre
        CV : c'est vous qui faites les changements.
      </p>

      <h2>Vous visez une offre précise ?</h2>
      <p>
        Pour un poste à l'étranger, une organisation internationale ou un concours, le{" "}
        <Link to={CC_OFFERS.dossier.path}>dossier complet</Link> va plus loin : nous mettons votre CV au format
        attendu, puis nous préparons la lettre et le profil LinkedIn pour cette offre.
      </p>

      <h2>Avant de commander</h2>
      <p>
        Vous voulez d'abord voir les erreurs les plus courantes ? Le{" "}
        <Link to="/guide-cv">guide CV gratuit</Link> les explique, et vous pouvez corriger une bonne partie
        vous-même. Une question avant d'envoyer votre CV ?{" "}
        <a href={ccQuestionWhatsappLink()} target="_blank" rel="noopener noreferrer">
          Écrivez-nous sur WhatsApp
        </a>
        .
      </p>
    </div>
  );
}
