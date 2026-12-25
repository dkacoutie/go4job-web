import test from "node:test";
import assert from "node:assert/strict";
import { COUT_PACK, etatCredit, type Usage } from "../credit.ts";

const achat = { depuis: "2026-12-25", dollars: 4.9 };
const u = (user_id: string, kind: string, n: number, day = "2026-12-26"): Usage => ({ user_id, kind, n, day });

test("credit plein : on vend, sans alerte", () => {
  const e = etatCredit([], [], achat);
  assert.deepEqual([e.reste, e.du, e.alerte, e.vente], [4.9, 0, false, true]);
});
test("un pack vendu est du en entier, puis de moins en moins", () => {
  assert.equal(etatCredit([], ["a"], achat).du, COUT_PACK);
  const e = etatCredit([u("a", "dossier", 20), u("a", "entretien", 40), u("a", "retour", 200), u("a", "analyse", 20)], ["a"], achat);
  assert.ok(Math.abs(e.du) < 1e-9);
  assert.ok(Math.abs(e.reste - (4.9 - COUT_PACK)) < 1e-9);
});
test("la vente s'arrete avant que le credit manque aux packs vendus, l'alerte vient plus tot", () => {
  let alerte = 0, arret = 0;
  for (let n = 1; n <= 40 && !arret; n++) {
    const e = etatCredit([], Array.from({ length: n }, (_, i) => `c${i}`), achat);
    if (e.alerte && !alerte) alerte = n;
    if (!e.vente) {
      arret = n;
      assert.ok(e.reste >= e.du, "tous les packs vendus restent couverts");
    }
  }
  assert.ok(alerte > 0 && alerte < arret, `alerte ${alerte}, arret ${arret}`);
});
test("avant l'achat rien ne compte, les essais gratuits comptent", () => {
  assert.equal(etatCredit([u("x", "dossier", 500, "2026-12-20")], [], achat).reste, 4.9);
  assert.ok(etatCredit([u("x", "essai_retour", 5)], [], achat).reste < 4.9);
});
