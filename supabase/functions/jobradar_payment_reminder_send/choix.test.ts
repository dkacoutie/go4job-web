import { test } from "node:test";
import assert from "node:assert/strict";
import { choisirRappels, contextePaiement, type PaiementLu } from "./choix.ts";

const T = Date.parse("2026-12-26T15:00:00Z");
const p = (x: Partial<PaiementLu>): PaiementLu => ({
  id: "a", user_id: "u1", amount_minor: 3900, currency: "XOF", status: "abandoned", failure_reason: "abandoned",
  created_at: "2026-12-26T13:47:00Z", code: "pass_30d", jours: 30, ...x,
});
const ids = (l: PaiementLu[]) => choisirRappels(l, T).map((x) => x.id);

test("un Pass non abouti reçoit le rappel", () => assert.deepEqual(ids([p({})]), ["a"]));
test("CapCarrière n'en reçoit jamais", () => assert.deepEqual(ids([p({ code: "cc_eef" })]), []));
test("encore en attente : on se tait", () => assert.deepEqual(ids([p({ status: "pending" })]), []));
test("payé ensuite : on se tait", () =>
  assert.deepEqual(ids([p({}), p({ id: "b", status: "paid", created_at: "2026-12-26T14:50:00Z" })]), []));
test("payé juste avant : on se tait aussi", () =>
  assert.deepEqual(ids([p({}), p({ id: "b", status: "paid", created_at: "2026-12-26T13:40:00Z" })]), []));
test("deux tentatives : un seul rappel, pour la dernière", () =>
  assert.deepEqual(ids([p({}), p({ id: "b", created_at: "2026-12-26T14:05:00Z" })]), ["b"]));
test("montant différent : l'argent est arrivé, pas de rappel", () =>
  assert.deepEqual(ids([p({ status: "failed", failure_reason: "amount_mismatch" })]), []));
test("plus de 24 h : trop tard", () => assert.deepEqual(ids([p({ created_at: "2026-12-25T14:37:00Z" })]), []));
test("moins de 45 minutes : la personne paie peut-être encore", () =>
  assert.deepEqual(ids([p({ created_at: "2026-12-26T14:30:00Z" })]), []));
test("texte du paiement", () => assert.deepEqual(contextePaiement(p({})), {
  montant: "3\u00a0900\u00a0FCFA", passNom: "Pass 30 jours", passCode: "pass_30d", passDate: "du 26 décembre",
}));
