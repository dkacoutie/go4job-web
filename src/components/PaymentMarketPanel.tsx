import { type PaymentMarket, type PaymentMarketResolution } from "../lib/paymentMarket";

const PAYMENT_PREFERENCE_ERROR_MESSAGE =
  "Ton choix n'est pas enregistré. Tu peux continuer quand même.";

type PaymentMarketPanelProps = {
  resolution: PaymentMarketResolution;
  loading: boolean;
  savingPreference: boolean;
  error: string | null;
  canPersistPreference: boolean;
  onSelect: (market: PaymentMarket) => Promise<unknown>;
};

function sourceLabel(source: PaymentMarketResolution["source"]) {
  switch (source) {
    case "payment_preference":
      return "choix enregistré";
    case "last_successful_payment":
      return "dernier paiement confirmé";
    case "country_code":
      return "pays de profil";
    case "geoip_locale":
      return "localisation";
    case "xof_default":
    default:
      return "par défaut";
  }
}

export default function PaymentMarketPanel({
  resolution,
  loading,
  savingPreference,
  error,
  canPersistPreference,
  onSelect,
}: PaymentMarketPanelProps) {
  const isBusy = loading || savingPreference;

  return (
    <section className="payment-market-panel" aria-label="Devise d'affichage">
      <div className="payment-market-panel__head">
        <div>
          <div className="payment-market-panel__eyebrow">Afficher les prix en</div>
          <div className="payment-market-panel__title">{resolution.market === "eur" ? "EUR" : "XOF"}</div>
        </div>
        <div className="payment-market-panel__source">{sourceLabel(resolution.source)}</div>
      </div>

      <div className="payment-market-panel__choices" role="group" aria-label="Afficher les prix en">
        <button
          type="button"
          className={`payment-market-panel__choice ${resolution.market === "eur" ? "is-active" : ""}`}
          onClick={() => void onSelect("eur")}
          disabled={isBusy}
        >
          EUR
        </button>
        <button
          type="button"
          className={`payment-market-panel__choice ${resolution.market === "xof" ? "is-active" : ""}`}
          onClick={() => void onSelect("xof")}
          disabled={isBusy}
        >
          XOF
        </button>
      </div>

      <p className="payment-market-panel__note">
        {resolution.market === "eur"
          ? "Le prix en euros est un équivalent. Le paiement se fait en francs CFA, et tu vois le montant exact avant de confirmer."
          : "Le paiement se fait en francs CFA. Tu vois le montant exact avant de confirmer."}
      </p>

      {!canPersistPreference && (
        <p className="payment-market-panel__note">
          Ton choix est gardé pour cette visite.
        </p>
      )}

      {error && <div className="pricing-error">{PAYMENT_PREFERENCE_ERROR_MESSAGE}</div>}
    </section>
  );
}
