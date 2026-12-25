import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Plugin } from "vite";
import { listCareerArticles, type CareerArticle, type CareerArticleBlock } from "./src/lib/careerArticlesContent";
import { PUBLIC_JOB_HUBS, PUBLIC_LISTING_PAGES, type PublicLocationConfig } from "./src/lib/publicLocationsConfig";
import { breadcrumb, esc, link, renderStaticPage, SITE_URL, type StaticPage } from "./src/cloudflare/pageHtml";

// Pages lisibles sans JavaScript (24/12/2026).
//
// Avant, toutes les adresses du site recevaient le meme fichier : titre
// « JobRadar », corps vide. Google devait executer le site pour decouvrir ce
// que dit chaque page, et les assistants IA qui n'executent pas de JavaScript
// ne voyaient rien. A chaque construction, ce module ecrit un vrai fichier HTML
// (titre, description, adresse officielle, texte, liens, donnees structurees)
// pour les pages dont l'adresse ne change pas : lieux, metiers, teletravail et
// articles. React remplace ensuite ce texte par la page complete.
//
// Les textes viennent des memes fichiers que le site : rien a tenir a jour en
// double. Aucun appel a la base, aucun cout d'execution.

const HUBS_LASTMOD = "2026-12-24";

const listingLinks = (current: string) =>
  `<p>${PUBLIC_LISTING_PAGES.filter((p) => p.slug !== current)
    .map((p) => link(`/offres/${p.slug}`, p.h1))
    .join(" · ")}</p>`;

function listingPage(page: PublicLocationConfig): StaticPage {
  const about = page.about
    ? `<h2>${esc(page.about.heading)}</h2>${page.about.paragraphs.map((p) => `<p>${esc(p)}</p>`).join("")}`
    : "";
  return {
    path: `/offres/${page.slug}`,
    title: page.metaTitle,
    description: page.introFallback,
    body: `<p>${link("/offres", "Toutes les offres")}</p><h1>${esc(page.h1)}</h1><p>${esc(
      page.introFallback,
    )} Tout se lit gratuitement, sans compte.</p>${about}${listingLinks(page.slug)}`,
    jsonLd: [
      breadcrumb([
        { name: "Offres d'emploi", path: "/offres" },
        { name: page.breadcrumbLabel, path: `/offres/${page.slug}` },
      ]),
    ],
  };
}

function blockHtml(block: CareerArticleBlock): string {
  if (block.kind === "h2") return `<h2>${esc(block.text)}</h2>`;
  if (block.kind === "p") return `<p>${esc(block.text)}</p>`;
  if (block.kind === "quote") return `<blockquote>${block.lines.map((l) => `<p>${esc(l)}</p>`).join("")}</blockquote>`;
  return `<${block.kind}>${block.items.map((i) => `<li>${esc(i)}</li>`).join("")}</${block.kind}>`;
}

function articlePage(article: CareerArticle): StaticPage {
  const path = `/conseils-carriere/${article.slug}`;
  return {
    path,
    title: article.title,
    description: article.description,
    body: `<p>${link("/conseils-carriere", "Tous les articles")}</p><h1>${esc(article.title)}</h1><p>${esc(
      article.intro,
    )}</p>${article.blocks.map(blockHtml).join("")}<p>${link("/offres", "Voir les offres ouvertes")}</p>`,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        headline: article.title,
        description: article.description,
        datePublished: article.publishedAt,
        inLanguage: "fr",
        mainEntityOfPage: `${SITE_URL}${path}`,
        author: { "@type": "Organization", name: "JobRadar", url: SITE_URL },
        publisher: { "@type": "Organization", name: "JobRadar", url: SITE_URL },
      },
      breadcrumb([
        { name: "Blog emploi", path: "/conseils-carriere" },
        { name: article.title, path },
      ]),
    ],
  };
}

export function staticPages(): StaticPage[] {
  return [...PUBLIC_LISTING_PAGES.map(listingPage), ...listCareerArticles().map(articlePage)];
}

export function hubsSitemap(): string {
  const urls = PUBLIC_JOB_HUBS.map(
    (h) => `  <url>\n    <loc>${SITE_URL}/offres/${h.slug}</loc>\n    <lastmod>${HUBS_LASTMOD}</lastmod>\n  </url>`,
  ).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function pagesDirectes(): Plugin {
  let outDir = "dist";
  return {
    name: "jobradar-pages-directes",
    apply: "build",
    configResolved(config) {
      outDir = join(config.root, config.build.outDir);
    },
    closeBundle() {
      const shell = readFileSync(join(outDir, "index.html"), "utf8");
      const pages = staticPages();
      for (const page of pages) {
        const file = join(outDir, `${page.path.slice(1)}.html`);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, renderStaticPage(shell, page));
      }
      writeFileSync(join(outDir, "sitemap-metiers.xml"), hubsSitemap());
      console.log(`pages directes : ${pages.length} fichiers HTML et sitemap-metiers.xml`);
    },
  };
}
