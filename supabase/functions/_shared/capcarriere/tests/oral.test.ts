// Filet sans IA de la reponse retravaillee en entretien. Profil fictif.
import { test } from "node:test";
import assert from "node:assert/strict";
import { groundOral } from "../grounding.ts";

const REPONSE =
  "Je n'ai pas encore utilisé Power BI au travail, c'est vrai. Mais je fais déjà des tableaux de bord Excel pour le bailleur. Je compte suivre une formation en ligne en janvier.";
const PARCOURS = "Assistante suivi-évaluation depuis mars 2021. Suivi de 1 200 ménages. Excel, SPSS.";

test("une intention ne devient pas un fait accompli", () => {
  const out = groundOral(
    "Je maîtrise parfaitement la logique des indicateurs. J'ai d'ailleurs programmé une formation en ligne en janvier pour être pleinement opérationnelle.",
    `${REPONSE}\n${PARCOURS}`,
  );
  assert.ok(!/programm/i.test(out.text), out.text);
  assert.ok(/Je prévois d'ailleurs une formation/.test(out.text), out.text);
  assert.ok(!/parfaitement|pleinement/.test(out.text), out.text);
  assert.ok(out.changes.length >= 3);
});

test("un chiffre absent devient une place a remplir, un chiffre donne reste", () => {
  const out = groundOral("J'ai suivi 1 200 ménages et réduit les erreurs de 40 %.", `${REPONSE}\n${PARCOURS}`);
  assert.ok(out.text.includes("1 200"), out.text);
  assert.ok(out.text.includes("[chiffre à préciser]"), out.text);
  assert.ok(!out.text.includes("40"), out.text);
});

test("ce que le candidat a dit lui-meme n'est pas touche", () => {
  const src = "J'ai programmé une formation Power BI et je maîtrise parfaitement Excel.";
  const out = groundOral("J'ai programmé une formation et je maîtrise parfaitement Excel.", src);
  assert.equal(out.text, "J'ai programmé une formation et je maîtrise parfaitement Excel.");
  assert.equal(out.changes.length, 0);
});

test("« je maîtrise » devient « je connais » quand le candidat ne l'a pas dit", () => {
  const out = groundOral("Grâce à mon master, je maîtrise la structure des données.", `${REPONSE}\n${PARCOURS}`);
  assert.ok(out.text.includes("je connais la structure des données"), out.text);
  assert.ok(!/ma[iî]trise/.test(out.text), out.text);
});
