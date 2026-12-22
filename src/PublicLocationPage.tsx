import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  clampPublicJobsPage,
  fetchPublicJobsByLocation,
  fetchPublicJobsByLocationCount,
  PUBLIC_JOBS_COUNT_CAP,
  PUBLIC_JOBS_PAGE_SIZE,
  type PublicJobPreview,
} from "./lib/publicJobsPreview";
import PublicJobCard from "./components/public/PublicJobCard";
import FeaturedOffers from "./components/FeaturedOffers";
import { usePageMeta } from "./lib/usePageMeta";
import { breadcrumbSchema, useJsonLd } from "./lib/useJsonLd";
import { getPublicLocationConfig, PUBLIC_LOCATIONS } from "./lib/publicLocationsConfig";
import PublicPagination from "./PublicPagination";
import "./PublicOffersPreviewPage.css";

// JR-0135 : page publique pays/ville (ex. /offres/cote-divoire, /offres/abidjan).
// Réutilise le même composant pour toutes les pages ville (8 au premier lot, 12 depuis le 17/12/2026) (JR-0133/0134) :
// seule la config (pays/motif de localisation/textes) change par page, pas le
// gabarit React lui-même. Même contrat de sécurité que PublicOffersPreviewPage
// (JR-0072). Depuis le 11/12/2026, chaque carte mene a l'offre complete
// (PublicJobDetailPage), lisible sans compte.

export default function PublicLocationPage({ slug }: { slug: string }) {
  const navigate = useNavigate();
  const config = getPublicLocationConfig(slug);
  const [searchParams] = useSearchParams();
  const page = clampPublicJobsPage(Number(searchParams.get("page")) || 1);
  const [jobs, setJobs] = useState<PublicJobPreview[] | null>(null);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [error, setError] = useState(false);

  usePageMeta({
    title:
      page === 1 ? config?.metaTitle ?? "Offres d'emploi" : `${config?.metaTitle ?? "Offres d'emploi"} - Page ${page}`,
    description: config?.introFallback ?? "Offres d'emploi suivies par JobRadar.",
    path: page === 1 ? `/offres/${slug}` : `/offres/${slug}?page=${page}`,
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
    navigate("/auth", { state: { from: "/jobradar/alerts" } });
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

  return (
    <div className="offersPreview">
      <Link to="/offres" className="offersPreview__backLink">
        ← Toutes les offres
      </Link>

      <div className="offersPreview__intro">
        <h1>{config.h1}</h1>
        <p>
          {totalCount !== null
            ? `${totalCount.toLocaleString("fr-FR")}${totalCount >= PUBLIC_JOBS_COUNT_CAP ? "+" : ""} offre${totalCount > 1 ? "s" : ""} suivie${totalCount > 1 ? "s" : ""} par JobRadar${
                config.locationPattern ? ` à ${config.breadcrumbLabel}` : ` en ${config.breadcrumbLabel}`
              } actuellement.`
            : config.introFallback}{" "}
          Chaque offre se lit en entier, gratuitement et sans compte.
        </p>
      </div>

      {error && (
        <p className="offersPreview__error">
          Les offres ne se chargent pas pour le moment. Réessaie dans quelques minutes ou{" "}
          <Link to="/offres">cherche une offre ici</Link>.
        </p>
      )}

      {page === 1 && config && <FeaturedOffers countries={config.countries} />}

      {!error && jobs === null && (
        <div className="offersPreview__grid" aria-busy="true">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="offersPreview__card offersPreview__card--skeleton" />
          ))}
        </div>
      )}

      {!error && jobs !== null && jobs.length > 0 && (
        <div className="offers-list">
          {jobs.map((job) => (
            <PublicJobCard key={job.id} job={job} />
          ))}
        </div>
      )}

      {!error && jobs !== null && jobs.length === 0 && (
        <p className="offersPreview__empty">
          Aucune offre disponible pour {config.breadcrumbLabel} pour le moment.{" "}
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

      {/* JR-0111 : liens croisés vers les autres pages pays/ville, pour que
          chacune des 8 pages profite du maillage des autres, pas seulement
          du lien retour vers /offres. */}
      <nav className="offersPreview__locationLinks" aria-label="Autres villes et pays">
        {PUBLIC_LOCATIONS.filter((loc) => loc.slug !== slug).map((loc) => (
          <Link key={loc.slug} to={`/offres/${loc.slug}`} className="offersPreview__locationLink">
            {loc.breadcrumbLabel}
          </Link>
        ))}
      </nav>

      <div className="offersPreview__footerCta">
        <button type="button" className="btn btnPrimary" onClick={goAlert}>
          Être prévenu des nouvelles offres
        </button>
      </div>
    </div>
  );
}
