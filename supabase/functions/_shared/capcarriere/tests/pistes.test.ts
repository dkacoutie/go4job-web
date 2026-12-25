import { test } from "node:test";
import assert from "node:assert/strict";
import { groundPistes } from "../grounding.ts";

const parcours =
  "Assistante suivi-évaluation, ONG Lumière Rurale, Bouaké, depuis mars 2021. J'ai mis en place les questionnaires KoboToolbox pour 4 projets d'eau et d'hygiène, et le suivi de 1 200 ménages. Je prépare les tableaux de bord Excel et les rapports trimestriels envoyés au bailleur. Master en statistique appliquée, 2020. Outils : Excel, KoboToolbox, SPSS, notions de Stata.";

test("une piste reprise du parcours reste", () => {
  const r = groundPistes(["Mise en place de questionnaires KoboToolbox pour 4 projets d'eau et d'hygiène."], parcours);
  assert.equal(r.kept.length, 1);
});

test("une piste qui ajoute une méthode ou un niveau est retirée", () => {
  const r = groundPistes(
    [
      "Utilisation de cadres logiques standardisés et de glossaires bailleurs pour appuyer la rédaction technique.",
      "Pratique avancée d'Excel et de logiciels statistiques comme SPSS et Stata pour le traitement d'indicateurs ménages.",
    ],
    parcours,
  );
  assert.equal(r.kept.length, 0);
  assert.equal(r.removed.length, 2);
});
