// JobRadar sur Cloudflare Pages (formule gratuite).
//
// Le site est servi en fichiers, gratuits et sans limite. Ce programme ne
// repond que pour deux choses (voir _routes.json, ecrit par
// vite.cloudflare.ts) :
// - les plans du site, produits par la base, sous l'adresse du site ;
// - la fiche d'une offre : titre, description, texte et donnees structurees
//   sont mis dans la page envoyee, donc lisibles par Google, WhatsApp et les
//   assistants IA qui n'executent pas de JavaScript.
// Tout le monde recoit la meme page, robot ou non. Si la base ne repond pas a
// temps, on envoie le site tel quel : la page se remplit alors comme avant.
import { FACT_LINE, MD_HEADING } from "../lib/jobDescriptionFormat";
import { prepareSourceText } from "../lib/jobDescriptionPolish";
import {
  buildJobMetaDescription,
  buildJobMetaTitle,
  DEFAULT_DESCRIPTION,
  DEFAULT_TITLE,
  MIN_TEXT_FOR_SCHEMA,
  MIN_TEXT_TO_INDEX,
  toSchemaInput,
} from "../lib/jobPageMeta";
import { buildJobPostingSchema } from "../lib/jobPostingSchema";
import { cleanJobTitle, formatContract, formatLongDate } from "../lib/publicJobFormat";
import type { PublicJobFull } from "../lib/publicJobsPreview";
import { breadcrumb, esc, link, renderStaticPage, type StaticPage } from "./pageHtml";
import { isTrialHost, trialHeaders } from "./trial";

type Env = { ASSETS: { fetch(request: Request): Promise<Response> } };
type Context = { waitUntil(promise: Promise<unknown>): void };

// Valeurs publiques, posees a la construction par vite.cloudflare.ts.
declare const __SUPABASE_URL__: string;
declare const __SUPABASE_ANON_KEY__: string;

const JOB_PAGE = /^\/offres\/([0-9a-f]{8}-[0-9a-f-]{27})\/?$/i;
const SITEMAPS: Record<string, string> = {
  "/sitemap.xml": "index",
  "/sitemap-pages.xml": "pages",
  "/sitemap-offres.xml": "offres",
};
const JOB_TIMEOUT_MS = 2500;
const JOB_CACHE_SECONDS = 600;
const MAX_SOURCE_LENGTH = 40000;

function decodeEntities(text: string): string {
  const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  return text.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] !== "#") return named[code.toLowerCase()] ?? whole;
    const value = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
    return value > 0 && value <= 0x10ffff ? String.fromCodePoint(value) : whole;
  });
}

function htmlToLines(html: string): string {
  return decodeEntities(
    html
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "")
      .replace(/<li\b[^>]*>/gi, "\n- ")
      .replace(/<(br|hr|\/(p|div|li|ul|ol|h[1-6]|tr|section|article|blockquote))\b[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  );
}

/** Texte de l'offre, sans balise. Il n'est jamais remis en HTML sans esc(). */
function jobText(job: PublicJobFull): { text: string; truncated: boolean } {
  const raw = (job.description_text ?? "").trim().slice(0, MAX_SOURCE_LENGTH);
  if (!raw) return { text: "", truncated: false };
  if (/<(p|br|ul|ol|li|div|strong|b|h[1-6]|table|span)\b/i.test(raw)) {
    return { text: htmlToLines(raw), truncated: raw.length >= 39000 };
  }
  return prepareSourceText(raw, {
    title: job.title,
    company: job.company_name || cleanJobTitle(job.title, job.company_name).company,
    location: job.location,
    contract: formatContract(job.contract_type),
    sourceName: job.source_name,
  });
}

function toParagraphs(text: string): string[] {
  return text
    .split("\n")
    // Marques internes de jobDescriptionPolish (titre, fait), dieses et puces.
    .map((line) => line.replaceAll(MD_HEADING, "").replaceAll(FACT_LINE, "").replace(/^\s*(#{1,6}|[-*•])\s+/, "").replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

export function jobPage(job: PublicJobFull): StaticPage {
  const { text, truncated } = jobText(job);
  const paragraphs = toParagraphs(text);
  const plain = paragraphs.join(" ");
  const html = paragraphs.map((p) => `<p>${esc(p)}</p>`).join("");
  const path = `/offres/${job.id}`;
  const title = job.title?.trim() || DEFAULT_TITLE;

  const facts = [job.company_name, job.location, formatContract(job.contract_type)].filter(Boolean).join(" · ");
  const posted = formatLongDate(job.posted_at);
  const jsonLd: unknown[] = [
    breadcrumb([
      { name: "Offres d'emploi", path: "/offres" },
      { name: title, path },
    ]),
  ];
  const jsonLdIds = ["jsonld-breadcrumb"];
  // Meme regle que la page : pas de balisage sur une description coupee.
  const schema =
    !truncated && plain.length >= MIN_TEXT_FOR_SCHEMA ? buildJobPostingSchema(toSchemaInput(job, plain, html)) : null;
  if (schema) {
    jsonLd.push(schema);
    jsonLdIds.push("jobposting-jsonld");
  }

  return {
    path,
    title: buildJobMetaTitle(job),
    description: buildJobMetaDescription(job, plain),
    body: `<p>${link("/offres", "Toutes les offres")}</p><h1>${esc(title)}</h1>${facts ? `<p>${esc(facts)}</p>` : ""}${
      posted ? `<p>Publiée le ${esc(posted)}</p>` : ""
    }${html}`,
    jsonLd,
    jsonLdIds,
    noindex: plain.length < MIN_TEXT_TO_INDEX,
  };
}

function missingJobPage(id: string): StaticPage {
  return {
    path: `/offres/${id}`,
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    body: `<h1>Cette offre n'est plus en ligne</h1><p>${link("/offres", "Voir les offres ouvertes")}</p>`,
    jsonLd: [],
    noindex: true,
  };
}

async function loadJob(id: string, ctx: Context): Promise<PublicJobFull | null> {
  const cache = (globalThis as unknown as { caches?: { default?: Cache } }).caches?.default;
  const key = new Request(`https://cache.jobradar.invalid/offre/${id.toLowerCase()}`);
  const hit = await cache?.match(key).catch(() => undefined);
  if (hit) return ((await hit.json()) as PublicJobFull[])[0] ?? null;

  const res = await fetch(`${__SUPABASE_URL__}/rest/v1/rpc/jobradar_public_job_full`, {
    method: "POST",
    headers: {
      apikey: __SUPABASE_ANON_KEY__,
      Authorization: `Bearer ${__SUPABASE_ANON_KEY__}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ p_id: id }),
    signal: AbortSignal.timeout(JOB_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`base : ${res.status}`);
  const rows = (await res.json()) as PublicJobFull[];
  if (cache && rows.length > 0) {
    const copy = new Response(JSON.stringify(rows), {
      headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${JOB_CACHE_SECONDS}` },
    });
    ctx.waitUntil(cache.put(key, copy).catch(() => undefined));
  }
  return rows[0] ?? null;
}

async function jobResponse(url: URL, id: string, env: Env, ctx: Context): Promise<Response> {
  const shell = await env.ASSETS.fetch(new Request(new URL("/", url)));
  const html = await shell.text();
  const headers = { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" };
  try {
    const job = await loadJob(id, ctx);
    return new Response(renderStaticPage(html, job ? jobPage(job) : missingJobPage(id)), {
      status: job ? 200 : 404,
      headers,
    });
  } catch (error) {
    console.error("fiche d'offre servie sans son texte", error);
    return new Response(html, { status: 200, headers });
  }
}

async function sitemapResponse(url: URL, kind: string): Promise<Response> {
  const target = new URL(`${__SUPABASE_URL__}/functions/v1/public_sitemap`);
  // Le plan des offres est decoupe : ?after=<identifiant> donne la suite.
  url.searchParams.forEach((value, name) => target.searchParams.set(name, value));
  target.searchParams.set("kind", kind);
  const res = await fetch(target);
  return new Response(res.body, {
    status: res.status,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": res.ok ? "public, max-age=3600" : "no-store",
    },
  });
}

async function route(request: Request, env: Env, ctx: Context): Promise<Response> {
  const url = new URL(request.url);
  if (request.method === "GET" || request.method === "HEAD") {
    const kind = SITEMAPS[url.pathname];
    if (kind) return sitemapResponse(url, kind);
    const job = url.pathname.match(JOB_PAGE);
    if (job) return jobResponse(url, job[1], env, ctx);
  }
  return env.ASSETS.fetch(request);
}

export default {
  async fetch(request: Request, env: Env, ctx: Context): Promise<Response> {
    const response = await route(request, env, ctx);
    if (!isTrialHost(new URL(request.url).hostname)) return response;
    const copy = new Response(response.body, response);
    for (const [name, value] of Object.entries(trialHeaders(__SUPABASE_URL__))) copy.headers.set(name, value);
    return copy;
  },
};
