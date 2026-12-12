import { ccPriceEur, ccPriceXof, type CcOffer } from "./capcarriereContent";

/** Les deux prix d'une offre : FCFA en zone franc CFA, euros depuis l'étranger. */
export default function CcPrice({ offer }: { offer: CcOffer }) {
  return (
    <p className="cc-price">
      <span className="cc-price__main">{ccPriceXof(offer)}</span>
      <span className="cc-price__alt">ou {ccPriceEur(offer)} depuis l'étranger</span>
    </p>
  );
}
