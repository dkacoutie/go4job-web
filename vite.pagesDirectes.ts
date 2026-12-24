import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Plugin } from "vite";
import { listCareerArticles, type CareerArticle, type CareerArticleBlock } from "./src/lib/careerArticlesContent";
import { PUBLIC_JOB_HUBS, PUBLIC_LISTING_PAGES, type PublicLocationConfig } from "./src/lib/publicLocationsConfig";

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

const SITE_URL = "https://jobradar.go4jobapp.com";
const HUBS_LASTMOD = "2026-12-24";

type StaticPage = { path: string; title: string; description: string; body: string; jsonLd: unknown[] };

const esc = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const jsonForScript = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");

const link = (href: string, label: string) => `<a href="${esc(href)}">${esc(label)}</a>`;

function breadcrumb(crumbs: Array<{ name: string; path: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [{ name: "Accueil", path: "/" }, ...crumbs].map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: `${SITE_URL}${c.path}`,
    })),
  };
}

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
    )} Chaque offre se lit en entier, gratuitement et sans compte.</p>${about}${listingLinks(page.slug)}`,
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

export function renderStaticPage(shell: string, page: StaticPage): string {
  const title = esc(`${page.title} | JobRadar`);
  const description = esc(page.description);
  const url = `${SITE_URL}${page.path}`;
  // Memes identifiants que useJsonLd : React reprend ces balises, sans doublon.
  const ids = page.jsonLd.length > 1 ? ["jsonld-article", "jsonld-breadcrumb"] : ["jsonld-breadcrumb"];
  const head = [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<meta name="robots" content="index, follow" />`,
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:site_name" content="JobRadar" />`,
    `<meta property="og:image" content="${SITE_URL}/partage/1-lancement.png" />`,
    ...page.jsonLd.map((d, i) => `<script type="application/ld+json" id="${ids[i]}">${jsonForScript(d)}</script>`),
  ].join("\n    ");
  const titleTag = /<title>[^<]*<\/title>/;
  const descriptionTag = /<meta\s+name="description"\s+content="[^"]*"\s*\/>/;
  const root = '<div id="root"></div>';
  if (!titleTag.test(shell) || !descriptionTag.test(shell) || !shell.includes(root)) {
    throw new Error("pages directes : index.html a change de forme (titre, description ou #root introuvable)");
  }
  return shell
    .replace(descriptionTag, "")
    .replace(titleTag, () => head)
    .replace(
      root,
      () =>
        `<div id="root"><main style="max-width:760px;margin:0 auto;padding:32px 20px;line-height:1.65">${page.body}</main></div>`,
    );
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
