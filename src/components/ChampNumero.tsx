import { indicatifDe, paysTelephone } from "../lib/telephone";
import "./ChampNumero.css";

/** Pays (indicatif) et numéro, côte à côte. Tous les pays, celui du téléphone proposé d'abord. */
export default function ChampNumero({
  pays,
  onPays,
  numero,
  onNumero,
  label = "Numéro WhatsApp",
  autoComplete = "tel-national",
  disabled = false,
}: {
  pays: string;
  onPays: (code: string) => void;
  numero: string;
  onNumero: (valeur: string) => void;
  label?: string;
  autoComplete?: string;
  disabled?: boolean;
}) {
  return (
    <div className="champNumero">
      <label className="label champNumero__pays">
        Pays
        <span className="champNumero__choix">
          <span aria-hidden="true">{pays ? `+${indicatifDe(pays)}` : "Pays"}</span>
          <select value={pays} onChange={(e) => onPays(e.target.value)} disabled={disabled} aria-label="Pays de ton numéro">
            <option value="" disabled>
              Choisis ton pays
            </option>
            {paysTelephone().map((p) => (
              <option key={p.code} value={p.code}>
                {p.nom} (+{p.indicatif})
              </option>
            ))}
          </select>
        </span>
      </label>
      <label className="label champNumero__numero">
        {label}
        <input
          className="input"
          value={numero}
          onChange={(e) => onNumero(e.target.value)}
          type="tel"
          inputMode="tel"
          autoComplete={autoComplete}
          placeholder={pays === "CI" ? "07 00 00 00 00" : "Ton numéro"}
          disabled={disabled}
        />
      </label>
    </div>
  );
}
