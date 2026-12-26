import { wantsApplication } from "./lib/wantsApplication";
import { Fragment, useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  fetchPublicJobsInCountry,
  findCountryWithOffers,
  PUBLIC_JOBS_PAGE_SIZE,
  PUBLIC_SEARCH_MAX_PAGE,
  type CountrySearchResult,
} from "./lib/publicJobsPreview";
import { countryForOffersUrl, findCountry, getSavedCountry, PUBLIC_COUNTRIES, saveCountry, visitorCountry, type PublicCountry } from "./lib/publicCountries";
import { PUBLIC_JOB_HUBS, PUBLIC_LOCATIONS } from "./lib/publicLocationsConfig";
import { usePageMeta } from "./lib/usePageMeta";
import { useMetierReferentiel } from "./lib/metiersReferentiel";
import { GUIDE_NAME, POPULAR_SEARCHES } from "./lib/jobradarVoice";
import PublicJobCard from "./components/public/PublicJobCard";
import FeaturedOffers from "./components/FeaturedOffers";
import { openGuide } from "./components/guide/guideEvents";
import QuickAlertCard from "./components/public/QuickAlertCard";
import QuickAlertSticky from "./components/public/QuickAlertSticky";
import { useSession } from "./lib/useSession";
import { alertKeywordFromSearch } from "./lib/alertKeyword";
import { startQuickAlert, trackFunnel } from "./lib/quickAlert";
import "./PublicOffersPreviewPage.css";

// /offres : recherche libre dans les offres d'un pays, sans compte
// (audit JobRadar du 11/12/2026). Parametres d'URL : pays (code, Cote d'Ivoire
// par defaut), q (mots-cles, ville comprise) et page.

function clampPage(raw: string | null): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(Math.floor(n), PUBLIC_SEARCH_MAX_PAGE);
}

export default function PublicOffersPreviewPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const q = (searchParams.get("q") ?? "").trim();
  const forApplication = searchParams.get("candidature") === "1" || wantsApplication();
  const page = clampPage(searchParams.get("page"));
  // « default » : première page ouverte, donc un lien reçu et non une recherche faite ici.
  const fromSharedLink = useLocation().key === "default";
  const chosenCountry = findCountry(searchParams.get("pays"));
  // Lien partagé sans pays et sans offre dans le pays par défaut : on montre le
  // pays qui a des offres (26/12/2026).
  const [elsewhere, setElsewhere] = useState<{ q: string; country: PublicCountry } | null>(null);
  const urlCountry = countryForOffersUrl(searchParams.get("pays"), q);
  const country = !chosenCountry && q && elsewhere?.q === q ? elsewhere.country : urlCountry;

  // Pays du visiteur inconnu et rien choisi : on le dit au lieu de faire comme si.
  const countryIsGuess = !chosenCountry && !q && !visitorCountry();

  const [draft, setDraft] = useState(q);
  const [result, setResult] = useState<CountrySearchResult | null>(null);
  const [error, setError] = useState(false);
  const metiers = useMetierReferentiel(draft);
  const { session, loading: sessionLoading } = useSession();
  // Visiteur sans compte : on lui propose l'alerte gratuite (19/12/2026).
  const showAlertOffer = !sessionLoading && !session;
  const alertCountry = country.code.length === 2 ? country.code : null;

  useEffect(() => {
    trackFunnel("visite_offres");
  }, []);

  usePageMeta({
    title: q ? `Offres « ${q} » ${country.inName}` : `Offres d'emploi et de stage ${country.inName}`,
    description: `Cherche parmi les offres d'emploi et de stage publiées ${country.inName}. Lecture gratuite et sans compte, avec la source et la date de chaque annonce.`,
    path: q || page > 1 || searchParams.get("pays") ? `/offres?${searchParams.toString()}` : "/offres",
    // Les pages de resultats d'une recherche libre n'ont pas a etre indexees.
    noindex: Boolean(q),
  });

  useEffect(() => {
    setDraft(q);
  }, [q]);

  useEffect(() => {
    // Un lien reçu ne change pas le pays habituel du visiteur : seul un choix le fait.
    if (chosenCountry) saveCountry(chosenCountry.code);
  }, [chosenCountry]);

  useEffect(() => {
    let cancelled = false;
    setResult(null);
    setError(false);
    fetchPublicJobsInCountry(q, page, country, PUBLIC_JOBS_PAGE_SIZE)
      .then(async (res) => {
        if (fromSharedLink && !chosenCountry && q && page === 1 && res.total === 0 && country.code === urlCountry.code) {
          const others = PUBLIC_COUNTRIES.filter((c) => c.code !== country.code);
          const usual = getSavedCountry();
          const found = await findCountryWithOffers(q, usual.code === country.code ? others[0] : usual, others);
          if (cancelled) return;
          if (found) {
            setElsewhere({ q, country: found });
            return;
          }
        }
        if (cancelled) return;
        // Lien reçu qui ne mène qu'à une offre : on ouvre l'offre, sans étape de plus.
        if (fromSharedLink && q && page === 1 && res.total === 1 && res.jobs.length === 1) {
          navigate(`/offres/${res.jobs[0].id}`, { replace: true });
          return;
        }
        setResult(res);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
    // country est derive de l'URL et du stockage : son code suffit comme dependance
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, page, country.code]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [page]);

  const buildParams = (next: { q?: string; page?: number; pays?: string }) => {
    const params: Record<string, string> = {};
    const pays = next.pays ?? country.code;
    // Sans mot cherché, /offres ouvre le pays habituel : on écrit le pays montré s'il est différent.
    if (pays !== "CI" || (!next.q && getSavedCountry().code !== "CI")) params.pays = pays;
    if (next.q) params.q = next.q;
    if (next.page && next.page > 1) params.page = String(next.page);
    return params;
  };

  const search = (value: string) => {
    setSearchParams(buildParams({ q: value.trim() }));
  };

  const changeCountry = (code: string) => {
    saveCountry(code);
    setSearchParams(buildParams({ pays: code }));
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    search(draft);
  };

  const hrefFor = (next: { q?: string; page?: number }) => {
    const qs = new URLSearchParams(buildParams(next)).toString();
    return qs ? `/offres?${qs}` : "/offres";
  };

  const jobs = result?.jobs ?? null;
  // Les offres passent toujours avant l'alerte (26/12/2026) : la première annonce
  // se voit sans défiler, l'alerte est proposée une seule fois, après la troisième.
  const alertAfter = jobs && jobs.length > 0 ? Math.min(2, jobs.length - 1) : -1;
  // Tant que les offres ne sont pas lues, on ne sait pas si « auchan » est un métier.
  const alertKeyword = jobs !== null || error ? alertKeywordFromSearch(q, jobs ?? []) : "";
  const total = result?.total ?? 0;
  const lastPage = result
    ? Math.min(Math.max(Math.ceil(total / result.pageSize), 1), result.maxPage)
    : 1;
  const totalLabel = result?.totalIsFloor
    ? `Plus de ${total.toLocaleString("fr-FR")}`
    : total.toLocaleString("fr-FR");

  // Les pages par métier n'existent que pour certains pays : ailleurs, le bloc disparaît.
  const metiersDuPays = PUBLIC_JOB_HUBS.filter((hub) => hub.search?.query && hub.search.country === country.code);

  let summary: string;
  if (jobs === null) summary = "Je regarde ce qui est ouvert…";
  else if (total === 0 && q && result?.cityOnly) summary = `Aucune offre à « ${q} » ${country.inName} pour l'instant.`;
  else if (total === 0 && q) summary = `Rien pour « ${q} » ${country.inName} pour l'instant.`;
  else if (total === 0) summary = `Aucune offre à afficher ${country.inName} pour le moment.`;
  else if (q && result?.cityOnly) summary = `${totalLabel} offre${total > 1 ? "s" : ""} à « ${q} » ${country.inName}.`;
  else if (q) summary = `${totalLabel} offre${total > 1 ? "s" : ""} pour « ${q} » ${country.inName}.`;
  else summary = `${totalLabel} offres, les plus récentes en premier.`;

  return (
    <div className="offers">
      <header className="offers-head">
        <h1>Offres d'emploi {country.inName}</h1>
        <div className="offers-country">
          <label htmlFor="offers-country-select">Pays</label>
          <select
            id="offers-country-select"
            className="offers-country__select"
            value={country.code}
            onChange={(event) => changeCountry(event.target.value)}
          >
            {PUBLIC_COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <form className="offers-search" onSubmit={onSubmit} role="search">
          <label className="visually-hidden" htmlFor="offers-search-input">
            Poste, métier ou ville
          </label>
          <input
            id="offers-search-input"
            type="search"
            className="offers-search__input"
            placeholder={result && !result.keywordSearch ? "Ville ou région" : "Poste, métier ou ville"}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            autoComplete="off"
            enterKeyHint="search"
            list="jr-metiers-offres"
          />
          <datalist id="jr-metiers-offres">
            {metiers.suggestions.map((metier) => (
              <option key={metier} value={metier} />
            ))}
          </datalist>
          <button type="submit" className="btn btnPrimary">
            Chercher
          </button>
        </form>
        <div className="offers-chips" aria-label="Recherches rapides">
          {country.cities.map((city) => (
            <Link
              key={city}
              to={hrefFor({ q: city })}
              className={`offers-chip${q.toLowerCase() === city.toLowerCase() ? " is-on" : ""}`}
            >
              {city}
            </Link>
          ))}
          {(!result || result.keywordSearch) && POPULAR_SEARCHES.map((term) => (
            <button
              key={term}
              type="button"
              className={`offers-chip offers-chip--soft${q.toLowerCase() === term.toLowerCase() ? " is-on" : ""}`}
              onClick={() => search(term)}
            >
              {term}
            </button>
          ))}
          {q && (
            <button type="button" className="offers-chip offers-chip--clear" onClick={() => search("")}>
              Tout voir
            </button>
          )}
        </div>
      </header>

      {page === 1 && <FeaturedOffers countryCode={country.code} query={q} />}

      {forApplication && (
        <p className="offers-guide">
          <strong>Choisis une offre.</strong> Ensuite, touche « {GUIDE_NAME} écrit ma candidature ».
        </p>
      )}

      <p className="offers-summary" aria-live="polite">
        {summary}
      </p>

      {countryIsGuess && (
        <p className="offers-hint">Tu cherches dans un autre pays ? Choisis-le dans la liste ci-dessus.</p>
      )}

      {result && !result.keywordSearch && (
        <p className="offers-hint">
          {country.name} : je cherche ton mot dans le lieu de l'offre. Tape le nom d'une ville ou d'une
          région pour voir ce qui est ouvert.
        </p>
      )}

      {error && (
        <div className="offers-note">
          <p>Les offres ne s'affichent pas pour le moment. Réessaie dans quelques minutes.</p>
        </div>
      )}

      {!error && jobs === null && (
        <div className="offers-list" aria-busy="true">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="offers-skeleton" />
          ))}
        </div>
      )}

      {!error && jobs !== null && jobs.length > 0 && (
        <div className="offers-list">
          {jobs.map((job, index) => (
            <Fragment key={job.id}>
              <PublicJobCard job={job} />
              {showAlertOffer && index === alertAfter && (
                <div className="offers-list__break">
                  <QuickAlertCard keyword={alertKeyword} country={alertCountry} inName={country.inName} place="offres_liste" />
                </div>
              )}
            </Fragment>
          ))}
        </div>
      )}

      {!error && jobs !== null && jobs.length === 0 && q && (
        <div className="offers-note">
          <p className="offers-note__title">Rien pour « {q} » pour l'instant.</p>
          <p>
            Essaie un mot plus court ou un métier proche. Ou laisse-moi chercher : je t'écris par e-mail quand une offre sort, même pour un métier rare.
          </p>
          <div className="offers-note__actions">
            <button
              type="button"
              className="btn btnPrimary"
              onClick={() => startQuickAlert((path) => navigate(path), alertKeyword, alertCountry, "offres_vide")}
            >
              Me prévenir par e-mail
            </button>
            <button type="button" className="btn" onClick={() => openGuide("search")}>
              Demander à {GUIDE_NAME}
            </button>
          </div>
        </div>
      )}

      {!error && jobs !== null && lastPage > 1 && (
        <nav className="offers-pages" aria-label="Pages de résultats">
          {/* De vrais liens (17/12/2026) : un moteur de recherche peut les
              suivre, et on peut ouvrir une page dans un nouvel onglet. */}
          {page > 1 ? (
            <Link className="btn" to={hrefFor({ q, page: page - 1 })} rel="prev">
              Précédent
            </Link>
          ) : (
            <span className="btn" aria-disabled="true">
              Précédent
            </span>
          )}
          <span>
            Page {page} sur {lastPage}
          </span>
          {page < lastPage ? (
            <Link className="btn" to={hrefFor({ q, page: page + 1 })} rel="next">
              Suivant
            </Link>
          ) : (
            <span className="btn" aria-disabled="true">
              Suivant
            </span>
          )}
        </nav>
      )}

      {showAlertOffer && <QuickAlertSticky keyword={alertKeyword} country={alertCountry} place="offres_barre" />}

      {metiersDuPays.length > 0 && (
        <nav className="offers-places" aria-label="Parcourir par métier">
          <span>Par métier :</span>
          {metiersDuPays.map((hub) => (
            <Link key={hub.slug} to={`/offres/${hub.slug}`}>
              {hub.breadcrumbLabel}
            </Link>
          ))}
        </nav>
      )}

      <nav className="offers-places" aria-label="Parcourir par ville ou pays">
        <span>Par lieu :</span>
        {[...PUBLIC_LOCATIONS, ...PUBLIC_JOB_HUBS.filter((hub) => !hub.search?.query)].map((loc) => (
          <Link key={loc.slug} to={`/offres/${loc.slug}`}>
            {loc.breadcrumbLabel}
          </Link>
        ))}
      </nav>
    </div>
  );
}
