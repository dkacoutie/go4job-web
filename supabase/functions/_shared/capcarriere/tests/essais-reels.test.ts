// Defauts vus pendant les essais reels avec OpenAI, le 24 decembre 2026.
import test from "node:test";
import assert from "node:assert/strict";
import { applyGrounding } from "../grounding.ts";
import { openaiLlm } from "../openai.ts";
import { sansAveu, typoFr } from "../pipeline.ts";

const cvVide = () => ({ titre: "", profil: "", experiences: [], formation: [], competences: [], langues: [], certifications: [], autres: [] });

test("une phrase ou le candidat avoue un manque sort du texte", () => {
  assert.equal(sansAveu("Le français est ma langue d'enseignement. Pour la suite, je souhaite préciser comment ces études s'inscriront dans mon projet."), "Le français est ma langue d'enseignement.");
  assert.equal(sansAveu("J'ai une moyenne de 14,2/20. Je souhaite travailler dans une ONG."), "J'ai une moyenne de 14,2/20. Je souhaite travailler dans une ONG.");
});
test("ponctuation francaise, sans toucher aux heures ni aux liens", () => {
  assert.equal(typoFr("ce projet: comprendre ; voir 14:30 et https://a.b"), "ce projet\u00a0: comprendre\u00a0; voir 14:30 et https://a.b");
});
test("les chiffres de la formation sont admis dans la lettre, pas ceux inventes", () => {
  const l = (p: string) => ({ objet: "", paragraphes: [p], formule: "" });
  assert.equal(applyGrounding(cvVide(), l("Une formation de 90 crédits."), "Terminale", "90 crédits", true).warnings.length, 0);
  assert.match(applyGrounding(cvVide(), l("J'ai aidé 250 clients."), "Terminale", "90 crédits", true).warnings[0], /vérifie ce chiffre.*tu as donné/);
});
test("une panne passagere d'OpenAI (520) est reessayee", async () => {
  let n = 0;
  const f = (async () => {
    n++;
    if (n === 1) return new Response("<html>", { status: 520 });
    return Response.json({ status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: '{"a":"ok"}' }] }] });
  }) as unknown as typeof fetch;
  const llm = openaiLlm("cle", "gpt-6-luna", { fetchImpl: f, sleep: async () => {} });
  assert.deepEqual(await llm({ step: "t", system: "", user: "", schema: { type: "OBJECT", properties: { a: { type: "STRING" } } }, temperature: 0 }), { a: "ok" });
  assert.equal(n, 2);
});
