// Outils communs de l'IA JobRadar (analyse du CV, candidature prête).
//
// Règles :
// - Google Gemini. Sur la formule gratuite, Google peut lire les textes reçus :
//   on retire donc les coordonnées (nom, e-mail, téléphone, liens, adresse)
//   avant tout envoi. La signature est ajoutée après, par le serveur.
// - Réponses courtes et rapides : réflexion de l'IA coupée, délai borné.
// - L'IA ne décide de rien : elle structure et rédige, le candidat relit.

export const IA_MODEL = Deno.env.get("JOBRADAR_AI_MODEL") ?? "gemini-flash-latest";

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const URL_RE = /\b(?:https?:\/\/|www\.)\S+|\b(?:linkedin|github|behance|dribbble)\.com\/\S*/gi;
const PHONE_RE = /(?:\+|00)?\d[\d\s().-]{7,}\d/g;
const ADDRESS_LINE_RE = /^\s*(?:adresse|address|domicile|né\(?e?\)? le|née? le|date de naissance|birth|nationalit[ée]|situation familiale|permis)\b.*$/gim;

function looksLikeName(line: string): boolean {
  const t = line.trim();
  if (!t || t.length > 50 || /\d|@|:|\|/.test(t)) return false;
  const words = t.split(/\s+/);
  if (words.length < 2 || words.length > 4) return false;
  return words.every((w) => /^[\p{L}][\p{L}'.-]*$/u.test(w));
}

/** Premier vrai nom en tête de CV (2 à 4 mots, sans chiffre), sinon null. */
export function nameFromCv(text: string): string | null {
  const first = text.split(/\r?\n/).map((l) => l.trim()).find(Boolean) ?? "";
  if (!looksLikeName(first)) return null;
  return first
    .toLowerCase()
    .replace(/(^|[\s'-])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase());
}

/** Retire coordonnées et identité du texte d'un CV avant de l'envoyer à l'IA. */
export function anonymiseCv(text: string): string {
  const lines = text.split(/\r?\n/);
  const firstIdx = lines.findIndex((l) => l.trim());
  if (firstIdx >= 0 && looksLikeName(lines[firstIdx])) lines[firstIdx] = "[nom retiré]";
  return lines
    .join("\n")
    .replace(EMAIL_RE, "[e-mail retiré]")
    .replace(URL_RE, "[lien retiré]")
    .replace(ADDRESS_LINE_RE, "")
    .replace(PHONE_RE, (m) => (m.replace(/\D/g, "").length >= 9 ? "[téléphone retiré]" : m))
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|noscript|svg|nav|header|footer|form|aside)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|section|tr)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_m, n: string) => String.fromCharCode(Number(n)))
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*/g, "\n")
    .trim();
}

// deno-lint-ignore no-explicit-any
function findJobPosting(node: any): any {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const n of node) {
      const f = findJobPosting(n);
      if (f) return f;
    }
    return null;
  }
  const t = node["@type"];
  if (t === "JobPosting" || (Array.isArray(t) && t.includes("JobPosting"))) return node;
  if (node["@graph"]) return findJobPosting(node["@graph"]);
  return null;
}

/**
 * Lit le texte complet d'une offre sur sa page d'origine quand la base n'a
 * qu'un extrait (Adzuna, flux RSS). Ordre : données JobPosting de la page,
 * bloc d'annonce Adzuna, puis texte principal. Renvoie null en cas d'échec.
 */
export async function fetchFullJobText(url: string | null | undefined, minLen: number): Promise<string | null> {
  if (!url || !/^https:\/\//i.test(url)) return null;
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; JobRadarBot/1.0; +https://jobradar.go4jobapp.com)",
        "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8",
        Accept: "text/html",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok || !(res.headers.get("content-type") ?? "").includes("html")) return null;
    const html = (await res.text()).slice(0, 1_500_000);

    let text = "";
    for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
      try {
        const jp = findJobPosting(JSON.parse(m[1].trim()));
        if (jp?.description) {
          text = htmlToText(String(jp.description));
          break;
        }
      } catch {
        /* bloc illisible, on continue */
      }
    }
    if (text.length < minLen) {
      const adz = html.match(/<section[^>]*class="[^"]*adp-body[^"]*"[^>]*>([\s\S]*?)<\/section>/i);
      if (adz) text = htmlToText(adz[1]);
    }
    if (text.length < minLen) {
      const main = html.match(/<(main|article)[^>]*>([\s\S]*?)<\/\1>/i);
      const candidate = htmlToText(main ? main[2] : html);
      if (candidate.length > text.length) text = candidate;
    }
    text = text.slice(0, 9000);
    return text.length >= minLen ? text : null;
  } catch {
    return null;
  }
}

export type GeminiResult<T> =
  | { ok: true; data: T; ms: number; model: string }
  | { ok: false; error: string; status?: number };

/** Modèle de secours, plus rapide, si le premier ne répond pas à temps. */
export const IA_MODEL_SECOURS = Deno.env.get("JOBRADAR_AI_MODEL_FALLBACK") ?? "gemini-flash-lite-latest";

async function geminiOnce<T>(
  model: string,
  system: string,
  prompt: string,
  opts: { maxTokens?: number; temperature?: number; timeoutMs?: number; schema?: Record<string, unknown> },
): Promise<GeminiResult<T>> {
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) return { ok: false, error: "AI_NOT_CONFIGURED" };
  const t0 = Date.now();
  // Gemini 3 : thinkingLevel « low » (« minimal » n'est pas accepté par tous) ;
  // Gemini 2.5 : thinkingBudget. Dans cet ordre.
  const thinkingOptions: Array<Record<string, unknown> | null> = [
    { thinkingLevel: "low" },
    { thinkingLevel: "minimal" },
    { thinkingBudget: 0 },
    null,
  ];
  let lastStatus: number | undefined;

  for (const thinking of thinkingOptions) {
    const generationConfig: Record<string, unknown> = {
      temperature: opts.temperature ?? 0.4,
      maxOutputTokens: opts.maxTokens ?? 2048,
      responseMimeType: "application/json",
    };
    // Schéma imposé : la réponse est toujours un JSON valide, même pour le modèle léger.
    if (opts.schema) generationConfig.responseSchema = opts.schema;
    if (thinking) generationConfig.thinkingConfig = thinking;
    const tTry = Date.now();
    let res: Response;
    try {
      res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig,
          }),
          signal: AbortSignal.timeout(opts.timeoutMs ?? 30000),
        },
      );
    } catch {
      console.warn("gemini_timeout", model, JSON.stringify(thinking), Date.now() - tTry);
      return { ok: false, error: "AI_UNREACHABLE" };
    }
    console.log("gemini_try", model, JSON.stringify(thinking), res.status, Date.now() - tTry);
    if (res.status === 400 || res.status === 404) {
      // Option de réflexion ou modèle refusé : on essaie la suite.
      lastStatus = res.status;
      console.warn("gemini_refus", res.status, (await res.text()).slice(0, 300));
      if (res.status === 404) break;
      continue;
    }
    if (res.status === 429) return { ok: false, error: "AI_RATE_LIMITED", status: 429 };
    if (!res.ok) {
      console.error("gemini_error", res.status, (await res.text()).slice(0, 300));
      return { ok: false, error: "AI_ERROR", status: res.status };
    }
    // deno-lint-ignore no-explicit-any
    const data: any = await res.json();
    const cand = data?.candidates?.[0];
    if (!cand || cand.finishReason === "SAFETY" || cand.finishReason === "PROHIBITED_CONTENT") {
      return { ok: false, error: "AI_REFUSED" };
    }
    const raw = (cand.content?.parts ?? [])
      // deno-lint-ignore no-explicit-any
      .filter((p: any) => typeof p.text === "string" && !p.thought)
      // deno-lint-ignore no-explicit-any
      .map((p: any) => p.text)
      .join("")
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "");
    try {
      return { ok: true, data: JSON.parse(raw) as T, ms: Date.now() - t0, model };
    } catch {
      console.error("gemini_bad_json", cand.finishReason, raw.slice(0, 200));
      return { ok: false, error: "AI_BAD_JSON" };
    }
  }
  return { ok: false, error: "AI_ERROR", status: lastStatus };
}

/**
 * Appel Gemini qui renvoie un objet JSON. Réflexion coupée quand le modèle le
 * permet. Si le modèle principal ne répond pas à temps ou se trompe de format,
 * le modèle de secours, plus rapide, prend le relais.
 */
export async function geminiJson<T>(
  system: string,
  prompt: string,
  opts: {
    maxTokens?: number;
    temperature?: number;
    timeoutMs?: number;
    fallbackTimeoutMs?: number;
    schema?: Record<string, unknown>;
    /** "leger" : le modèle rapide d'abord (extraction), le principal en secours. */
    ordre?: "principal" | "leger";
  } = {},
): Promise<GeminiResult<T>> {
  const [premier, second] = opts.ordre === "leger" ? [IA_MODEL_SECOURS, IA_MODEL] : [IA_MODEL, IA_MODEL_SECOURS];
  let first = await geminiOnce<T>(premier, system, prompt, opts);
  if (!first.ok && first.status === 503) {
    // Modèle saturé : un seul nouvel essai après une courte pause.
    await new Promise((r) => setTimeout(r, 1500));
    first = await geminiOnce<T>(premier, system, prompt, opts);
  }
  if (first.ok || first.error === "AI_NOT_CONFIGURED" || first.error === "AI_REFUSED") return first;
  if (second === premier) return first;
  return await geminiOnce<T>(second, system, prompt, { ...opts, timeoutMs: opts.fallbackTimeoutMs ?? 30000 });
}

/** Petits raccourcis pour écrire les schémas de réponse Gemini. */
export const S = {
  str: (nullable = false) => ({ type: "STRING", ...(nullable ? { nullable: true } : {}) }),
  num: (nullable = false) => ({ type: "NUMBER", ...(nullable ? { nullable: true } : {}) }),
  list: (items: Record<string, unknown>) => ({ type: "ARRAY", items }),
  obj: (properties: Record<string, unknown>, required: string[] = Object.keys(properties)) => ({
    type: "OBJECT",
    properties,
    required,
  }),
};

/** Nettoie un texte rédigé par l'IA : pas de tiret cadratin, pas de markdown. */
export function cleanAiText(s: unknown): string {
  return String(s ?? "")
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/^#+\s*/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function strList(v: unknown, max = 20, maxLen = 120): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const x of v) {
    const s = cleanAiText(x).replace(/\s+/g, " ");
    const k = s.toLowerCase();
    if (!s || s.length > maxLen || seen.has(k)) continue;
    seen.add(k);
    out.push(s);
    if (out.length >= max) break;
  }
  return out;
}
