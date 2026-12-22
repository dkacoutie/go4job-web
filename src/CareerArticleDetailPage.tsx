import { useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { usePageMeta } from "./lib/usePageMeta";
import { breadcrumbSchema, SITE_URL, useJsonLd } from "./lib/useJsonLd";
import {
  getCareerArticleBySlug,
  isCareerArticlePublished,
  listCareerArticles,
  readingMinutes,
} from "./lib/careerArticlesContent";
import { WHATSAPP_CHANNEL_URL } from "./lib/jobradarVoice";
import { SHARE_SITE_URL } from "./lib/jobShare";
import { trackShare } from "./lib/analytics";
import BlogAmaByline from "./components/BlogAmaByline";
import "./App.css";
import "./CareerArticles.css";
import CareerArticleImage from "./components/CareerArticleImage";
import { CAREER_ARTICLE_IMAGES } from "./lib/careerArticleImages";

function formatDate(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

export default function CareerArticleDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const preview = searchParams.get("apercu") === "1";
  const article = getCareerArticleBySlug(slug);
  const visible = !!article && (preview || isCareerArticlePublished(article));
  const [copied, setCopied] = useState(false);

  // Toujours appele (regle des hooks). La redirection juste apres empeche
  // un article absent ou pas encore sorti de rester affiche.
  usePageMeta({
    title: visible && article ? article.title : "Le blog emploi",
    description: visible && article ? article.description : "Conseils gratuits pour ta recherche d'emploi.",
    path: `/conseils-carriere/${slug ?? ""}`,
    noindex: preview,
  });

  // Donnees structurees de l'article (17/12/2026). L'auteur declare est
  // JobRadar (l'organisation) : les articles signes Ama sont ecrits par
  // l'assistante automatique du site, pas par une personne.
  const published = visible && article && !preview;
  useJsonLd(
    "article",
    published
      ? {
          "@context": "https://schema.org",
          "@type": "BlogPosting",
          headline: article.title,
          description: article.description,
          datePublished: article.publishedAt,
          inLanguage: "fr",
          mainEntityOfPage: `${SITE_URL}/conseils-carriere/${article.slug}`,
          image: `${SITE_URL}/partage/1-lancement.png`,
          author: { "@type": "Organization", name: "JobRadar", url: SITE_URL },
          publisher: {
            "@type": "Organization",
            name: "JobRadar",
            url: SITE_URL,
            logo: { "@type": "ImageObject", url: `${SITE_URL}/icons/jobradar-icon-512.png` },
          },
        }
      : null,
  );
  useJsonLd(
    "breadcrumb",
    published
      ? breadcrumbSchema([
          { name: "Blog emploi", path: "/conseils-carriere" },
          { name: article.title, path: `/conseils-carriere/${article.slug}` },
        ])
      : null,
  );

  if (!article || !visible) {
    return <Navigate to="/conseils-carriere" replace />;
  }

  const url = `${SHARE_SITE_URL}/conseils-carriere/${article.slug}`;
  const shareText = `${article.title}\n${url}`;
  const scheduled = !isCareerArticlePublished(article);
  const otherArticles = listCareerArticles(false)
    .filter((a) => a.slug !== article.slug)
    .slice(0, 3);

  const note = (method: string) => trackShare({ method, itemId: article.slug, contentType: "article" });

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      note("copy_link");
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const share = (
    <div className="blogShare" aria-label="Partager cet article">
      <span className="blogShare__label">Partager</span>
      <a
        className="blogShare__button"
        href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => note("whatsapp")}
      >
        WhatsApp
      </a>
      <a
        className="blogShare__button"
        href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => note("facebook")}
      >
        Facebook
      </a>
      <button type="button" className="blogShare__button" onClick={copyLink}>
        {copied ? "Lien copié" : "Copier le lien"}
      </button>
    </div>
  );

  return (
    <div className="app-narrow careerArticles">
      <Link className="careerArticles__back" to={`/conseils-carriere${preview ? "?apercu=1" : ""}`}>
        ← Tous les articles
      </Link>

      {scheduled && (
        <p className="careerArticles__previewNote">
          Aperçu : cet article sortira le {formatDate(article.publishedAt)}. Les visiteurs ne le voient pas encore.
        </p>
      )}

      <figure className="careerArticles__figure">
        <CareerArticleImage
          slug={article.slug}
          category={article.category}
          className="careerArticles__cover"
          ratio={16 / 7}
          sizes="(max-width: 880px) 100vw, 800px"
          priority
        />
        {CAREER_ARTICLE_IMAGES[article.slug] && (
          <figcaption className="careerArticles__credit">
            Photo : {CAREER_ARTICLE_IMAGES[article.slug].credit}, Unsplash
          </figcaption>
        )}
      </figure>
      {article.category && <span className="careerArticles__category">{article.category}</span>}
      <h1>{article.title}</h1>

      {article.author === "ama" ? (
        <BlogAmaByline>
          {formatDate(article.publishedAt)} · {readingMinutes(article)} min de lecture
        </BlogAmaByline>
      ) : (
        <p className="careerArticles__itemDate careerArticles__publishedAt">
          Publié le {formatDate(article.publishedAt)}
        </p>
      )}

      <p className="careerArticles__lead">{article.intro}</p>

      {article.blocks.map((block, i) => {
        if (block.kind === "h2") return <h2 key={i}>{block.text}</h2>;
        if (block.kind === "p") return <p key={i}>{block.text}</p>;
        if (block.kind === "quote")
          return (
            <blockquote key={i} className="careerArticles__quote">
              {block.lines.map((line, j) => (
                <p key={j}>{line}</p>
              ))}
            </blockquote>
          );
        if (block.kind === "ol")
          return (
            <ol key={i} className="careerArticles__orderedList">
              {block.items.map((item, j) => (
                <li key={j}>{item}</li>
              ))}
            </ol>
          );
        return (
          <ul key={i}>
            {block.items.map((item, j) => (
              <li key={j}>{item}</li>
            ))}
          </ul>
        );
      })}

      {share}

      <div className="careerArticles__cta">
        <p>Les offres vérifiées du jour t'attendent sur JobRadar. Les alertes sont gratuites.</p>
        <div className="careerArticles__ctaButtons">
          <Link className="careerArticles__ctaButton" to="/offres">
            Voir les offres
          </Link>
          {WHATSAPP_CHANNEL_URL && (
            <a
              className="careerArticles__ctaButton careerArticles__ctaButton--ghost"
              href={WHATSAPP_CHANNEL_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Suivre la chaîne WhatsApp
            </a>
          )}
        </div>
      </div>

      {otherArticles.length > 0 && (
        <div className="careerArticles__more">
          <h2>À lire aussi</h2>
          <ul className="careerArticles__list careerArticles__list--compact">
            {otherArticles.map((a) => (
              <li key={a.slug} className="careerArticles__item">
                <Link className="careerArticles__itemTitle" to={`/conseils-carriere/${a.slug}`}>
                  {a.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
