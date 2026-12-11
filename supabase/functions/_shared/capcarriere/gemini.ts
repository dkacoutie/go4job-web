// Appel a Gemini avec une reponse JSON imposee par un schema.
// Sans import Deno : `fetch` est global sous Deno comme sous Node.

export type CcSchema = Record<string, unknown>;

export type CcLlmCall = {
  /** Nom de l'etape, pour les journaux et les tests. */
  step: string;
  system: string;
  user: string;
  schema: CcSchema;
  temperature: number;
};

/** Fonction d'IA injectable : la vraie appelle Gemini, les tests en passent une fausse. */
export type CcLlm = (call: CcLlmCall) => Promise<unknown>;

export type CcAiCode = "AI_UNREACHABLE" | "AI_RATE_LIMITED" | "AI_BUSY" | "AI_ERROR" | "AI_REFUSED" | "AI_EMPTY" | "AI_BAD_JSON";

export class CcAiError extends Error {
  code: CcAiCode;
  constructor(code: CcAiCode, detail = "") {
    super(`${code}${detail ? `: ${detail}` : ""}`);
    this.code = code;
  }
}

/** Statuts ou Gemini demande de reessayer plus tard (surcharge passagere). */
const RETRYABLE = new Set([429, 500, 502, 503, 504]);

export function geminiLlm(
  apiKey: string,
  model: string,
  fetchImpl: typeof fetch = fetch,
  // Attente avant chaque nouvel essai, en millisecondes. Les tests passent [].
  backoffMs: number[] = [3000, 8000],
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): CcLlm {
  return async (call) => {
    const body = JSON.stringify({
      systemInstruction: { parts: [{ text: call.system }] },
      contents: [{ role: "user", parts: [{ text: call.user }] }],
      generationConfig: {
        temperature: call.temperature,
        maxOutputTokens: 16384,
        responseMimeType: "application/json",
        responseSchema: call.schema,
      },
    });
    let res!: Response;
    for (let attempt = 0; ; attempt++) {
      try {
        res = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body,
        });
      } catch (e) {
        if (attempt < backoffMs.length) {
          await sleep(backoffMs[attempt]);
          continue;
        }
        throw new CcAiError("AI_UNREACHABLE", String(e));
      }
      if (!RETRYABLE.has(res.status) || attempt >= backoffMs.length) break;
      await res.body?.cancel();
      console.warn("capcarriere_ai retry", call.step, res.status, attempt + 1);
      await sleep(backoffMs[attempt]);
    }
    if (res.status === 429) throw new CcAiError("AI_RATE_LIMITED");
    if (res.status === 503) throw new CcAiError("AI_BUSY", call.step);
    if (!res.ok) throw new CcAiError("AI_ERROR", `${call.step} ${res.status} ${(await res.text()).slice(0, 300)}`);

    // deno-lint-ignore no-explicit-any
    const data: any = await res.json();
    const cand = data?.candidates?.[0];
    if (!cand || cand.finishReason === "SAFETY" || cand.finishReason === "PROHIBITED_CONTENT") throw new CcAiError("AI_REFUSED", call.step);
    const text = (cand.content?.parts ?? [])
      // deno-lint-ignore no-explicit-any
      .filter((p: any) => typeof p.text === "string" && !p.thought)
      // deno-lint-ignore no-explicit-any
      .map((p: any) => p.text)
      .join("")
      .trim();
    if (!text) throw new CcAiError("AI_EMPTY", call.step);
    try {
      return JSON.parse(text);
    } catch {
      throw new CcAiError("AI_BAD_JSON", call.step);
    }
  };
}

// Petits constructeurs de schema au format attendu par Gemini.
export const S = {
  str: (description?: string): CcSchema => ({ type: "STRING", ...(description ? { description } : {}) }),
  int: (description?: string): CcSchema => ({ type: "INTEGER", ...(description ? { description } : {}) }),
  bool: (description?: string): CcSchema => ({ type: "BOOLEAN", ...(description ? { description } : {}) }),
  enumStr: (values: string[], description?: string): CcSchema => ({ type: "STRING", enum: values, ...(description ? { description } : {}) }),
  arr: (items: CcSchema, description?: string): CcSchema => ({ type: "ARRAY", items, ...(description ? { description } : {}) }),
  obj: (properties: Record<string, CcSchema>, description?: string): CcSchema => ({
    type: "OBJECT",
    properties,
    required: Object.keys(properties),
    propertyOrdering: Object.keys(properties),
    ...(description ? { description } : {}),
  }),
};
