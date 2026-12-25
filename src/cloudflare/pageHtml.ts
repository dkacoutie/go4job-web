// Page HTML lisible sans JavaScript, a partir de index.html (la coquille du
// site). Sert a la construction (vite.pagesDirectes.ts) et a Cloudflare
// (worker.ts) : un seul endroit pour les balises lues par les robots.

export const SITE_URL = "https://jobradar.go4jobapp.com";

export type StaticPage = {
  path: string;
  title: string;
  description: string;
  body: string;
  jsonLd: unknown[];
  /** Identifiants des donnees structurees, dans l'ordre de jsonLd. */
  jsonLdIds?: string[];
  noindex?: boolean;
};

export const esc = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const jsonForScript = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");

export const link = (href: string, label: string) => `<a href="${esc(href)}">${esc(label)}</a>`;

export function breadcrumb(crumbs: Array<{ name: string; path: string }>) {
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

export function renderStaticPage(shell: string, page: StaticPage): string {
  const title = esc(`${page.title} | JobRadar`);
  const description = esc(page.description);
  const url = `${SITE_URL}${page.path}`;
  // Memes identifiants que useJsonLd : React reprend ces balises, sans doublon.
  const ids =
    page.jsonLdIds ?? (page.jsonLd.length > 1 ? ["jsonld-article", "jsonld-breadcrumb"] : ["jsonld-breadcrumb"]);
  const head = [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<meta name="robots" content="${page.noindex ? "noindex" : "index"}, follow" />`,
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
