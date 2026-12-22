import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { usePageMeta } from "./lib/usePageMeta";
import {
  CAREER_ARTICLES,
  type CareerArticle,
  isCareerArticlePublished,
  listCareerArticles,
  readingMinutes,
} from "./lib/careerArticlesContent";
import { GUIDE_AVATAR_URL, GUIDE_NAME, TRUST_LINE, WHATSAPP_CHANNEL_URL } from "./lib/jobradarVoice";
import CareerArticleImage from "./components/CareerArticleImage";
import "./App.css";
import "./CareerArticles.css";

function formatDate(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

function formatDay(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
}

/** Comparaison sans accents ni majuscules, pour la recherche. */
function fold(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

const ALL = "Tous";

/** Tout le texte d'un article, pour que la recherche trouve aussi les mots du corps. */
function searchText(a: CareerArticle): string {
  const parts: string[] = [a.title, a.description, a.category ?? "", a.intro];
  for (const b of a.blocks) {
    if (b.kind === "p" || b.kind === "h2") parts.push(b.text);
    else if (b.kind === "quote") parts.push(...b.lines);
    else parts.push(...b.items);
  }
  return fold(parts.join(" "));
}

// Blog emploi de JobRadar (refonte visuelle du 20/12/2026).
// Reperes suivis : Indeed Career Guide (rubriques, article choisi en tete),
// Glassdoor (grand article a la une, grille de cartes avec image et rubrique,
// recherche dans les articles). Une seule action mise en avant apres la
// lecture : l'alerte gratuite.
//
// Les articles sont dans src/lib/careerArticlesContent.ts et
// src/lib/blogArticlesAma.ts. Un article n'apparait qu'a partir de sa date de
// sortie (publishedAt). L'adresse ?apercu=1 montre aussi les articles
// programmes, pour les relire avant leur sortie.
export default function CareerArticlesPage() {
  const [searchParams] = useSearchParams();
  const preview = searchParams.get("apercu") === "1";
  const [topic, setTopic] = useState<string>(ALL);
  const [query, setQuery] = useState("");

  usePageMeta({
    title: "Conseils emploi : CV, candidature, entretien",
    description:
      "Conseils gratuits pour chercher un emploi : CV lu par les logiciels de tri (ATS), fausses offres, premier emploi, candidature par e-mail, entretien.",
    path: "/conseils-carriere",
    noindex: preview,
  });

  const articles = listCareerArticles(preview);

  const nextArticle: CareerArticle | undefined = useMemo(
    () =>
      CAREER_ARTICLES.filter((a) => !isCareerArticlePublished(a)).sort((a, b) =>
        a.publishedAt < b.publishedAt ? -1 : 1,
      )[0],
    [],
  );

  const topics = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of articles) {
      if (a.category) counts.set(a.category, (counts.get(a.category) ?? 0) + 1);
    }
    return [...counts.entries()];
  }, [articles]);

  const q = fold(query.trim());
  const filtered = articles.filter((a) => {
    if (topic !== ALL && a.category !== topic) return false;
    if (!q) return true;
    return searchText(a).includes(q);
  });

  const showFeatured = topic === ALL && !q && filtered.length > 0;
  const featured = showFeatured ? filtered[0] : undefined;
  const rest = showFeatured ? filtered.slice(1) : filtered;

  const articleLink = (a: CareerArticle) => `/conseils-carriere/${a.slug}${preview ? "?apercu=1" : ""}`;

  const meta = (a: CareerArticle) => {
    const scheduled = !isCareerArticlePublished(a);
    return (
      <span className="advice-meta">
        {scheduled ? `Programmé le ${formatDate(a.publishedAt)}` : formatDate(a.publishedAt)}
        <span aria-hidden="true"> · </span>
        {readingMinutes(a)} min de lecture
      </span>
    );
  };

  return (
    <div className="advice">
      <section className="advice-hero" aria-labelledby="advice-title">
        <div className="advice-hero__text">
          <p className="ds-eyebrow">Conseils emploi gratuits</p>
          <h1 id="advice-title" className="advice-hero__title">
            Les bons réflexes pour décrocher ton prochain poste
          </h1>
          <p className="advice-hero__lead">
            CV lu par les logiciels de tri, fausses offres, premier emploi, entretien en face à face ou en vidéo.
            Des conseils courts et concrets, à appliquer dès ta prochaine candidature.
          </p>

          <form className="advice-search" role="search" onSubmit={(e) => e.preventDefault()}>
            <label className="visually-hidden" htmlFor="advice-search-input">
              Chercher un conseil
            </label>
            <svg className="advice-search__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="M20 20 L16.5 16.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <input
              id="advice-search-input"
              className="advice-search__input"
              type="search"
              placeholder="CV, entretien, arnaque…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setTopic(ALL);
              }}
              autoComplete="off"
            />
          </form>

          <ul className="advice-hero__facts">
            <li>Gratuit, sans compte</li>
            <li>Un nouveau conseil chaque semaine</li>
            <li>Lu en quelques minutes</li>
          </ul>
        </div>

        <aside className="advice-ama" aria-label={`Le mot de ${GUIDE_NAME}`}>
          <div className="advice-ama__who">
            <img src={GUIDE_AVATAR_URL} alt="" width={48} height={48} decoding="async" />
            <div>
              <strong>{GUIDE_NAME}</strong>
              <span>Assistante automatique de JobRadar</span>
            </div>
          </div>
          <p className="advice-ama__bubble">
            J'écris ces articles à partir des questions que les candidats me posent le plus. Si un conseil t'aide,
            envoie-le à quelqu'un qui cherche aussi.
          </p>
          {nextArticle && (
            <div className="advice-ama__next">
              <span className="advice-ama__nextLabel">Prochain conseil, {formatDay(nextArticle.publishedAt)}</span>
              <span className="advice-ama__nextTitle">{nextArticle.title}</span>
            </div>
          )}
        </aside>
      </section>

      {preview && (
        <p className="careerArticles__previewNote">
          Mode aperçu : les articles programmés sont visibles ici, avec leur date de sortie. Les visiteurs ne les
          voient pas avant cette date.
        </p>
      )}

      <section className="advice-library" aria-labelledby="advice-library-title">
        <div className="advice-library__head">
          <h2 id="advice-library-title" className="ds-title">
            {q ? "Résultats" : topic === ALL ? "Tous les conseils" : topic}
          </h2>
          {topics.length > 1 && (
            <div className="advice-topics" role="group" aria-label="Choisir une rubrique">
              <button
                type="button"
                className="advice-topic"
                aria-pressed={topic === ALL}
                onClick={() => setTopic(ALL)}
              >
                Tous <span className="advice-topic__count">{articles.length}</span>
              </button>
              {topics.map(([name, count]) => (
                <button
                  key={name}
                  type="button"
                  className="advice-topic"
                  aria-pressed={topic === name}
                  onClick={() => setTopic(topic === name ? ALL : name)}
                >
                  {name} <span className="advice-topic__count">{count}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {featured && (
          <article className="advice-featured">
            <Link to={articleLink(featured)} className="advice-featured__media" tabIndex={-1} aria-hidden="true">
              <CareerArticleImage
                slug={featured.slug}
                category={featured.category}
                className="advice-cover"
                ratio={1.5}
                sizes="(max-width: 960px) 100vw, 640px"
                priority
              />
            </Link>
            <div className="advice-featured__body">
              <div className="advice-featured__tags">
                <span className="advice-featured__flag">Le plus récent</span>
                {featured.category && <span className="advice-pill">{featured.category}</span>}
              </div>
              <h3 className="advice-featured__title">
                <Link to={articleLink(featured)}>{featured.title}</Link>
              </h3>
              <p className="advice-featured__desc">{featured.description}</p>
              {meta(featured)}
              <Link to={articleLink(featured)} className="btn btnPrimary advice-featured__cta">
                Lire le conseil
              </Link>
            </div>
          </article>
        )}

        {rest.length > 0 && (
          <ul className="advice-grid">
            {rest.map((a) => (
              <li key={a.slug} className="advice-card">
                <Link to={articleLink(a)} className="advice-card__media" tabIndex={-1} aria-hidden="true">
                  <CareerArticleImage
                    slug={a.slug}
                    category={a.category}
                    className="advice-cover"
                    sizes="(max-width: 680px) 100vw, (max-width: 1100px) 50vw, 400px"
                  />
                </Link>
                <div className="advice-card__body">
                  {a.category && <span className="advice-pill">{a.category}</span>}
                  <h3 className="advice-card__title">
                    <Link to={articleLink(a)}>{a.title}</Link>
                  </h3>
                  <p className="advice-card__desc">{a.description}</p>
                  {meta(a)}
                </div>
              </li>
            ))}
          </ul>
        )}

        {filtered.length === 0 && (
          <div className="advice-empty">
            <p>
              Aucun conseil ne parle encore de « {query.trim()} ». {GUIDE_NAME} publie un nouvel article chaque
              semaine, le sujet arrivera peut-être bientôt.
            </p>
            <button
              type="button"
              className="btn btnSecondary"
              onClick={() => {
                setQuery("");
                setTopic(ALL);
              }}
            >
              Voir tous les conseils
            </button>
          </div>
        )}
      </section>

      <section className="advice-tools" aria-labelledby="advice-tools-title">
        <div className="advice-tools__head">
          <p className="ds-eyebrow">Après la lecture</p>
          <h2 id="advice-tools-title" className="ds-title">
            Passe à l'action avec JobRadar
          </h2>
        </div>
        <ul className="advice-tools__list">
          <li className="advice-tool advice-tool--main">
            <span className="advice-tool__icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" focusable="false">
                <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                <path d="M10 20.5a2 2 0 0 0 4 0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </span>
            <h3>L'alerte gratuite</h3>
            <p>Tu choisis ton métier et ton pays. Les nouvelles offres arrivent chaque matin dans ta boîte e-mail.</p>
            <Link to="/alerte" className="btn btnPrimary">
              Créer mon alerte gratuite
            </Link>
          </li>
          <li className="advice-tool">
            <span className="advice-tool__icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" focusable="false">
                <rect x="3.5" y="5.5" width="17" height="13" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
                <path d="M4 7l8 6 8-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
              </svg>
            </span>
            <h3>La candidature prête</h3>
            <p>
              Pour une offre, {GUIDE_NAME} prépare l'e-mail au recruteur : adresse, objet et message adapté au poste.
              Une gratuite chaque semaine.
            </p>
            <Link to="/services#candidature-prete" className="advice-tool__link">
              Voir comment ça marche
            </Link>
          </li>
          <li className="advice-tool">
            <span className="advice-tool__icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" focusable="false">
                <path d="M7 3.5h7l4 4v13H7z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                <path d="M14 3.5v4h4M10 12.5h5M10 16h5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </span>
            <h3>Le guide CV gratuit</h3>
            <p>Ce qui fait écarter un CV par les logiciels de tri, et comment le corriger avant d'envoyer.</p>
            <Link to="/cv-ats" className="advice-tool__link">
              Recevoir le guide
            </Link>
          </li>
        </ul>
        <p className="advice-trust">{TRUST_LINE}</p>
      </section>

      {WHATSAPP_CHANNEL_URL && (
        <section className="advice-wa" aria-labelledby="advice-wa-title">
          <div>
            <h2 id="advice-wa-title" className="advice-wa__title">
              Reçois le conseil de la semaine sur WhatsApp
            </h2>
            <p className="advice-wa__lead">Un message court sur la chaîne JobRadar, avec les nouvelles offres.</p>
          </div>
          <a className="btn btnOnDark" href={WHATSAPP_CHANNEL_URL} target="_blank" rel="noopener noreferrer">
            Suivre la chaîne
          </a>
        </section>
      )}
    </div>
  );
}
