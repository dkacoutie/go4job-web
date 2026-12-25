// Appel a OpenAI (Responses API) avec une reponse JSON imposee par un schema.
// Meme contrat que geminiLlm : une fonction CcLlm. Sans import Deno.
//
// Confidentialite : `store: false`, aucun texte du candidat dans les journaux.
import { CcAiError, type CcAiCode, type CcLlm, type CcSchema } from "./gemini.ts";

const URL_OPENAI = "https://api.openai.com/v1/responses";
/** 429 et toute panne du serveur (520 vu le 24 dec. 2026) : on reessaie. */
const reessayable = (statut: number) => statut === 429 || statut >= 500;

/** Credit fini ou plafond atteint : reessayer ne sert a rien (docs OpenAI, error-codes). */
const CREDIT = new Set([
  "credit_balance_exhausted",
  "insufficient_quota",
  "billing_hard_limit_reached",
  "organization_spend_limit_exceeded",
  "project_spend_limit_exceeded",
  "api_key_spend_limit_exceeded",
  "organization_usage_limit_exceeded",
]);

/** Dollars par million de jetons : entree, entree deja en cache, sortie. Releve le 24 dec. 2026. */
export const PRIX: Record<string, [number, number, number]> = { "gpt-6-luna": [0.1, 0.01, 0.5] };

export type CcMesure = { step: string; modele: string; entree: number; cache: number; sortie: number; dollars: number | null; ms: number };

/** Schema Gemini (types en capitales) vers JSON Schema strict : tout est requis, rien en plus. */
export function schemaStrict(s: CcSchema): CcSchema {
  const { type, properties, items, nullable, ...reste } = s as Record<string, unknown> & { properties?: Record<string, CcSchema>; items?: CcSchema };
  delete reste.propertyOrdering;
  delete reste.required;
  const t = String(type ?? "").toLowerCase();
  const out: CcSchema = { ...reste, type: nullable ? [t, "null"] : t };
  if (nullable && Array.isArray(out.enum)) out.enum = [...(out.enum as unknown[]), null];
  if (properties) {
    out.properties = Object.fromEntries(Object.entries(properties).map(([k, v]) => [k, schemaStrict(v)]));
    out.required = Object.keys(properties);
    out.additionalProperties = false;
  }
  if (items) out.items = schemaStrict(items);
  return out;
}

export function coutDollars(modele: string, entree: number, cache: number, sortie: number): number | null {
  const p = PRIX[modele];
  return p ? ((entree - cache) * p[0] + cache * p[1] + sortie * p[2]) / 1e6 : null;
}

/** Une reponse peut contenir plusieurs messages : on prend la reponse finale, puis le premier JSON lisible. */
// deno-lint-ignore no-explicit-any
function lireReponse(data: any, step: string): unknown {
  // deno-lint-ignore no-explicit-any
  const messages = ((data?.output ?? []) as any[]).filter((o) => o?.type === "message");
  messages.sort((a, b) => Number(b.phase === "final_answer") - Number(a.phase === "final_answer"));
  let vu = false;
  for (const m of messages)
    for (const c of m.content ?? []) {
      if (c?.type === "refusal") throw new CcAiError("AI_REFUSED", step);
      if (c?.type !== "output_text" || !String(c.text ?? "").trim()) continue;
      vu = true;
      try {
        const v = JSON.parse(c.text);
        if (v && typeof v === "object") return v;
      } catch {
        // message de travail, on regarde le suivant
      }
    }
  throw new CcAiError(vu ? "AI_BAD_JSON" : "AI_EMPTY", step);
}

export function openaiLlm(
  apiKey: string,
  model: string,
  opts: {
    fetchImpl?: typeof fetch;
    backoffMs?: number[];
    sleep?: (ms: number) => Promise<void>;
    /** Heure limite (ms depuis 1970) pour toute la requete. */
    deadline?: number;
    now?: () => number;
    effort?: string;
    /** Effort propre a une etape : les textes a envoyer meritent plus de reflexion. */
    effortPar?: Record<string, string>;
    /** Recoit les quantites et le cout, jamais le texte. */
    mesurer?: (m: CcMesure) => void;
  } = {},
): CcLlm {
  const f = opts.fetchImpl ?? fetch;
  const attente = opts.backoffMs ?? [3000, 8000];
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = opts.now ?? Date.now;
  return async (call) => {
    const effort = opts.effortPar?.[call.step] ?? opts.effort ?? "low";
    const debut = now();
    const reste = () => (opts.deadline ? opts.deadline - now() : Infinity);
    const body = JSON.stringify({
      model,
      store: false,
      input: [
        { role: "system", content: call.system },
        { role: "user", content: call.user },
      ],
      reasoning: { effort },
      // Les modeles qui raisonnent refusent `temperature`.
      ...(effort === "none" ? { temperature: call.temperature } : {}),
      max_output_tokens: 16384,
      text: { format: { type: "json_schema", name: "reponse", strict: true, schema: schemaStrict(call.schema) } },
    });
    for (let essai = 0; ; essai++) {
      if (reste() < 5_000) throw new CcAiError("AI_BUSY", `${call.step} temps depasse`);
      const dernier = essai >= attente.length;
      const pause = () => sleep(Math.min(attente[essai], Math.max(0, reste() - 5_000)));
      const signal = Number.isFinite(reste()) ? AbortSignal.timeout(Math.max(1_000, reste() - 2_000)) : undefined;
      let res: Response;
      try {
        res = await f(URL_OPENAI, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
          body,
          signal,
        });
      } catch (e) {
        if (signal?.aborted) throw new CcAiError("AI_BUSY", `${call.step} temps depasse`);
        if (dernier) throw new CcAiError("AI_UNREACHABLE", e instanceof Error ? e.name : "reseau");
        await pause();
        continue;
      }
      if (!res.ok) {
        // Seuls le code et le type d'erreur sont lus : le message peut citer la demande.
        const err = (await res.json().catch(() => null))?.error ?? {};
        const code = String(err.code ?? "");
        if (CREDIT.has(code) || err.type === "insufficient_quota") throw new CcAiError("AI_CREDIT", code || "insufficient_quota");
        if (reessayable(res.status) && !dernier) {
          console.warn("capcarriere_ai retry", call.step, res.status, essai + 1);
          await pause();
          continue;
        }
        const fin: CcAiCode = res.status === 429 ? "AI_RATE_LIMITED" : res.status >= 500 ? "AI_BUSY" : "AI_ERROR";
        throw new CcAiError(fin, `${call.step} ${res.status} ${code || String(err.type ?? "")}`);
      }
      // deno-lint-ignore no-explicit-any
      let data: any;
      try {
        data = await res.json();
      } catch {
        throw new CcAiError(reste() < 5_000 ? "AI_BUSY" : "AI_BAD_JSON", call.step);
      }
      const u = data?.usage ?? {};
      const entree = Number(u.input_tokens ?? 0), sortie = Number(u.output_tokens ?? 0);
      const cache = Number(u.input_tokens_details?.cached_tokens ?? 0);
      // Un essai rate est paye aussi : il est mesure avant d'etre lu.
      opts.mesurer?.({ step: call.step, modele: model, entree, cache, sortie, dollars: coutDollars(model, entree, cache, sortie), ms: now() - debut });
      if (data?.status === "incomplete")
        throw new CcAiError(data.incomplete_details?.reason === "content_filter" ? "AI_REFUSED" : "AI_BAD_JSON", call.step);
      try {
        return lireReponse(data, call.step);
      } catch (e) {
        // JSON illisible ou vide : un seul nouvel essai.
        if (e instanceof CcAiError && e.code !== "AI_REFUSED" && essai === 0 && !dernier) continue;
        throw e;
      }
    }
  };
}
