// Controles des documents faits sur l'appareil. node --test scripts/tests/verifier.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { citeNom, compterMots, verifierCv, verifierLettre, verifierReponse } from "../../src/capcarriere/verifier.ts";
import { ajouterPhrase, ecouter, MESSAGES_DICTEE } from "../../src/capcarriere/dictee.ts";
import { FICHES } from "../../src/capcarriere/parcours/donnees.ts";

const C = { formation: "Master Économie du développement", etablissement: "École d'économie, Université Clermont Auvergne" };
const non = (r: { ok: boolean; texte: string }[]) => r.filter((x) => !x.ok).map((x) => x.texte).join(" | ");
const BONNE = `Madame, Monsieur, je termine une licence d'économie et je demande le master Économie du développement de l'Université Clermont Auvergne. ${"En stage, j'ai contrôlé 320 questionnaires auprès de producteurs et j'ai compris ce qui me manquait pour évaluer un prêt. ".repeat(9)}`;

test("une lettre complète passe, une lettre d'une autre école est repérée", () => {
  assert.equal(non(verifierLettre(BONNE, C)), "");
  assert.match(non(verifierLettre(BONNE.replace("Clermont Auvergne", "de Liège"), C)), /établissement manque/);
  assert.match(non(verifierLettre(BONNE.replace("Économie du développement", "Santé publique"), C)), /formation manque/);
});
test("blancs, formules, longueur, accents", () => {
  assert.match(non(verifierLettre(`${BONNE} [nom du cours]`, C)), /blanc à remplir/);
  assert.match(non(verifierLettre(`${BONNE} Depuis toujours, je suis motivé.`, C)), /depuis toujours/);
  assert.match(non(verifierLettre(BONNE.slice(0, 300), C)), /court/);
  assert.match(non(verifierLettre(BONNE.repeat(3), C)), /long/);
  assert.match(non(verifierLettre(BONNE.normalize("NFD").replace(/[\u0300-\u036f]/g, ""), C)), /aucun accent/);
  assert.match(non(verifierLettre("", C)), /Colle/);
});
test("chaque fiche de la sélection est reconnue par son propre nom", () => {
  for (const f of FICHES) {
    assert.ok(citeNom(`Je demande ${f.nom} à ${f.etablissement}.`, f.nom, true), f.id);
    assert.ok(citeNom(`Je demande ${f.nom} à ${f.etablissement}.`, f.etablissement), f.id);
    assert.ok(!citeNom("Je voudrais venir chez vous.", f.etablissement), f.id);
  }
});
test("réponse d'entretien", () => {
  assert.match(non(verifierReponse("Le master parle de développement. Moi j'aime l'économie, et j'ai fait un stage dans une coopérative. Et la France a de bonnes universités.")), /vaut pour tout le monde/);
  assert.match(non(verifierReponse("")), /Réponds/);
  assert.equal(non(verifierReponse("Pendant mon stage dans une coopérative, j'ai contrôlé 320 questionnaires. ".repeat(8) + "Je veux ce cours parce que je ne savais pas mesurer l'effet d'un prêt.")), "");
});
test("CV", () => {
  const cv = { nom: "Maya Lorens", mail: "maya@exemple.com", tel: "+000 555 01 42", etudes: [{ titre: "Licence", dates: "2024 – 2027" }], experiences: [{ titre: "Stage", dates: "2026", details: ["320 questionnaires"] }] };
  assert.equal(non(verifierCv(cv)), "");
  assert.match(non(verifierCv({ ...cv, mail: "maya" })), /e-mail/);
  assert.match(non(verifierCv({ ...cv, experiences: [{ titre: "Stage", dates: "", details: [] }] })), /année ici : Stage.*nombre/);
  assert.match(non(verifierCv({ ...cv, etudes: [], experiences: [] })), /diplôme.*stage/);
});
test("dictée : phrases collées, navigateur sans dictée", () => {
  assert.equal(ajouterPhrase("", " je veux "), "je veux");
  assert.equal(ajouterPhrase("je veux", "apprendre"), "je veux apprendre");
  assert.equal(compterMots("aujourd'hui, l'économie de 3 pays"), 5);
  (globalThis as { window?: unknown }).window = {};
  let fin: string | null = null;
  ecouter({ langue: "fr-FR", onPhrase: () => undefined, onProvisoire: () => undefined, onFin: (c) => (fin = c) })();
  assert.equal(fin, "absente");
  assert.ok(MESSAGES_DICTEE.absente.includes("clavier"));
});
