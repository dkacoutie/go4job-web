// Tests de l'appel a Gemini, sans reseau. Lancer avec :
//   node --experimental-strip-types --test supabase/functions/_shared/capcarriere/tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { geminiLlm, CcAiError } from "../gemini.ts";

const CALL = { step: "essai", system: "s", user: "u", schema: { type: "OBJECT" }, temperature: 0 };
const ok = () =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"a":1}' }] } }] }), { status: 200 });
const busy = () => new Response("surcharge", { status: 503 });

function fakeFetch(answers: Array<() => Response>) {
  let n = 0;
  const f = (async () => answers[Math.min(n++, answers.length - 1)]()) as unknown as typeof fetch;
  return { f, count: () => n };
}

test("reessaie apres une surcharge passagere", async () => {
  const waits: number[] = [];
  const { f, count } = fakeFetch([busy, busy, ok]);
  const llm = geminiLlm("k", "m", f, [1, 2], async (ms) => void waits.push(ms));
  assert.deepEqual(await llm(CALL), { a: 1 });
  assert.equal(count(), 3);
  assert.deepEqual(waits, [1, 2]);
});

test("rend AI_BUSY si la surcharge dure", async () => {
  const { f, count } = fakeFetch([busy]);
  const llm = geminiLlm("k", "m", f, [1, 2], async () => {});
  await assert.rejects(llm(CALL), (e: unknown) => e instanceof CcAiError && e.code === "AI_BUSY");
  assert.equal(count(), 3);
});

test("ne reessaie pas une erreur de requete", async () => {
  const { f, count } = fakeFetch([() => new Response("mauvaise requete", { status: 400 })]);
  const llm = geminiLlm("k", "m", f, [1, 2], async () => {});
  await assert.rejects(llm(CALL), (e: unknown) => e instanceof CcAiError && e.code === "AI_ERROR");
  assert.equal(count(), 1);
});

test("passe au modele de secours au dernier essai si la surcharge dure", async () => {
  const modeles: string[] = [];
  const f = (async (url: string) => {
    modeles.push(String(url).includes("secours") ? "secours" : "principal");
    return modeles.length < 3 ? busy() : ok();
  }) as unknown as typeof fetch;
  const llm = geminiLlm("k", "principal", f, [1, 2], async () => {}, { secours: "secours" });
  assert.deepEqual(await llm(CALL), { a: 1 });
  assert.deepEqual(modeles, ["principal", "principal", "secours"]);
});

test("rend AI_BUSY sans appeler quand l'heure limite est passee", async () => {
  const { f, count } = fakeFetch([ok]);
  const llm = geminiLlm("k", "m", f, [1, 2], async () => {}, { deadline: 1_000, now: () => 999 });
  await assert.rejects(llm(CALL), (e: unknown) => e instanceof CcAiError && e.code === "AI_BUSY");
  assert.equal(count(), 0);
});

test("coupe un appel qui depasse l'heure limite", async () => {
  const f = ((_u: string, init: RequestInit) =>
    new Promise((_r, rej) => init.signal?.addEventListener("abort", () => rej(new Error("abort"))))) as unknown as typeof fetch;
  const llm = geminiLlm("k", "m", f, [1, 2], async () => {}, { deadline: Date.now() + 6_500 });
  const t0 = Date.now();
  // AbortSignal.timeout ne garde pas Node eveille : ce minuteur le fait pendant le test.
  const veille = setTimeout(() => {}, 10_000);
  await assert.rejects(llm(CALL), (e: unknown) => e instanceof CcAiError && e.code === "AI_BUSY");
  clearTimeout(veille);
  assert.ok(Date.now() - t0 < 6_000);
});
