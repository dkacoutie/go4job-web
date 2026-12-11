import { Link, useSearchParams } from "react-router-dom";
import { usePageMeta } from "./lib/usePageMeta";
import { isCareerArticlePublished, listCareerArticles } from "./lib/careerArticlesContent";
import { GUIDE_AVATAR_URL, WHATSAPP_CHANNEL_URL } from "./lib/jobradarVoice";
import "./App.css";
import "./CareerArticles.css";

function formatDate(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

// Blog emploi de JobRadar. Les articles sont dans src/lib/careerArticlesContent.ts
// et src/lib/blogArticlesAma.ts. Un article n'apparait qu'a partir de sa date
// de sortie (publishedAt). L'adresse ?apercu=1 montre aussi les articles
// programmes, pour les relire avant leur sortie.
export default function CareerArticlesPage() {
  const [searchParams] = useSearchParams();
  const preview = searchParams.get("apercu") === "1";

  usePageMeta({
    title: "Le blog emploi",
    description:
      "Conseils gratuits pour chercher un emploi en Côte d'Ivoire : CV, logiciels de tri (ATS), fausses offres, premier emploi, candidature par mail.",
    path: "/conseils-carriere",
    noindex: preview,
  });

  const articles = listCareerArticles(preview);

  return (
    <div className="app-narrow careerArticles">
      <div className="careerArticles__hero">
        <img className="careerArticles__heroAvatar" src={GUIDE_AVATAR_URL} alt="" width={56} height={56} />
        <div>
          <h1>Le blog emploi</h1>
          <p className="careerArticles__lead">
            Chaque semaine, Ama, l'assistante automatique de JobRadar, partage une astuce pour ta recherche
            d'emploi. Comment passer les logiciels de tri, repérer une fausse offre, écrire un premier CV. C'est
            gratuit, et tu peux le partager à qui en a besoin.
          </p>
        </div>
      </div>

      {preview && (
        <p className="careerArticles__previewNote">
          Mode aperçu : les articles programmés sont visibles ici, avec leur date de sortie. Les visiteurs ne les
          voient pas avant cette date.
        </p>
      )}

      <ul className="careerArticles__list">
        {articles.map((article) => {
          const scheduled = !isCareerArticlePublished(article);
          const to = `/conseils-carriere/${article.slug}${preview ? "?apercu=1" : ""}`;
          return (
            <li key={article.slug} className="careerArticles__item">
              {article.category && <span className="careerArticles__category">{article.category}</span>}
              <Link className="careerArticles__itemTitle" to={to}>
                {article.title}
              </Link>
              <p className="careerArticles__itemDescription">{article.description}</p>
              <span className="careerArticles__itemDate">
                {scheduled ? `Programmé le ${formatDate(article.publishedAt)}` : formatDate(article.publishedAt)}
              </span>
            </li>
          );
        })}
      </ul>

      <div className="careerArticles__cta">
        <p>Tu veux recevoir l'article de la semaine sans venir le chercher ?</p>
        <div className="careerArticles__ctaButtons">
          {WHATSAPP_CHANNEL_URL && (
            <a className="careerArticles__ctaButton" href={WHATSAPP_CHANNEL_URL} target="_blank" rel="noopener noreferrer">
              Suivre la chaîne WhatsApp
            </a>
          )}
          <Link className="careerArticles__ctaButton careerArticles__ctaButton--ghost" to="/offres">
            Voir les offres
          </Link>
        </div>
      </div>
    </div>
  );
}
