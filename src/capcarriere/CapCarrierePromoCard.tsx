import { GUIDE_AVATAR_URL, GUIDE_NAME } from "../lib/jobradarVoice";
import { CC_OFFERS, ccPriceEur, ccPriceXof } from "./capcarriereContent";
import { capcarriereHref, highStakesReason, isCapCarrierePromoOn, promoMessage } from "./capcarrierePromo";

type Props = {
  job: { title?: string | null; company_name?: string | null; country?: string | null };
};

/**
 * Proposition CapCarriere sous une offre a gros enjeu, dite par Ama.
 * N'affiche rien tant que la proposition n'est pas activee (capcarrierePromo.ts).
 */
export default function CapCarrierePromoCard({ job }: Props) {
  if (!isCapCarrierePromoOn()) return null;
  const reason = highStakesReason(job);
  if (!reason) return null;

  const formule = CC_OFFERS.formule;

  return (
    <aside className="jobDetail__guide ccPromo" aria-label={`Proposition de ${GUIDE_NAME}`}>
      <span className="jobDetail__guideAvatar" aria-hidden="true">
        <img src={GUIDE_AVATAR_URL} alt="" className="ama-avatarImg" width={34} height={34} decoding="async" />
      </span>
      <div>
        <p>{promoMessage(reason)}</p>
        <p className="ccPromo__price">
          Jusqu'à 40 dossiers par mois et tout JobRadar : {ccPriceXof(formule)} le mois, ou {ccPriceEur(formule)} depuis l'étranger.
        </p>
        <div className="jobDetail__guideActions">
          <a
            className="jobDetail__textBtn"
            href={capcarriereHref(formule.path)}
            target="_blank"
            rel="noopener noreferrer"
          >
            Voir la formule
          </a>
          <a
            className="jobDetail__textBtn"
            href={capcarriereHref(CC_OFFERS.entretien.path)}
            target="_blank"
            rel="noopener noreferrer"
          >
            M'entraîner à l'entretien
          </a>
        </div>
      </div>
    </aside>
  );
}
