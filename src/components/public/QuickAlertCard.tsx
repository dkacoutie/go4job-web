import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { GUIDE_AVATAR_URL, GUIDE_NAME } from "../../lib/jobradarVoice";
import { useMetierReferentiel } from "../../lib/metiersReferentiel";
import { isKnownCity } from "../../lib/publicCountries";
import { startQuickAlert } from "../../lib/quickAlert";
import "./QuickAlertCard.css";

// Carte « alerte en deux gestes » (19/12/2026), pour les visiteurs sans compte
// des pages d'offres. Sur le modèle des grands sites d'emploi : l'alerte est
// proposée au moment où la personne regarde des offres, avec son métier déjà
// rempli, et l'inscription ne demande ensuite qu'une adresse e-mail ou Google.

type Props = {
  /** Métier proposé par défaut (recherche en cours, titre de l'offre). */
  keyword?: string;
  /** Code pays de la recherche (CI, FR...), ou null pour tous les pays. */
  country?: string | null;
  /** « en Côte d'Ivoire », « en France »... */
  inName?: string;
  /** Où la carte est affichée, pour la mesure. */
  place: string;
  variant?: "hero" | "inline";
};

export default function QuickAlertCard({ keyword = "", country = null, inName, place, variant = "inline" }: Props) {
  const navigate = useNavigate();
  const inputId = useId();
  const listId = `${inputId}-metiers`;
  // Une ville cherchée (« Abidjan ») n'est pas un métier : on laisse le champ vide.
  const proposal = isKnownCity(keyword) ? "" : keyword;
  const [value, setValue] = useState(proposal);
  const metiers = useMetierReferentiel(value);

  // La proposition peut arriver après l'affichage : elle ne remplace jamais ce que la personne a tapé.
  const touched = useRef(false);

  useEffect(() => {
    if (!touched.current) setValue(proposal);
  }, [proposal]);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    startQuickAlert((path) => navigate(path), value, country, place);
  };

  const where = inName ? ` ${inName}` : "";

  return (
    <section className={`qaCard qaCard--${variant}`} aria-label="Créer une alerte emploi gratuite">
      <div className="qaCard__head">
        <img src={GUIDE_AVATAR_URL} alt={GUIDE_NAME} className="qaCard__avatar" width={44} height={44} decoding="async" />
        <div>
          <p className="qaCard__title">
            {variant === "hero"
              ? "Reçois ces offres chaque matin, gratuitement"
              : place.startsWith("offre_")
                ? "Ne rate plus une offre comme celle-ci"
                : "Ne rate plus une offre comme celles-ci"}
          </p>
          <p className="qaCard__text">
            Dis-moi ton métier : chaque matin, je t'envoie par e-mail les nouvelles offres{where}. C'est gratuit,
            et tu arrêtes quand tu veux.
          </p>
        </div>
      </div>
      <form className="qaCard__form" onSubmit={onSubmit}>
        <label className="visually-hidden" htmlFor={inputId}>
          Ton métier ou le poste que tu cherches
        </label>
        <input
          id={inputId}
          className="qaCard__input"
          type="text"
          value={value}
          onChange={(event) => {
            touched.current = true;
            setValue(event.target.value);
          }}
          placeholder="Ex : comptable, chauffeur, stage"
          autoComplete="off"
          enterKeyHint="go"
          list={listId}
          maxLength={80}
        />
        <datalist id={listId}>
          {metiers.suggestions.map((metier) => (
            <option key={metier} value={metier} />
          ))}
        </datalist>
        <button type="submit" className="btn btnPrimary qaCard__btn">
          Créer mon alerte gratuite
        </button>
      </form>
      <p className="qaCard__foot">Ensuite, ton e-mail ou ton compte Google suffit. Aucun paiement.</p>
    </section>
  );
}
