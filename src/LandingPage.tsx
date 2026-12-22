import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { fetchPublicJobsInCountry, type PublicJobSearchResult } from "./lib/publicJobsPreview";
import { getSavedCountry } from "./lib/publicCountries";
import { usePageMeta } from "./lib/usePageMeta";
import { SITE_URL, useJsonLd } from "./lib/useJsonLd";
import { useSession } from "./lib/useSession";
import {
  GUIDE_NAME,
  POPULAR_SEARCHES,
  PRICES,
  TRUST_LINE,
  WHATSAPP_CHANNEL_URL,
  whatsappOffersLink,
  GUIDE_AVATAR_URL,
} from "./lib/jobradarVoice";
import PublicJobCard from "./components/public/PublicJobCard";
import FeaturedOffers from "./components/FeaturedOffers";
import TestimonialsSection from "./components/TestimonialsSection";
import { openGuide } from "./components/guide/guideEvents";
import "./LandingPage.css";
import WhatsAppChannelButton from "./components/WhatsAppChannelButton";

// Page d'accueil refaite le 11/12/2026 apres l'audit JobRadar : la Cote
// d'Ivoire passe en premier, les offres se lisent sans compte et sans payer,
// et le ton suit docs/voix-jobradar.md.

export default function LandingPage() {
  const navigate = useNavigate();
  const { session } = useSession();
  const [query, setQuery] = useState("");
  // Pays choisi par le visiteur sur /offres (Cote d'Ivoire par defaut).
  const [country] = useState(getSavedCountry);
  const [latest, setLatest] = useState<PublicJobSearchResult[] | null>(null);
  const [total, setTotal] = useState<number | null>(null);

  usePageMeta({
    title: "Offres d'emploi en Côte d'Ivoire, gratuites et mises à jour chaque matin",
    description:
      "Toutes les offres d'emploi et de stage en Côte d'Ivoire au même endroit : Abidjan, Bouaké, Yamoussoukro et plus. Lecture gratuite, sans compte, avec la source de chaque annonce.",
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
    fetchPublicJobsInCountry("", 1, country, 6)
      .then(({ jobs, total: count }) => {
        if (cancelled) return;
        setLatest(jobs);
        setTotal(count);
      })
      .catch(() => {
        if (!cancelled) setLatest([]);
      });
    return () => {
      cancelled = true;
    };
  }, [country]);

  const goSearch = (value: string) => {
    const trimmed = value.trim();
    const params = new URLSearchParams();
    if (country.code !== "CI") params.set("pays", country.code);
    if (trimmed) params.set("q", trimmed);
    const qs = params.toString();
    navigate(qs ? `/offres?${qs}` : "/offres");
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    goSearch(query);
  };

  const countLabel =
    total !== null && total > 0
      ? `${total.toLocaleString("fr-FR")} offres ouvertes en ce moment ${country.inName}`
      : `Des centaines d'offres ouvertes ${country.inName}`;

  return (
    <div className="home">
      <section className="home-hero">
        <div className="home-hero__text">
          <p className="home-hero__kicker">
            <span className="home-dot" aria-hidden="true" />
            {countLabel}
          </p>
          <h1 className="home-hero__title">
            Les offres d'emploi {country.inName}, réunies chaque matin.
          </h1>
          <p className="home-hero__lead">
            On rassemble les annonces des sites d'emploi et des entreprises. Tu lis l'offre en
            entier et tu postules, sans compte et sans payer.
          </p>
          <ul className="home-hero__proof" aria-label="Ce que JobRadar te garantit">
            <li>Lecture gratuite, sans compte</li>
            <li>La source et la date sur chaque offre</li>
            <li>Aucun paiement demandé pour un emploi</li>
          </ul>
        </div>

        <div className="home-chat" aria-label={`Message de ${GUIDE_NAME}`}>
          <div className="home-chat__who">
            <span className="home-chat__avatar" aria-hidden="true">
              <img src={GUIDE_AVATAR_URL} alt="" className="ama-avatarImg" width={34} height={34} decoding="async" />
            </span>
            <span>
              <strong>{GUIDE_NAME}</strong>
              <small>assistante automatique de JobRadar</small>
            </span>
          </div>
          <p className="home-chat__bubble">
            Salut ! Dis-moi le poste que tu cherches, je te montre ce qui est ouvert aujourd'hui.
          </p>

          <form className="home-search" onSubmit={handleSubmit} role="search">
            <label className="visually-hidden" htmlFor="home-search-input">
              Poste, métier ou ville
            </label>
            <input
              id="home-search-input"
              type="search"
              className="home-search__input"
              placeholder={`Ex. comptable, stage, ${country.cities[0] ?? "Abidjan"}…`}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              autoComplete="off"
              enterKeyHint="search"
            />
            <button type="submit" className="btn btnPrimary home-search__submit">
              Chercher
            </button>
          </form>

          <div className="home-chips" aria-label="Recherches rapides">
            {country.cities.slice(0, 3).map((city) => (
              <button key={city} type="button" className="home-chip" onClick={() => goSearch(city)}>
                {city}
              </button>
            ))}
            {POPULAR_SEARCHES.slice(0, 3).map((term) => (
              <button key={term} type="button" className="home-chip home-chip--soft" onClick={() => goSearch(term)}>
                {term}
              </button>
            ))}
          </div>
          <WhatsAppChannelButton
            place="accueil_haut"
            className="home-waChannel"
            text="De nouvelles offres passent aussi sur notre chaîne WhatsApp, plusieurs fois par semaine. C’est gratuit."
          />
          <p className="home-otherCountry">
            Tu cherches dans un autre pays ? France, Canada, Belgique, Sénégal et d'autres sont sur{" "}
            <Link to="/offres">la page des offres</Link>.
          </p>
        </div>
      </section>

      <section className="home-steps" aria-labelledby="home-steps-title">
        <div className="home-steps__head">
          <h2 id="home-steps-title" className="home-steps__title">Par où commencer</h2>
          <p className="home-steps__lead">Quatre étapes, de la première recherche à la candidature envoyée.</p>
        </div>
        <ol className="home-steps__list">
          <li>
            <span className="home-steps__num" aria-hidden="true">1</span>
            <strong>Cherche ton métier</strong>
            <span>Tape un poste ou une ville juste au-dessus. Les offres ouvertes s'affichent tout de suite, sans compte.</span>
          </li>
          <li>
            <span className="home-steps__num" aria-hidden="true">2</span>
            <strong>Crée ton alerte gratuite</strong>
            <span>Choisis ton métier et tes pays. Les nouvelles offres arrivent dans ta boîte e-mail, tu n'as plus à chercher.</span>
          </li>
          <li>
            <span className="home-steps__num" aria-hidden="true">3</span>
            <strong>Dépose ton CV, {GUIDE_NAME} prépare ta candidature</strong>
            <span>Sur une offre, {GUIDE_NAME} rédige l'e-mail au recruteur. Une candidature prête est offerte chaque semaine.</span>
          </li>
          <li>
            <span className="home-steps__num" aria-hidden="true">4</span>
            <strong>Envoie-la et suis la réponse</strong>
            <span>Tu l'envoies depuis ta propre boîte. JobRadar garde la trace et te prépare une relance 7 jours après.</span>
          </li>
        </ol>
        <div className="home-steps__actions">
          <button
            type="button"
            className="btn btnPrimary"
            onClick={() => navigate("/auth", { state: { from: "/jobradar/alerts" } })}
          >
            Commencer : créer mon alerte gratuite
          </button>
          <span className="home-steps__note">Gratuit, sans carte bancaire.</span>
        </div>
      </section>

      <section className="home-section" aria-labelledby="home-latest-title">
        <div className="home-section__head">
          <h2 id="home-latest-title">Les dernières offres</h2>
          <Link to="/offres" className="home-more">
            Voir toutes les offres
          </Link>
        </div>

        <FeaturedOffers countryCode={country.code} />

        {latest === null && (
          <div className="home-latest" aria-busy="true">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="home-skeleton" />
            ))}
          </div>
        )}

        {latest !== null && latest.length > 0 && (
          <div className="home-latest">
            {latest.map((job) => (
              <PublicJobCard key={job.id} job={job} />
            ))}
          </div>
        )}

        {latest !== null && latest.length === 0 && (
          <p className="home-empty">
            Les offres ne se chargent pas pour le moment. Réessaie dans quelques minutes ou{" "}
            <Link to="/offres">ouvre la page des offres</Link>.
          </p>
        )}
      </section>


      <section className="home-trust" aria-labelledby="home-trust-title">
        <div>
          <h2 id="home-trust-title">Personne ne doit te faire payer pour un emploi</h2>
          <p>{TRUST_LINE}</p>
          <p>
            Chaque offre affiche sa source et sa date de publication. Si une annonce te paraît louche,
            tu peux nous la signaler depuis la page de l'offre.
          </p>
        </div>
        <button type="button" className="btn home-trust__btn" onClick={() => openGuide("scam")}>
          Comment repérer une arnaque
        </button>
      </section>

      <section className="home-split">
        <div className="home-card home-card--whatsapp">
          <h2>Les nouvelles offres sur ton WhatsApp</h2>
          <p>
            Une sélection des nouvelles offres, partagée plusieurs fois par semaine sur notre chaîne
            WhatsApp. Tu la lis comme un message, sans ouvrir le site.
          </p>
          <a className="btn home-btn-whatsapp" href={whatsappOffersLink()} target="_blank" rel="noopener noreferrer">
            {WHATSAPP_CHANNEL_URL ? "Rejoindre la chaîne WhatsApp" : "Recevoir les offres sur WhatsApp"}
          </a>
        </div>

        <div className="home-card">
          <h2>Une alerte pour ton métier</h2>
          <p>
            Dis-nous le poste et la ville. Dès qu'une offre qui te correspond sort, tu la reçois par
            e-mail. C'est gratuit : il te faut juste un compte.
          </p>
          <button
            type="button"
            className="btn btnPrimary"
            onClick={() => navigate(session ? "/jobradar/alerts" : "/auth", { state: { from: "/jobradar/alerts" } })}
          >
            {session ? "Gérer mes alertes" : "Créer mon alerte"}
          </button>
        </div>
      </section>

      <section className="home-section" aria-labelledby="home-services-title">
        <div className="home-section__head">
          <h2 id="home-services-title">Besoin d'un coup de main ?</h2>
          <Link to="/services" className="home-more">
            Tous les services
          </Link>
        </div>
        <div className="home-services">
          <div className="home-service">
            <h3>Le guide CV gratuit</h3>
            <p>
              Ce qui empêche un recruteur, ou son logiciel de tri, de bien lire ton CV. Et comment le
              corriger toi-même, point par point.
            </p>
            <p className="home-service__price">Gratuit</p>
            <Link className="home-service__link" to="/cv-ats">
              Lire le guide
            </Link>
          </div>
          <div className="home-service">
            <h3>Postuler à plus d'offres</h3>
            <p>
              Une candidature prête par semaine est offerte. Avec le Pass, {GUIDE_NAME} prépare jusqu'à 30
              candidatures pendant 7, 30 ou 90 jours : l'e-mail, l'objet et la relance.
            </p>
            <p className="home-service__price">Paiement unique · Sans renouvellement automatique</p>
            <Link className="home-service__link" to="/pass">
              Voir le Pass
            </Link>
          </div>
          <div className="home-service">
            <h3>Tu recrutes ?</h3>
            <p>
              Colle ta fiche de poste : Ama en fait une offre claire, tu la relis et tu la publies
              gratuitement. Pour qu'elle passe devant les autres, tu peux la mettre à la une.
            </p>
            <p className="home-service__price">
              Publication gratuite · À la une {PRICES.featuredOffer} les 30 jours
              {PRICES.featuredLaunchActive ? " jusqu'au 31 janvier" : ""}
            </p>
            <Link className="home-service__link" to="/recruteurs">
              Publier une offre
            </Link>
          </div>
          <div className="home-service">
            <h3>Tu vises l'étranger ?</h3>
            <p>
              JobRadar suit aussi les offres en France et à distance, pour ceux qui préparent un départ
              ou qui sont déjà dans la diaspora.
            </p>
            <Link className="home-service__link" to="/offres/france">
              Voir les offres en France
            </Link>
          </div>
        </div>
      </section>

      <TestimonialsSection />

      <section className="home-last">
        <p>
          Une question sur ta recherche ? {GUIDE_NAME} peut t'orienter, et si ça dépasse ce qu'elle sait
          faire, tu peux nous écrire directement.
        </p>
        <button type="button" className="btn btnPrimary" onClick={() => openGuide()}>
          Parler à {GUIDE_NAME}
        </button>
      </section>
    </div>
  );
}
