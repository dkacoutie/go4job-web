// Tests sans IA du parcours Etudes en France. Profil entierement fictif.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CC_TARGETS } from "../countries.ts";
import { projetEtudes, questionsEntretien, CcInputError } from "../pipeline.ts";
import { prepareSystem, projetSystem, questionsSystem } from "../prompts.ts";
import type { CcLlm, CcLlmCall } from "../gemini.ts";

const PARCOURS = `Licence en sciences économiques, Université fictive de Bouaké, 2026, mention assez bien.
Matières fortes : économétrie (15/20), économie du développement (14/20).
Stage de 3 mois à la mairie fictive de Bouaké, service du budget : saisie et contrôle des dépenses.
Mémoire de licence sur le microcrédit des femmes commerçantes.
Langues : français (langue d'enseignement), anglais intermédiaire.`;

const VOEUX = `1. Master 1 Économie du développement, Université Clermont Auvergne, Clermont-Ferrand
2. Master 1 Économie appliquée, Université de Bordeaux, Bordeaux`;

test("la cible Études en France est une candidature à une formation", () => {
  const t = CC_TARGETS.etudes_france;
  assert.equal(t.etudes, true);
  assert.equal(t.language, "fr");
  assert.ok(prepareSystem(t).includes("procédure Études en France"));
  assert.ok(questionsSystem(t).includes("financer"));
  assert.ok(projetSystem(t).includes("Un seul texte pour tous ses vœux"));
  assert.ok(!prepareSystem(CC_TARGETS.france).includes("procédure Études en France"), "les autres cibles ne changent pas");
});

test("le projet d'études retire un chiffre que le candidat n'a pas donné", async () => {
  const calls: CcLlmCall[] = [];
  const llm: CcLlm = async (c) => {
    calls.push(c);
    return {
      titre: "Master en économie du développement",
      paragraphes: [
        "Titulaire d'une licence en sciences économiques, j'ai travaillé mon mémoire sur le microcrédit des femmes commerçantes.",
        "Pendant mon stage, j'ai contrôlé 450 dépenses du service du budget.",
      ],
      pointsAVerifier: [],
      informationsManquantes: ["Le métier visé après le master"],
    };
  };
  const r = await projetEtudes(llm, { cible: "etudes_france", voeux: VOEUX, parcours: PARCOURS });
  assert.equal(calls[0].step, "projet");
  assert.equal(r.paragraphes.length, 2);
  assert.ok(!r.paragraphes[1].includes("450"), "le chiffre inventé sort");
  assert.ok(r.corrections.length >= 1);
  assert.ok(r.paragraphes[0].includes("microcrédit"));
});

test("le projet d'études refuse une cible d'emploi", async () => {
  const llm: CcLlm = async () => ({});
  await assert.rejects(() => projetEtudes(llm, { cible: "france", voeux: VOEUX, parcours: PARCOURS }), CcInputError);
});

test("pour une formation, l'intitulé et l'établissement suffisent pour l'entretien", async () => {
  const llm: CcLlm = async () => ({
    deroulement: "Entretien d'environ 20 minutes.",
    questions: [{ id: "q1", question: "Pourquoi ce master ?", type: "motivation", ceQueCherche: "La cohérence", pistes: ["Mémoire de licence sur le microcrédit des femmes commerçantes"] }],
  });
  const court = "Master 1 Économie appliquée, Université de Bordeaux";
  const r = await questionsEntretien(llm, { cible: "etudes_france", offre: court, parcours: PARCOURS });
  assert.equal(r.questions.length, 1);
  await assert.rejects(() => questionsEntretien(llm, { cible: "france", offre: court, parcours: PARCOURS }), CcInputError);
});
