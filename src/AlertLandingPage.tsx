import { useEffect, useId, useState, type FormEvent } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { GUIDE_AVATAR_URL, GUIDE_NAME } from "./lib/jobradarVoice";
import { useMetierReferentiel } from "./lib/metiersReferentiel";
import { findCountry, isKnownCity, PUBLIC_COUNTRIES, saveCountry, suggestCountryCode } from "./lib/publicCountries";
import { startQuickAlert, trackFunnel } from "./lib/quickAlert";
import { usePageMeta } from "./lib/usePageMeta";
import { useSession } from "./lib/useSession";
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
  const [countryCode, setCountryCode] = useState(
    () => (findCountry(params.get("pays")) ?? findCountry(suggestCountryCode()))?.code ?? ""
  );
  const [error, setError] = useState<string | null>(null);
  const metiers = useMetierReferentiel(keyword);

  useEffect(() => {
    trackFunnel("visite_offres");
  }, []);

  usePageMeta({
    title: "Les nouvelles offres d'emploi pour toi, chaque matin",
    description: "Dis à Ama le poste que tu cherches : chaque matin, elle t'envoie par e-mail les nouvelles offres qui te vont. Gratuit, sans engagement.",
    path: "/alerte",
  });

  if (!loading && session) return <Navigate to="/jobradar/feed" replace />;

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (keyword.trim().length < 2) {
      setError("Écris le poste que tu cherches, par exemple comptable.");
      return;
    }
    if (isKnownCity(keyword)) {
      setError(`${keyword.trim()} est une ville. Écris le poste que tu cherches, par exemple comptable.`);
      return;
    }
    if (!countryCode) {
      setError("Choisis le pays où tu cherches.");
      return;
    }
    saveCountry(countryCode);
    startQuickAlert((path) => navigate(path), keyword, countryCode, "page_alerte");
  };

  return (
    <main className="alertLanding" id="main">
      <section className="alertHero" aria-labelledby={`${inputId}-title`}>
        <div className="alertHero__ama">
          <img src={GUIDE_AVATAR_URL} alt={GUIDE_NAME} className="alertHero__avatar" width={64} height={64} decoding="async" />
          <p className="alertHero__bubble">
            Je lis les nouvelles offres chaque matin, et je t'envoie celles de ton métier.
          </p>
        </div>
        <h1 id={`${inputId}-title`} className="alertHero__title">Les nouvelles offres d'emploi de ton métier, chaque matin par e-mail</h1>
        <form className="alertForm" onSubmit={onSubmit} noValidate>
          <label className="alertForm__label" htmlFor={inputId}>Quel poste cherches-tu ?</label>
          <input
            id={inputId}
            className="alertForm__input"
            type="text"
            value={keyword}
            onChange={(event) => { setKeyword(event.target.value); setError(null); }}
            placeholder="Ex : comptable, chauffeur, commercial"
            autoComplete="off"
            enterKeyHint="next"
            list={listId}
            maxLength={80}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${inputId}-err` : undefined}
          />
          <datalist id={listId}>
            {metiers.suggestions.map((metier) => (
              <option key={metier} value={metier} />
            ))}
          </datalist>
          <label className="alertForm__label" htmlFor={`${inputId}-pays`}>Dans quel pays ?</label>
          <select id={`${inputId}-pays`} className="alertForm__input" value={countryCode} onChange={(event) => { setCountryCode(event.target.value); setError(null); }}>
            <option value="" disabled>Choisis ton pays</option>
            {PUBLIC_COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>{c.name}</option>
            ))}
          </select>
          {error && <p id={`${inputId}-err`} className="alertForm__error" role="alert">{error}</p>}
          <button type="submit" className="btn btnPrimary alertForm__btn">Recevoir mes offres</button>
          <p className="alertForm__foot">Gratuit. Tu arrêtes quand tu veux.</p>
        </form>
      </section>
      <section className="alertSample" aria-label="Exemple de message d'Ama">
        <p className="alertSample__label">Exemple du message que tu reçois</p>
        <div className="alertSample__mail">
          <div className="alertSample__from">
            <img src={GUIDE_AVATAR_URL} alt="" width={28} height={28} decoding="async" />
            <span><b>{GUIDE_NAME}, JobRadar</b><br />Tes nouvelles offres de ce matin</span>
          </div>
          <p className="alertSample__text">Bonjour, voici les nouvelles offres qui correspondent à ce que tu cherches.</p>
          <div className="alertSample__line" aria-hidden="true"><span /><span /></div>
          <div className="alertSample__line" aria-hidden="true"><span /><span /></div>
          <div className="alertSample__line" aria-hidden="true"><span /><span /></div>
        </div>
      </section>
    </main>
  );
}
