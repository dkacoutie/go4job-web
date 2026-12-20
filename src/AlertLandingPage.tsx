import { useEffect, useId, useState, type FormEvent } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { GUIDE_AVATAR_URL, GUIDE_NAME } from "./lib/jobradarVoice";
import { useMetierReferentiel } from "./lib/metiersReferentiel";
import { findCountry, getSavedCountry, PUBLIC_COUNTRIES, saveCountry } from "./lib/publicCountries";
import { startQuickAlert, trackFunnel } from "./lib/quickAlert";
import { usePageMeta } from "./lib/usePageMeta";
import { useSession } from "./lib/useSession";
import "./components/public/QuickAlertCard.css";
import "./AlertLandingPage.css";

// /alerte : page d'arrivée de la pub « Alerte gratuite » (20/12/2026).
// Elle reprend la promesse de l'annonce et ne propose qu'une action : le métier,
// le pays, puis « Créer mon alerte gratuite », qui ouvre l'inscription et crée
// l'alerte toute seule (même parcours que la carte de /offres).

export default function AlertLandingPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { session, loading } = useSession();
  const inputId = useId();
  const listId = `${inputId}-metiers`;
  const [keyword, setKeyword] = useState((params.get("q") ?? "").slice(0, 80));
  const [countryCode, setCountryCode] = useState(() => (findCountry(params.get("pays")) ?? getSavedCountry()).code);
  const [error, setError] = useState(false);
  const metiers = useMetierReferentiel(keyword);

  useEffect(() => {
    trackFunnel("visite_offres");
  }, []);

  usePageMeta({
    title: "Crée ton alerte emploi gratuite",
    description: "Dis à Ama ton métier et ton pays : chaque matin, elle t'envoie par e-mail les nouvelles offres qui te correspondent. Gratuit, et tu arrêtes quand tu veux.",
    path: "/alerte",
  });

  if (!loading && session) return <Navigate to="/jobradar/feed" replace />;

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (keyword.trim().length < 2) {
      setError(true);
      return;
    }
    saveCountry(countryCode);
    startQuickAlert((path) => navigate(path), keyword, countryCode, "page_alerte");
  };

  return (
    <main className="alertLanding" id="main">
      <section className="qaCard qaCard--hero alertLanding__card" aria-labelledby={`${inputId}-title`}>
        <div className="qaCard__head">
          <img src={GUIDE_AVATAR_URL} alt={GUIDE_NAME} className="qaCard__avatar" width={56} height={56} decoding="async" />
          <div>
            <h1 id={`${inputId}-title`} className="alertLanding__title">Crée ton alerte emploi gratuite</h1>
            <p className="qaCard__text">
              Dis à {GUIDE_NAME} ton métier et ton pays. Chaque matin, elle t'envoie par e-mail les nouvelles offres qui te
              correspondent. C'est gratuit, et tu arrêtes quand tu veux.
            </p>
          </div>
        </div>
        <form className="alertLanding__form" onSubmit={onSubmit} noValidate>
          <label className="alertLanding__label" htmlFor={inputId}>Ton métier</label>
          <input
            id={inputId}
            className="qaCard__input"
            type="text"
            value={keyword}
            onChange={(event) => { setKeyword(event.target.value); setError(false); }}
            placeholder="Ex : comptable, chauffeur, stage"
            autoComplete="off"
            enterKeyHint="next"
            list={listId}
            maxLength={80}
            aria-invalid={error}
            aria-describedby={error ? `${inputId}-err` : undefined}
          />
          <datalist id={listId}>
            {metiers.suggestions.map((metier) => (
              <option key={metier} value={metier} />
            ))}
          </datalist>
          {error && <p id={`${inputId}-err`} className="alertLanding__error" role="alert">Écris ton métier, par exemple comptable.</p>}
          <label className="alertLanding__label" htmlFor={`${inputId}-pays`}>Ton pays</label>
          <select id={`${inputId}-pays`} className="qaCard__input" value={countryCode} onChange={(event) => setCountryCode(event.target.value)}>
            {PUBLIC_COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>{c.name}</option>
            ))}
          </select>
          <button type="submit" className="btn btnPrimary qaCard__btn alertLanding__btn">
            Créer mon alerte gratuite
          </button>
        </form>
        <p className="qaCard__foot">Ensuite, ton e-mail ou ton compte Google suffit. Aucun paiement.</p>
      </section>
    </main>
  );
}
