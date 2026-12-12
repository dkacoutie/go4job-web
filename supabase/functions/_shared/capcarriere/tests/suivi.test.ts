// Suivi de l'entrainement d'une seance a l'autre. Profil fictif.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  aRetravailler,
  cleOffre,
  debuterSeance,
  elaguer,
  historique,
  lireSuivis,
  noter,
  nouveauSuivi,
  planSeance,
  progression,
  seanceDeReprise,
} from "../../../../../src/capcarriere/entretienSuivi.ts";

const OFFRE = "Chargé(e) de suivi-évaluation, ONG Horizon Santé (fictive), Dakar.";
const q = (id: string, question: string) => ({ id, question, type: "competence", ceQueCherche: "x", pistes: [] as string[] });
const Q1 = q("q1", "Parlez-moi de votre parcours.");
const Q2 = q("q2", "Comment utilisez-vous KoboToolbox ?");
const Q3 = q("q3", "Quel est votre niveau sur Power BI ?");

test("meme offre a quelques espaces et accents pres : meme cle", () => {
  assert.equal(cleOffre("ong", OFFRE), cleOffre("ong", `  ${OFFRE.replace("é", "e")}  `));
  assert.notEqual(cleOffre("ong", OFFRE), cleOffre("onu", OFFRE));
});

test("les questions mal notees reviennent en tete, sans doublon", () => {
  let s = debuterSeance(nouveauSuivi("ong", OFFRE, "2026-12-12T08:00:00Z"), "2026-12-12T08:00:00Z");
  s = noter(s, Q1, 8, "2026-12-12T08:05:00Z");
  s = noter(s, Q2, 6, "2026-12-12T08:06:00Z");
  s = noter(s, Q3, 4, "2026-12-12T08:07:00Z");
  assert.deepEqual(aRetravailler(s).map((x) => x.question), [Q3.question, Q2.question]);

  const nouvelles = [q("q1", Q3.question), q("q2", "Parlez-moi d'un conflit d'équipe.")];
  const plan = planSeance(s, nouvelles);
  assert.deepEqual(plan.map((x) => x.question), [Q3.question, Q2.question, "Parlez-moi d'un conflit d'équipe."]);
  assert.deepEqual(seanceDeReprise(s).map((x) => x.id), ["r1", "r2"]);
});

test("la progression compare la premiere et la derniere note", () => {
  let s = debuterSeance(nouveauSuivi("ong", OFFRE, "2026-12-12T08:00:00Z"), "2026-12-12T08:00:00Z");
  s = noter(s, Q2, 5, "2026-12-12T08:06:00Z");
  s = noter(s, Q3, 4, "2026-12-12T08:07:00Z");
  s = debuterSeance(s, "2026-12-13T08:00:00Z");
  s = noter(s, Q2, 8, "2026-12-13T08:06:00Z");
  s = noter(s, Q3, 6, "2026-12-13T08:07:00Z");
  const p = progression(s);
  assert.equal(p.seances, 2);
  assert.equal(p.moyenneDepart, 4.5);
  assert.equal(p.moyenneActuelle, 7);
  assert.equal(p.aRetravailler, 1);
  assert.equal(p.reussies, 1);
  assert.deepEqual(historique(s, Q3.question), [4, 6]);
});

test("stockage abime : suivi vide ; trop d'offres : on garde les plus recentes", () => {
  assert.deepEqual(lireSuivis("{pas du json"), {});
  assert.deepEqual(lireSuivis("[1,2]"), {});
  const all = Object.fromEntries(
    Array.from({ length: 12 }, (_, i) => {
      const s = nouveauSuivi("ong", `offre ${i}`, `2026-12-${String(i + 1).padStart(2, "0")}T00:00:00Z`);
      return [s.cle, s];
    }),
  );
  const kept = Object.values(elaguer(all));
  assert.equal(kept.length, 10);
  assert.ok(!kept.some((s) => s.apercu === "offre 0" || s.apercu === "offre 1"));
});
