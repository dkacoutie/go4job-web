import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { fetchPublicJobsInCountry, type PublicJobSearchResult } from "./lib/publicJobsPreview";
import { findCountry, PUBLIC_COUNTRIES, saveCountry, visitorCountry, type PublicCountry } from "./lib/publicCountries";
import { usePageMeta } from "./lib/usePageMeta";
import { SITE_URL, useJsonLd } from "./lib/useJsonLd";
import { useSession } from "./lib/useSession";
import {
  GUIDE_NAME,
  POPULAR_SEARCHES,
  TRUST_LINE,
  GUIDE_AVATAR_URL,
} from "./lib/jobradarVoice";
import PublicJobCard from "./components/public/PublicJobCard";
import FeaturedOffers from "./components/FeaturedOffers";
import TestimonialsSection from "./components/TestimonialsSection";
import { openGuide } from "./components/guide/guideEvents";
import "./LandingPage.css";
import WhatsAppChannelButton from "./components/WhatsAppChannelButton";

// Page d'accueil refaite le 11/12/2026 apres l'audit JobRadar : les offres se
// lisent sans compte et sans payer, et le ton suit docs/voix-jobradar.md.
// Depuis le 26/12/2026, le titre, les villes et les offres suivent le pays du
// visiteur ; quand on ne le connaît pas, la page le lui demande.

const MIXED_CODES = ["CI", "FR", "CA"];

export default function LandingPage() {
  const navigate = useNavigate();
  const { session } = useSession();
  const [query, setQuery] = useState("");
  // Pays choisi avant, sinon celui du téléphone. null = inconnu : on le demande.
  const [country, setCountry] = useState<PublicCountry | null>(visitorCountry);
  const [choosing, setChoosing] = useState(false);
  const [latest, setLatest] = useState<PublicJobSearchResult[] | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [totalIsFloor, setTotalIsFloor] = useState(false);

  // Sans pays connu (c'est aussi le cas du robot de Google), le titre et la
  // description restent ceux qui amènent déjà des clics.
  const abroad = country !== null && country.code !== "CI";
  usePageMeta({
    title: `Offres d'emploi ${abroad ? country.inName : "en Côte d'Ivoire"}, gratuites et mises à jour chaque matin`,
    description: abroad
      ? `Les offres d'emploi et de stage ${country.inName}, réunies au même endroit. Lecture gratuite, sans compte, avec la source de chaque annonce.`
      : "Toutes les offres d'emploi et de stage en Côte d'Ivoire au même endroit : Abidjan, Bouaké, Yamoussoukro et plus. Lecture gratuite, sans compte, avec la source de chaque annonce.",
    path: "/",
  });

  // Identite du site pour les moteurs (17/12/2026) : l'organisation et la
  // recherche d'offres, que Google peut proposer directement dans ses resultats.
  useJsonLd("site", {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: "JobRadar",
        url: `${SITE_URL}/`,
        logo: `${SITE_URL}/icons/jobradar-icon-512.png`,
        parentOrganization: { "@type": "Organization", name: "GLOBAL DREAMS & CO" },
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        name: "JobRadar",
        url: `${SITE_URL}/`,
        inLanguage: "fr",
        publisher: { "@id": `${SITE_URL}/#organization` },
        potentialAction: {
          "@type": "SearchAction",
          target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/offres?q={search_term_string}` },
          "query-input": "required name=search_term_string",
        },
      },
    ],
  });

  useEffect(() => {
    let cancelled = false;
    setLatest(null);
    const load = country
      ? fetchPublicJobsInCountry("", 1, country, 6)
      : // Pays inconnu : deux offres de chacun des trois catalogues les plus fournis.
        Promise.all(MIXED_CODES.map((code) => fetchPublicJobsInCountry("", 1, findCountry(code)!, 2))).then((lists) => ({
          jobs: [0, 1].flatMap((i) => lists.map((l) => l.jobs[i]).filter(Boolean)),
          total: 0,
          totalIsFloor: false,
        }));
    load
      .then(({ jobs, total: count, totalIsFloor: floor }) => {
        if (cancelled) return;
        setLatest(jobs);
        setTotal(count);
        setTotalIsFloor(Boolean(floor));
      })
      .catch(() => {
        if (!cancelled) setLatest([]);
      });
    return () => {
      cancelled = true;
    };
  }, [country]);

  const chooseCountry = (code: string) => {
    const next = findCountry(code);
    if (!next) return;
    saveCountry(next.code);
    setCountry(next);
    setChoosing(false);
  };

  const goSearch = (value: string) => {
    const trimmed = value.trim();
    const params = new URLSearchParams();
    if (country && country.code !== "CI") params.set("pays", country.code);
    if (trimmed) params.set("q", trimmed);
    const qs = params.toString();
    navigate(qs ? `/offres?${qs}` : "/offres");
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    goSearch(query);
  };

  const offersHref = abroad ? `/offres?pays=${country.code}` : "/offres";

  // Au-delà d'un certain nombre, la base renvoie un minimum et pas un compte exact.
  const allOffersLabel =
    total !== null && total > 6
      ? `Voir ${totalIsFloor ? "plus de" : "les"} ${total.toLocaleString("fr-FR")} offres`
      : "Voir toutes les offres";

  return (
    <div className="home">
      {/* Un seul geste par écran (26/12/2026) : chercher, puis lire une offre.
          Organisation étudiée sur HelloWork et Indeed : une phrase, une
          recherche, et les offres visibles tout de suite. */}
      <section className="home-hero">
        <h1 className="home-hero__title">
          Les offres d'emploi {country ? country.inName : "en Côte d'Ivoire, en France, au Canada et ailleurs"}, réunies chaque matin.
        </h1>
        <p className="home-hero__lead">Tu lis et tu postules gratuitement, sans compte.</p>

        {(!country || choosing) && (
          <div className="home-country">
            <label htmlFor="home-country-select">Dans quel pays veux-tu travailler ?</label>
            <select
              id="home-country-select"
              className="home-search__input"
              value={country?.code ?? ""}
              required
              form="home-search-form"
              onChange={(event) => chooseCountry(event.target.value)}
            >
              <option value="" disabled>
                Choisis ton pays
              </option>
              {PUBLIC_COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <form id="home-search-form" className="home-search" onSubmit={handleSubmit} role="search">
          <label className="visually-hidden" htmlFor="home-search-input">
            Poste, métier ou ville
          </label>
          <input
            id="home-search-input"
            type="search"
            className="home-search__input"
            placeholder="Métier ou ville"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            autoComplete="off"
            enterKeyHint="search"
          />
          <button type="submit" className="btn btnPrimary home-search__submit">
            Chercher
          </button>
        </form>

        {country && <div className="home-chips" aria-label="Recherches rapides">
          {country.cities.slice(0, 2).map((city) => (
            <button key={city} type="button" className="home-chip" onClick={() => goSearch(city)}>
              {city}
            </button>
          ))}
          {POPULAR_SEARCHES.slice(0, 1).map((term) => (
            <button key={term} type="button" className="home-chip home-chip--soft" onClick={() => goSearch(term)}>
              {term}
            </button>
          ))}
          {!choosing && (
            <button type="button" className="home-chip home-chip--soft" onClick={() => setChoosing(true)}>
              Autre pays
            </button>
          )}
        </div>}
      </section>

      <section className="home-section" aria-labelledby="home-latest-title">
        <div className="home-section__head">
          <h2 id="home-latest-title">Les dernières offres</h2>
          <Link to={offersHref} className="home-more">
            Tout voir
          </Link>
        </div>

        <FeaturedOffers countryCode={country?.code ?? "CI"} />

        {latest === null && (
          <div className="home-latest" aria-busy="true">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="home-skeleton" />
            ))}
          </div>
        )}

        {latest !== null && latest.length > 0 && (
          <>
            <div className="home-latest">
              {latest.map((job) => (
                <PublicJobCard key={job.id} job={job} />
              ))}
            </div>
            <Link to={offersHref} className="btn home-allOffers">
              {allOffersLabel}
            </Link>
          </>
        )}

        {latest !== null && latest.length === 0 && (
          <p className="home-empty">
            Les offres ne s'affichent pas pour le moment. Réessaie dans quelques minutes ou{" "}
            <Link to="/offres">ouvre la page des offres</Link>.
          </p>
        )}
      </section>

      <section className="home-alert">
        <img src={GUIDE_AVATAR_URL} alt={GUIDE_NAME} width={56} height={56} loading="lazy" decoding="async" />
        <div className="home-alert__text">
          <h2>Reçois les offres de ton métier</h2>
          <p>Ama, l'assistante du site, te les envoie par e-mail. Gratuit.</p>
        </div>
        <button
          type="button"
          className="btn btnPrimary btnLg home-alert__btn"
          onClick={() => navigate(session ? "/jobradar/alerts" : "/alerte")}
        >
          {session ? "Gérer mes alertes" : "Recevoir mes offres"}
        </button>
      </section>

      <section className="home-trust" aria-labelledby="home-trust-title">
        <div>
          <h2 id="home-trust-title">Personne ne doit te faire payer pour un emploi</h2>
          <p>{TRUST_LINE}</p>
        </div>
        <button type="button" className="btn home-trust__btn" onClick={() => openGuide("scam")}>
          Repérer une fausse offre
        </button>
      </section>

      <nav className="home-links" aria-label="Aller plus loin">
        <Link to="/cv-ats">
          <strong>Améliorer ton CV</strong>
          <span>Le guide gratuit</span>
        </Link>
        <Link to="/pass">
          <strong>Postuler plus vite</strong>
<<<<<<< HEAD
          <span>{GUIDE_NAME} écrit ton e-mail au recruteur</span>
=======
          <span>{GUIDE_NAME} écrit, tu envoies</span>
>>>>>>> inscription-seule
        </Link>
        {country?.code === "FR" ? (
          <Link to="/offres/teletravail">
            <strong>Travailler à distance</strong>
            <span>Les offres ouvertes</span>
          </Link>
        ) : (
          <Link to="/offres/france">
            <strong>Travailler en France</strong>
            <span>Les offres ouvertes</span>
          </Link>
        )}
        <Link to="/recruteurs">
          <strong>Vous recrutez ?</strong>
          <span>Publiez gratuitement</span>
        </Link>
      </nav>

      <WhatsAppChannelButton place="accueil_bas" className="home-waChannel" text="Des offres de Côte d'Ivoire passent aussi sur notre chaîne WhatsApp." />

      <TestimonialsSection />
    </div>
  );
}
