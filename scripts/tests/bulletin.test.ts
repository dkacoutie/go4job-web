// Lecture de la moyenne dans un bulletin (textes inventes). node --test scripts/tests/bulletin.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { moyennesDuTexte } from "../../src/capcarriere/parcours/bulletin.ts";
const lit = (t: string) => moyennesDuTexte(t).map((x) => `${x.valeur}/${x.echelle}`);

test("bulletins francophones", () => {
  assert.deepEqual(lit("Mathématiques 14,5 coef 4\nMoyenne générale : 13,45 / 20\nMoyenne de la classe : 10,2"), ["13.45/20"]);
  assert.deepEqual(lit("MOYENNE DU SEMESTRE 12.80/20\nMoyenne annuelle 13,10"), ["13.1/20", "12.8/20"]);
  assert.deepEqual(lit("Moy. Gén. : 11,75\nRang : 6e sur 118"), ["11.75/20"]);
  assert.deepEqual(lit("Moyenne générale\n14,20"), ["14.2/20"]);
  assert.deepEqual(lit("Moyenne générale 13,45 Moyenne de la classe 10,20"), ["13.45/20"]);
});
test("relevés anglophones et sur 100", () => {
  assert.deepEqual(lit("Cumulative GPA: 3.42 / 4.00"), ["3.42/4"]);
  assert.deepEqual(lit("CGPA 3.1"), ["3.1/4"]);
  assert.deepEqual(lit("Overall average: 78%"), ["78/100"]);
});
test("dans le doute, rien", () => {
  assert.deepEqual(lit("Moyenne de la classe : 10,20\nMoyenne la plus haute : 17,5"), []);
  assert.deepEqual(lit("Moyenne requise : 10/20"), []);
  assert.deepEqual(lit("CGPA 4.2/5"), []);
  assert.deepEqual(lit("Moyenne : 3"), []);
  assert.deepEqual(lit("Anatomie 15\nPhysiologie 12"), []);
  assert.deepEqual(lit("Moyenne générale 45,2/20"), []);
});
