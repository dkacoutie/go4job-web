import { Fragment, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  clampPublicJobsPage,
  fetchPublicJobsByLocation,
  fetchPublicJobsByLocationCount,
  fetchPublicJobsInCountry,
  PUBLIC_JOBS_COUNT_CAP,
  PUBLIC_JOBS_PAGE_SIZE,
  type PublicJobPreview,
} from "./lib/publicJobsPreview";
import PublicJobCard from "./components/public/PublicJobCard";
import FeaturedOffers from "./components/FeaturedOffers";
import { usePageMeta } from "./lib/usePageMeta";
import { breadcrumbSchema, useJsonLd } from "./lib/useJsonLd";
import {
  getPublicLocationConfig,
  MIN_JOBS_TO_INDEX,
  PUBLIC_JOB_HUBS,
  PUBLIC_LOCATIONS,
} from "./lib/publicLocationsConfig";
import { findCountry, type PublicCountry } from "./lib/publicCountries";
import QuickAlertCard from "./components/public/QuickAlertCard";
import { useSession } from "./lib/useSession";
import { startQuickAlert, trackFunnel } from "./lib/quickAlert";
import PublicPagination from "./PublicPagination";
import "./PublicOffersPreviewPage.css";

// JR-0135 : page publique pays/ville (ex. /offres/cote-divoire, /offres/abidjan).
// Réutilise le même composant pour toutes les pages ville (8 au premier lot, 12 depuis le 17/12/2026) (JR-0133/0134) :
// seule la config (pays/motif de localisation/textes) change par page, pas le
// gabarit React lui-même. Même contrat de sécurité que PublicOffersPreviewPage
// (JR-0072). Depuis le 11/12/2026, chaque carte mene a l'offre complete
// (PublicJobDetailPage), lisible sans compte.
// Depuis le 24/12/2026, le même gabarit sert les pages métier et télétravail
// (config.search) : les offres viennent alors de la recherche publique.

/** La carte d'alerte s'affiche après la 6e offre : les offres passent d'abord. */
const ALERT_AFTER = 5;

function countryFor(countries: string[], searchCode: string | undefined): PublicCountry | null {
  if (searchCode) return findCountry(searchCode);
  return countries.includes("France") ? findCountry("FR") : findCountry("CI");
}

export default function PublicLocationPage({ slug }: { slug: string }) {
  const navigate = useNavigate();
  const config = getPublicLocationConfig(slug);
  const [searchParams] = useSearchParams();
  const page = clampPublicJobsPage(Number(searchParams.get("page")) || 1);
  const [jobs, setJobs] = useState<PublicJobPreview[] | null>(null);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [totalIsFloor, setTotalIsFloor] = useState(false);
  const [error, setError] = useState(false);
  const { session, loading: sessionLoading } = useSession();
  const country = config ? countryFor(config.countries, config.search?.country) : null;
  const alertCountry = country && country.code.length === 2 ? country.code : null;
  const showAlertOffer = !sessionLoading && !session;
  const metiersDuPays = PUBLIC_JOB_HUBS.filter(
    (hub) => hub.search?.query && hub.search.country === country?.code && hub.slug !== slug,
  );

  useEffect(() => {
    trackFunnel("visite_offres");
  }, []);

  usePageMeta({
    title:
      page === 1 ? config?.metaTitle ?? "Offres d'emploi" : `${config?.metaTitle ?? "Offres d'emploi"} - Page ${page}`,
    description: config?.introFallback ?? "Offres d'emploi suivies par JobRadar.",
    path: page === 1 ? `/offres/${slug}` : `/offres/${slug}?page=${page}`,
    // Une page métier presque vide n'aide personne : elle quitte Google
    // d'elle-même et y revient quand les offres reviennent.
    noindex: Boolean(config?.search) && totalCount !== null && totalCount < MIN_JOBS_TO_INDEX,
  });

  useJsonLd(
    "breadcrumb",
    config
      ? breadcrumbSchema([
          { name: "Offres d'emploi", path: "/offres" },
          { name: config.breadcrumbLabel, path: `/offres/${slug}` },
        ])
      : null,
  );

  useEffect(() => {
    if (!config) return;
    let cancelled = false;
    setJobs(null);
    setError(false);

    if (config.search) {
      const searchCountry = findCountry(config.search.country);
      if (!searchCountry) return;
      fetchPublicJobsInCountry(config.search.query, page, searchCountry, PUBLIC_JOBS_PAGE_SIZE)
        .then((res) => {
          if (cancelled) return;
          setJobs(res.jobs);
          // Une page au-delà de la dernière renvoie 0 : ce n'est pas le vrai total.
          setTotalCount(page > 1 && res.jobs.length === 0 ? null : res.total);
          setTotalIsFloor(res.totalIsFloor);
        })
        .catch(() => {
          if (!cancelled) setError(true);
        });
      return () => {
        cancelled = true;
      };
    }

    fetchPublicJobsByLocation(config.countries, config.locationPattern, page)
      .then((data) => {
        if (!cancelled) setJobs(data);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });

    fetchPublicJobsByLocationCount(config.countries, config.locationPattern).then((count) => {
      if (!cancelled) setTotalCount(count);
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, page]);

  function goAlert() {
    if (session) navigate("/jobradar/alerts");
    else startQuickAlert((path) => navigate(path), config?.search?.keyword ?? "", alertCountry, "offres_page_bas");
  }

  if (!config) {
    return (
      <div className="offersPreview">
        <p className="offersPreview__empty">Page introuvable.</p>
        <Link to="/offres" className="offersPreview__backLink">
          ← Voir toutes les offres
        </Link>
      </div>
    );
  }

  const alertCard =
    showAlertOffer && page === 1 ? (
      <QuickAlertCard
        keyword={config.search?.keyword ?? ""}
        country={alertCountry}
        inName={config.locationPattern ? `à ${config.breadcrumbLabel}` : country?.inName}
        place="offres_page"
      />
    ) : null;

  return (
    <div className="offersPreview">
      <Link to="/offres" className="offersPreview__backLink">
        ← Toutes les offres
      </Link>

      <div className="offersPreview__intro">
        <h1>{config.h1}</h1>
        <p>
          {totalCount !== null
            ? config.search
              ? `${totalIsFloor ? "Plus de " : ""}${totalCount.toLocaleString("fr-FR")} offre${totalCount > 1 ? "s" : ""} ouverte${totalCount > 1 ? "s" : ""} en ce moment. ${config.introFallback}`
              : `${totalCount.toLocaleString("fr-FR")}${totalCount >= PUBLIC_JOBS_COUNT_CAP ? "+" : ""} offre${totalCount > 1 ? "s" : ""} suivie${totalCount > 1 ? "s" : ""} par JobRadar${
                  config.locationPattern ? ` à ${config.breadcrumbLabel}` : ` en ${config.breadcrumbLabel}`
                } actuellement.`
            : config.introFallback}{" "}
          Tout se lit gratuitement, sans compte.
        </p>
      </div>

      {error && (
        <p className="offersPreview__error">
          Les offres ne s'affichent pas pour le moment. Réessaie dans quelques minutes ou{" "}
          <Link to="/offres">cherche une offre ici</Link>.
        </p>
      )}

      {page === 1 && <FeaturedOffers countries={config.countries} query={config.search?.query ?? ""} />}

      {!error && jobs === null && (
        <div className="offersPreview__grid" aria-busy="true">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="offersPreview__card offersPreview__card--skeleton" />
          ))}
        </div>
      )}

      {!error && jobs !== null && jobs.length > 0 && (
        <div className="offers-list">
          {jobs.map((job, index) => (
            <Fragment key={job.id}>
              <PublicJobCard job={job} />
              {index === ALERT_AFTER && alertCard && <div className="offers-list__break">{alertCard}</div>}
            </Fragment>
          ))}
        </div>
      )}

      {!error && jobs !== null && jobs.length <= ALERT_AFTER && alertCard}

      {!error && jobs !== null && jobs.length === 0 && (
        <p className="offersPreview__empty">
          Aucune offre disponible pour « {config.breadcrumbLabel} » pour le moment.{" "}
          <Link to="/offres">Voir toutes les offres</Link>.
        </p>
      )}

      {!error && jobs !== null && (
        <PublicPagination
          basePath={`/offres/${slug}`}
          currentPage={page}
          hasNextPage={jobs.length === PUBLIC_JOBS_PAGE_SIZE}
        />
      )}

      {config.about && (
        <section className="offersPreview__about" aria-labelledby="location-about-title">
          <h2 id="location-about-title">{config.about.heading}</h2>
          {config.about.paragraphs.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </section>
      )}

      {/* Les pages métier d'un autre pays n'aident pas : on montre celles du
          pays affiché, ou rien. */}
      {metiersDuPays.length > 0 && (
        <nav className="offersPreview__locationLinks" aria-label="Offres par métier">
          {metiersDuPays.map((hub) => (
            <Link key={hub.slug} to={`/offres/${hub.slug}`} className="offersPreview__locationLink">
              {hub.breadcrumbLabel}
            </Link>
          ))}
        </nav>
      )}

      {/* JR-0111 : liens croisés vers les autres pages pays/ville, pour que
          chacune des 8 pages profite du maillage des autres, pas seulement
          du lien retour vers /offres. */}
      <nav className="offersPreview__locationLinks" aria-label="Autres villes et pays">
        {[...PUBLIC_LOCATIONS, ...PUBLIC_JOB_HUBS.filter((hub) => !hub.search?.query)]
          .filter((loc) => loc.slug !== slug)
          .map((loc) => (
          <Link key={loc.slug} to={`/offres/${loc.slug}`} className="offersPreview__locationLink">
            {loc.breadcrumbLabel}
          </Link>
        ))}
      </nav>

      <div className="offersPreview__footerCta">
        <button type="button" className="btn btnPrimary" onClick={goAlert}>
          Recevoir les nouvelles offres
        </button>
      </div>
    </div>
  );
}
