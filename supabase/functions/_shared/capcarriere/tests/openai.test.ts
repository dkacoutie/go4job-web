// Tests de l'appel a OpenAI, sans reseau.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CcAiError, S } from "../gemini.ts";
import { coutDollars, openaiLlm, schemaStrict, type CcMesure } from "../openai.ts";

const CALL = { step: "essai", system: "s", user: "u", schema: S.obj({ a: S.int(), l: S.arr(S.obj({ x: S.enumStr(["o", "n"]) })) }), temperature: 0.4 };
const msg = (text: string, phase?: string) => ({ type: "message", phase, content: [{ type: "output_text", text }] });
const rep = (output: unknown[], plus = {}) => () =>
  new Response(JSON.stringify({ status: "completed", output, usage: { input_tokens: 1000, output_tokens: 200, input_tokens_details: { cached_tokens: 100 } }, ...plus }), { status: 200 });
const err = (status: number, error: unknown) => () => new Response(JSON.stringify({ error }), { status });
function faux(answers: Array<() => Response>) {
  const corps: Record<string, unknown>[] = [];
  const f = (async (_u: string, init: RequestInit) => {
    corps.push(JSON.parse(String(init.body)));
    return answers[Math.min(corps.length - 1, answers.length - 1)]();
  }) as unknown as typeof fetch;
  return { f, corps };
}
const llm = (f: typeof fetch, plus = {}) => openaiLlm("k", "gpt-6-luna", { fetchImpl: f, backoffMs: [1, 1], sleep: async () => {}, ...plus });
const code = (c: string) => (e: unknown) => e instanceof CcAiError && e.code === c;

test("schema strict : types en minuscules, tout requis, rien en plus", () => {
  const s = schemaStrict(CALL.schema) as Record<string, any>;
  assert.equal(s.type, "object");
  assert.equal(s.additionalProperties, false);
  assert.deepEqual(s.required, ["a", "l"]);
  assert.equal(s.properties.l.items.additionalProperties, false);
  assert.deepEqual(s.properties.l.items.properties.x.enum, ["o", "n"]);
  assert.ok(!JSON.stringify(s).includes("propertyOrdering"));
});
test("rien n'est garde chez OpenAI, et pas de temperature quand le modele raisonne", async () => {
  const { f, corps } = faux([rep([msg('{"a":1}')])]);
  assert.deepEqual(await llm(f)(CALL), { a: 1 });
  assert.equal(corps[0].store, false);
  assert.ok(!("temperature" in corps[0]));
  await llm(f, { effort: "none" })(CALL);
  assert.equal(corps[1].temperature, 0.4);
});
test("prend la reponse finale quand un message de travail s'ajoute", async () => {
  const { f, corps } = faux([rep([msg("notes de travail", "commentary"), msg('{"a":2}', "final_answer")])]);
  assert.deepEqual(await llm(f)(CALL), { a: 2 });
  assert.equal(corps.length, 1);
});
test("credit fini : arret net, sans nouvel essai", async () => {
  for (const e of [{ code: "credit_balance_exhausted" }, { type: "insufficient_quota" }, { code: "project_spend_limit_exceeded" }]) {
    const { f, corps } = faux([err(429, e)]);
    await assert.rejects(llm(f)(CALL), code("AI_CREDIT"));
    assert.equal(corps.length, 1);
  }
});
test("trop de demandes : reessaie, puis le dit", async () => {
  const a = faux([err(429, { code: "rate_limit_exceeded" }), rep([msg('{"a":1}')])]);
  assert.deepEqual(await llm(a.f)(CALL), { a: 1 });
  const b = faux([err(429, { code: "rate_limit_exceeded" })]);
  await assert.rejects(llm(b.f)(CALL), code("AI_RATE_LIMITED"));
  assert.equal(b.corps.length, 3);
});
test("cle refusee : pas de nouvel essai, et le message d'OpenAI n'est pas recopie", async () => {
  const { f, corps } = faux([err(401, { message: "Incorrect API key provided: sk-secret", code: "invalid_api_key" })]);
  await assert.rejects(llm(f)(CALL), (e: unknown) => e instanceof CcAiError && e.code === "AI_ERROR" && !e.message.includes("secret"));
  assert.equal(corps.length, 1);
});
test("JSON illisible : un seul nouvel essai", async () => {
  const { f, corps } = faux([rep([msg("pas du json")])]);
  await assert.rejects(llm(f)(CALL), code("AI_BAD_JSON"));
  assert.equal(corps.length, 2);
});
test("refus et reponse coupee", async () => {
  await assert.rejects(llm(faux([rep([{ type: "message", content: [{ type: "refusal", refusal: "non" }] }])]).f)(CALL), code("AI_REFUSED"));
  await assert.rejects(llm(faux([rep([], { status: "incomplete", incomplete_details: { reason: "max_output_tokens" } })]).f)(CALL), code("AI_BAD_JSON"));
});
test("mesure le cout, sans texte", async () => {
  const m: CcMesure[] = [];
  await llm(faux([rep([msg('{"a":1}')])]).f, { mesurer: (x: CcMesure) => m.push(x) })(CALL);
  assert.equal(m.length, 1);
  assert.ok(Math.abs(m[0].dollars! - (900 * 0.1 + 100 * 0.01 + 200 * 0.5) / 1e6) < 1e-12);
  assert.equal(coutDollars("inconnu", 1, 0, 1), null);
});
test("s'arrete avant l'heure limite", async () => {
  const { f, corps } = faux([rep([msg('{"a":1}')])]);
  await assert.rejects(llm(f, { deadline: 1000, now: () => 999 })(CALL), code("AI_BUSY"));
  assert.equal(corps.length, 0);
});
