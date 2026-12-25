// Parcours d'orientation CapCarriere : comprehension du texte libre, regles et ordre des ecrans.
//   node --test scripts/tests/parcours.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { completer, comprendre, suggerer } from "../../src/capcarriere/parcours/comprendre.ts";
import { bilan, bourseDe, codePays, comparer, effet, pistes, prixDe } from "../../src/capcarriere/parcours/moteur.ts";
import { etapes, nettoyer } from "../../src/capcarriere/parcours/etapes.ts";
import { CAMPUS_FRANCE, FICHES, REGLES_PAYS } from "../../src/capcarriere/parcours/donnees.ts";
import { DOMAINE, DOMAINES } from "../../src/capcarriere/parcours/domaines.ts";
import type { Reponses } from "../../src/capcarriere/parcours/types.ts";

const JOUR = "2026-12-24";
const fiche = (id: string) => FICHES.find((f) => f.id === id)!;

test("licence 2 de management de développement de projets durables", () => {
  const c = comprendre("Licence 2 de management de développement de projets durables");
  assert.deepEqual(c.proposes, ["gestion", "agriculture et environnement"]);
  assert.equal(c.niveau, "2");
  assert.equal(c.etat, undefined, "l'année validée ou non reste à demander");
});

test("abréviations, fautes, anglais et séries du lycée", () => {
  const cas: [string, string | undefined, string | undefined][] = [
    ["L2 éco", "économie", "2"], ["2eme année BTS FCGE", "gestion", "2"], ["infromatique", "informatique", undefined], ["Licence 3 geni civil", "ingénierie", "3"],
    ["nursing 3rd year", "santé", "3"], ["terminale D", "sciences de la vie", "lycee"], ["bac C", "mathématiques", "bac"], ["M2 génie logiciel", "informatique", "5"],
    ["lisence 3 informatik", "informatique", "3"], ["coiffure", undefined, undefined],
  ];
  for (const [t, d, n] of cas) {
    const c = comprendre(t);
    assert.equal(c.proposes[0], d, t);
    assert.equal(c.niveau, n, t);
  }
});

test("« baccalauréat en » peut être un diplôme canadien : on ne devine pas le niveau", () => {
  assert.equal(comprendre("baccalauréat en administration des affaires").niveau, undefined);
});

test("les suggestions complètent sans effacer le niveau écrit", () => {
  assert.ok(suggerer("licence 2 de manag").some((s) => s.nom === "Management de projet"));
  assert.equal(completer("licence 2 de manag", "Management de projet"), "Licence 2, management de projet");
  assert.equal(suggerer("x").length, 0);
});

test("chaque domaine des fiches est connu, chaque voisin existe", () => {
  for (const f of FICHES) for (const d of f.regles.domaines) assert.ok(d === "*" || DOMAINE[d], `${f.id} ${d}`);
  for (const d of DOMAINES) for (const v of d.voisins) assert.ok(DOMAINE[v], `${d.id} ${v}`);
});

test("chaque nationalité citée par une fiche est reconnue", () => {
  for (const f of FICHES) for (const n of [...(f.regles.nationalites_acceptees ?? []), ...(f.regles.nationalites_exclues ?? [])]) assert.ok(codePays(n), `${f.id} ${n}`);
  assert.equal(codePays("Congo"), "CG");
  assert.equal(codePays("RDC"), "CD");
});

test("une licence 2 n'ouvre pas un master, et peut reprendre au début", () => {
  const r: Reponses = { niveau: "2", etat: "encours", domaines: ["économie"], cible: ["économie", "gestion"], entree: "tout" };
  assert.equal(comparer(fiche("FR-F13"), r, JOUR).blocages[0].code, "niveau");
  assert.equal(comparer(fiche("FR-F07"), r, JOUR).entree, "suite");
  assert.equal(comparer(fiche("CA-F11"), r, JOUR).entree, "reprise");
  assert.equal(comparer(fiche("CA-F11"), { ...r, entree: "suite" }, JOUR).blocages[0].code, "entree");
});

test("une année arrêtée ne compte pas", () => {
  assert.equal(comparer(fiche("FR-F07"), { niveau: "2", etat: "arretee" }, JOUR).blocages[0].code, "niveau");
});

test("la moyenne d'université n'est jamais comparée à un seuil demandé au bac", () => {
  const a = comparer(fiche("BE-F10"), { niveau: "2", etat: "reussie", entree: "tout", moyenne: { valeur: 8, echelle: "20" } }, JOUR);
  assert.ok(!a.blocages.some((b) => b.code === "note"));
  assert.ok(a.aVerifier.some((t) => t.startsWith("Moyenne demandée au bac")));
});

test("deux échelles de notes différentes restent à vérifier", () => {
  const f = FICHES.find((x) => x.regles.note_minimale_publiee?.echelle === "4,3")!;
  const a = comparer(f, { niveau: "3", etat: "reussie", moyenne: { valeur: 5, echelle: "20" } }, JOUR);
  assert.ok(!a.blocages.some((b) => b.code === "note"));
});

test("une date non confirmée s'affiche « à confirmer », une date passée écarte", () => {
  for (const f of FICHES) {
    const a = comparer(f, { rentree: "2027" }, JOUR);
    if (f.statut_date !== "2027 confirmée") assert.ok(a.aVerifier.some((t) => /^Date à confirmer|^La date dépend de ton pays/.test(t)), f.id);
    const tard = comparer(f, { rentree: "2027" }, "2027-08-01");
    if (f.regles.date_limite_iso) assert.ok(tard.blocages.some((b) => b.code === "date"), f.id);
  }
});

test("droits belges selon la nationalité et l'école", () => {
  assert.match(prixDe(fiche("BE-F10"), { nationalite: "CI" }).texte, /^1 194/);
  assert.match(prixDe(fiche("BE-F01"), { nationalite: "CI" }).texte, /^5 369/);
  assert.match(prixDe(fiche("BE-F01"), { nationalite: "SN" }).texte, /^1 194/);
  assert.match(prixDe(fiche("BE-F10"), { nationalite: "MA" }).texte, /^5 369/);
  assert.match(prixDe(fiche("BE-F10"), {}).texte, /selon ta nationalité/);
  assert.equal(REGLES_PAYS.belgique.exemptes_partout.length, 44);
});

test("IA interdite et intermédiaire refusé donnent une consigne", () => {
  assert.match(comparer(fiche("BE-B01"), {}, JOUR).consignes.join(), /sans IA/);
  assert.match(comparer(fiche("BE-F08"), {}, JOUR).consignes.join(), /toi-même/);
});

test("une bourse liée va sous une formation de la même université", () => {
  assert.ok(bourseDe(fiche("CA-B03"), fiche("CA-F05")));
  assert.ok(!bourseDe(fiche("CA-B03"), fiche("CA-F06")));
  for (const b of FICHES.filter((f) => f.type === "bourse" && f.regles.liee_a)) assert.ok(FICHES.some((f) => f.type === "formation" && bourseDe(b, f)), `${b.id} ${b.regles.liee_a}`);
});

test("le parcours s'adapte : pas de question d'entrée avec le bac seul", () => {
  assert.ok(!etapes({ niveau: "bac" }, JOUR).includes("entree"));
  assert.ok(etapes({ niveau: "2", etat: "encours" }, JOUR).includes("entree"));
  assert.ok(!etapes({ pays: ["France"], niveau: "2", etat: "encours", entree: "suite", cible: ["gestion"] }, JOUR).includes("precisions"));
  assert.ok(Math.max(...["lycee", "bac", "1", "2", "3", "4", "5"].map((n) => etapes({ niveau: n as Reponses["niveau"], etat: "reussie" }, JOUR).length)) <= 9);
});

test("changer d'année efface une entrée devenue fausse", () => {
  assert.equal(nettoyer({ niveau: "3", etat: "reussie", entree: "suite" }, { niveau: "bac", entree: "suite" }).entree, undefined);
});

test("chaque réponse dit ce qu'elle change", () => {
  const a = bilan({}, JOUR);
  const b = bilan({ pays: ["France"] }, JOUR);
  assert.equal(effet(a, b).phrases[0], `${FICHES.filter((f) => f.type === "formation" && f.niveau !== "année préparatoire" && f.pays !== "France").length} sont dans un autre pays`);
});

test("aucune correspondance : des pistes qui ouvrent vraiment la liste", () => {
  const r: Reponses = { domaines: ["architecture"], niveau: "3", etat: "reussie", cible: ["architecture"], nationalite: "GA" };
  assert.equal(bilan(r, JOUR).formations.length, 0);
  const p = pistes(r, JOUR);
  assert.ok(p.length);
  for (const x of p) assert.equal(bilan({ ...r, ...x.patch }, JOUR).formations.length, x.gain);
});

test("aucune phrase ne promet une admission, une bourse ou un visa", () => {
  const niveaux: Reponses["niveau"][] = [undefined, "bac", "2", "3", "5"];
  for (const n of niveaux)
    for (const f of FICHES) {
      const a = comparer(f, { niveau: n, etat: "reussie", nationalite: "CM", francais: "B1", anglais: "A2" }, JOUR);
      const t = [...a.raisons, ...a.aPrevoir, ...a.blocages.map((b) => b.texte)].join(" ");
      assert.doesNotMatch(t, /admis|tu entreras|tu auras|garanti|permis d'études|visa/i, f.id);
    }
});

test("date Campus France : elle dépend du pays de résidence", () => {
  const f = fiche("FR-F21"); // entrée en 3e année, date fixée par l'espace Campus France
  const pour = (nationalite: string, residence?: string) => comparer(f, { niveau: "2", etat: "reussie", nationalite, residence }, JOUR);
  assert.equal(pour("BJ").blocages[0].code, "date", "Bénin : fermé");
  assert.deepEqual(pour("BJ", "TG").limite, { iso: "2027-01-15", sure: true, campusFrance: true }, "un Béninois qui vit au Togo suit la date du Togo");
  assert.equal(pour("CM").limite?.iso, "2027-02-01", "Cameroun : date hors première année");
  assert.ok(pour("SN").aVerifier.some((t) => t.includes("vérifie si le dépôt est encore ouvert")), "Sénégal : report à vérifier");
  assert.ok(pour("CI").aVerifier.some((t) => t.includes("pas encore publié de date")), "Côte d'Ivoire : non publiée");
  assert.ok(!pour("BE").aVerifier.some((t) => t.includes("Campus France")), "hors procédure : rien");
  // L'école ferme avant : c'est sa date qui compte.
  assert.equal(comparer(fiche("FR-F08"), { niveau: "2", etat: "reussie", nationalite: "CM" }, JOUR).limite?.iso, "2027-01-31");
  for (const e of CAMPUS_FRANCE) assert.ok(codePays(e.pays), e.pays);
});

test("un conseil ne change pas l'étiquette", () => {
  const f = FICHES.find((x) => x.regles.conseils.length && !x.regles.points_a_dire.length)!;
  const a = comparer(f, {}, JOUR);
  assert.ok(a.conseils.length || a.consignes.length);
  for (const c of a.conseils) assert.ok(!a.aVerifier.includes(c));
});

test("avec une licence, une 3e année est une piste proche ; avec un bac+4, les masters restent dans la liste", () => {
  const r: Reponses = { niveau: "3", etat: "reussie", domaines: ["gestion"], cible: ["gestion"], nationalite: "TG" };
  assert.equal(comparer(fiche("FR-F17"), r, JOUR).voisin, true);
  assert.equal(comparer(fiche("FR-F17"), { ...r, entree: "suite" }, JOUR).etat, "non");
  const b = bilan({ ...r, niveau: "4" }, JOUR);
  assert.ok(b.formations.some((x) => x.fiche.regles.niveau_entree === "licence"));
});

test("chaque montant du prix court se lit dans la fiche", () => {
  const nombres = (t: string) => [...t.replace(/[\s\u00a0\u202f](?=\d{3}(?!\d))/g, "").matchAll(/\d+(?:,\d+)?/g)].map((x) => Number(x[0].replace(",", ".")));
  // Sommes faites a partir de la fiche : droits et frais de formation.
  const SOMMES = new Set(["FR-F01"]);
  for (const f of FICHES) {
    if (!f.prix || SOMMES.has(f.id)) continue;
    const lus = nombres(f.cout_scolarite);
    for (const n of nombres(f.prix.texte)) assert.ok(lus.some((x) => Math.abs(x - n) <= n * 0.006), `${f.id} : ${n} absent de « ${f.cout_scolarite.slice(0, 90)} »`);
  }
});

test("la liste complète se calcule vite", () => {
  const r: Reponses = { niveau: "2", etat: "reussie", domaines: ["gestion"], cible: ["gestion"], entree: "tout", nationalite: "CI", rentree: "2027" };
  bilan(r, JOUR);
  const t = performance.now();
  for (let i = 0; i < 20; i++) bilan(r, JOUR);
  assert.ok((performance.now() - t) / 20 < 25);
});
