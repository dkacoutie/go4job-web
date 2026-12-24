import { test } from "node:test";
import assert from "node:assert/strict";
import { FICHES } from "../../src/capcarriere/parcours/donnees.ts";
import { bilan } from "../../src/capcarriere/parcours/moteur.ts";
import { ajouter, depuisFiche, depuisSaisie, DOSSIER_VIDE, lireBrut, placesPrises, type Candidature } from "../../src/capcarriere/nouveau/dossier.ts";
import { fiche as ficheBrute, montantBourse, postes, prixAnnuel, type Bloc } from "../../src/capcarriere/nouveau/famille.ts";
import { piecesDe } from "../../src/capcarriere/nouveau/pieces.ts";
import { pourLeCompte, reprendre } from "../../src/capcarriere/nouveau/suiviDonnees.ts";
import { GUIDAGE_SEUL, sansIa } from "../../supabase/functions/_shared/capcarriere/guidageSeul.ts";
import { verifierProjet } from "../../src/capcarriere/verifier.ts";
import pieces from "../../src/capcarriere/parcours/donnees/pieces.json" with { type: "json" };

const f = (id: string) => FICHES.find((x) => x.id === id)!;
const formations = FICHES.filter((x) => x.type === "formation");
// Les montants sont lies a leur devise par des espaces insecables : on compare avec des espaces simples.
const fiche = (...a: Parameters<typeof ficheBrute>) => JSON.parse(JSON.stringify(ficheBrute(...a)).replace(/\u00a0/g, " ")) as Bloc[];
const texte = (l: Bloc[]) => JSON.stringify(l);
const ligne = (l: Bloc[], debut: string) => l.find((b) => b.t === "ligne" && b.a.startsWith(debut)) as { b: string } | undefined;

test("sept candidatures au plus, un refus libere une place", () => {
  const { dossier, refusees } = ajouter(DOSSIER_VIDE, formations.slice(0, 9).map(depuisFiche));
  assert.equal(dossier.candidatures.length, 7);
  assert.equal(refusees.length, 2);
  const apres = { ...dossier, candidatures: dossier.candidatures.map((c, i) => (i ? c : { ...c, statut: "refus" as const })) };
  assert.equal(placesPrises(apres), 6);
  assert.equal(ajouter(apres, [depuisFiche(formations[8])]).refusees.length, 0);
});

test("ecoles qui interdisent l'IA : bloquees par identifiant et par nom", () => {
  assert.equal(GUIDAGE_SEUL.length, FICHES.filter((x) => x.mode_du_pack === "guidage seul").length);
  for (const id of ["BE-B01", "BE-B05", "BE-F08"]) assert.ok(sansIa([id], ""), id);
  assert.ok(depuisFiche(f("BE-F08")).guidage);
  assert.ok(depuisSaisie("Belgique", "Master en droit", "ULiège, Liège").guidage);
  assert.ok(sansIa(["perso-1"], "Formation : Master\nÉtablissement : Université de Liège"));
  assert.ok(sansIa([], "1. Master en droit, Université de Liège, Liège"));
  assert.ok(!sansIa(["FR-F13"], "Établissement : Haute École de la Ville de Liège"));
  assert.ok(!sansIa(["FR-F13"], "Établissement : Université Clermont Auvergne\nÉchanges avec l'Université de Liège"));
});

test("pieces : jamais « demandee » pour une fiche ou rien n'est cite", () => {
  const citees = pieces.citees as Record<string, string[]>;
  for (const x of FICHES) {
    const c = depuisFiche(x);
    for (const p of piecesDe(c, [c])) if (p.citee) assert.ok(citees[x.id].includes(p.id) || (p.id === "test_francais" && x.regles.francais) || (p.id === "test_anglais" && x.regles.anglais), `${x.id} ${p.id}`);
  }
});

test("pieces : une piece commune a un seul etat, une lettre par ecole", () => {
  const l = ["FR-F13", "CA-F06", "BE-F06"].map((id) => depuisFiche(f(id)));
  const p = l.map((c) => piecesDe(c, l));
  assert.equal(new Set(p.map((x) => x.find((y) => y.id === "releves")!.cle)).size, 1);
  assert.equal(p[0].find((y) => y.id === "releves")!.aussi.length, 2);
  assert.equal(new Set(p.map((x) => x.find((y) => y.id === "lettre")!.cle)).size, 3);
});

test("fiche famille : les additions sont justes, un profil par pays", () => {
  // France, ville moyenne : 3 950 + 8 690 + 255 = 12 895 ; les 122 € d'exemple de Campus France sont a part.
  const fr = fiche("Awa", [depuisFiche(f("FR-F13"))], { residence: "SN" }, "2026-12-24");
  assert.equal(ligne(fr, "Total estimé")!.b, "12 895 € (environ 8 460 000 FCFA)");
  // Meme personne hors zone franc : devise officielle seule.
  assert.equal(ligne(fiche("Awa", [depuisFiche(f("FR-F13"))], { residence: "MA" }, "2026-12-24"), "Total estimé")!.b, "12 895 €");
  // Belgique, Senegal exempte : 1 194 + 12 000 + 1 400 + 501 a 1 194 + 15 600 + 2 300 + 501.
  const be = fiche("", [depuisFiche(f("BE-F06"))], { nationalite: "SN", residence: "SN" }, "2026-12-24");
  const bac = /bachelier/i.test(`${f("BE-F06").niveau} ${f("BE-F06").nom}`) ? 651 : 501;
  assert.ok(ligne(be, "Total estimé")!.b.startsWith(`${(13_400 + 1194 + bac).toLocaleString("fr-FR").replace(/\u202f/g, " ")} à ${(17_900 + 1194 + bac).toLocaleString("fr-FR").replace(/\u202f/g, " ")} €`), ligne(be, "Total estimé")!.b);
  // Canada, Quebec : prix annuel + 24 617 + 2 000 + 374. Le dollar n'est pas converti.
  const ca = fiche("", [depuisFiche(f("CA-F01"))], { residence: "CI" }, "2026-12-24");
  assert.equal(ligne(ca, "Total")!.b, "51 691 $ CA");
  // Prix par trimestre : pas de faux total.
  assert.ok(ligne(fiche("", [depuisFiche(f("CA-F06"))], {}, "2026-12-24"), "Total sans le prix des études"));
});

test("fiche famille : prudence", () => {
  for (const x of FICHES) {
    const l = texte(fiche("Awa", [depuisFiche(x)], { residence: "CI", nationalite: "CI" }, "2026-12-24"));
    assert.ok(!/NaN|undefined|null/.test(l), x.id);
    assert.ok(l.includes("Personne ne peut garantir"));
  }
  assert.deepEqual(postes(undefined, "France", "Besançon (cours entièrement à distance)"), []);
  assert.equal(prixAnnuel("environ 12 300 $ CA par trimestre"), null);
  assert.deepEqual(prixAnnuel("2 902 € par an"), { montant: 2902, devise: "€" });
  assert.deepEqual(montantBourse("1 150 € par mois"), { montant: 11500, devise: "€" });
  assert.equal(montantBourse("jusqu'à 1 400 € par mois, frais de formation compris"), null);
});

test("fiche famille : la bourse n'est jamais retiree du total", () => {
  const b = FICHES.find((x) => x.id === "FR-B01")!;
  const lie = formations.find((x) => b.regles.liee_a_ids!.includes(x.etablissement_id) && prixAnnuel(x.prix?.texte ?? ""));
  if (!lie) return;
  const seul = fiche("", [depuisFiche(lie)], {}, "2026-12-24");
  const avec = fiche("", [depuisFiche(lie), depuisFiche(b)], {}, "2026-12-24");
  assert.equal(ligne(seul, "Total")!.b, ligne(avec, "Total")!.b);
  assert.ok(texte(avec).includes("il resterait environ"));
});

test("compte : ni texte, ni CV, ni moyenne ne partent, et rien ne se perd au retour", () => {
  const c: Candidature = { ...depuisFiche(f("FR-F13")), texte: "SECRET", presentation: "SECRET", cv: null, statut: "envoyee", deposeLe: "2027-01-10" };
  const perso = depuisSaisie("Canada", "Maîtrise en droit", "Université Y");
  const d = { ...DOSSIER_VIDE, profil: { ...DOSSIER_VIDE.profil, nom: "SECRET", ancien: "SECRET" }, candidatures: [c, perso], ouverte: c.id, pieces: { releves: "prete" }, maj: "2027-01-10T00:00:00Z" };
  const s = pourLeCompte(d);
  assert.ok(!JSON.stringify(s).includes("SECRET"));
  const neuf = reprendre(DOSSIER_VIDE, JSON.parse(JSON.stringify(s)), "2027-01-10T00:00:00Z");
  assert.equal(neuf.candidatures.length, 2);
  assert.equal(neuf.candidatures[0].deposeLe, "2027-01-10");
  assert.equal(neuf.candidatures[1].nom, "Maîtrise en droit");
  assert.equal(neuf.pieces.releves, "prete");
  assert.equal(reprendre(d, JSON.parse(JSON.stringify(s)), "x").candidatures[0].texte, "SECRET", "les textes de l'appareil restent");
});

test("une sauvegarde abimee ne casse rien", () => {
  for (const x of [null, 3, "a", {}, { v: 2 }]) assert.equal(lireBrut(x), null);
  const d = lireBrut({ v: 1, candidatures: [{ id: 1 }, null, { id: "x", nom: "Y", pays: "Mars" }, { id: "p", nom: "Z", pays: "France", statut: "roi" }], pieces: { a: 3, b: "prete" } })!;
  assert.equal(d.candidatures.length, 1);
  assert.equal(d.candidatures[0].statut, "prepare");
  assert.deepEqual(d.pieces, { b: "prete" });
});

test("au 2 avril 2027, aucune fiche depassee n'est proposee", () => {
  for (const r of [{ niveau: "3", etat: "encours", cible: "ouvert", etudes: "Licence 3 économie", domaines: ["economie"], residence: "MA", nationalite: "MA" }, { niveau: "bac", cible: "ouvert", residence: "SN", nationalite: "SN" }] as const)
    for (const a of bilan(r as never, "2027-04-02").formations) {
      const iso = a.fiche.regles.date_limite_iso;
      assert.ok(!iso || iso >= "2027-04-02" || !a.limite?.sure, `${a.fiche.id} ${iso}`);
    }
});

test("projet d'etudes : le controle de forme repond", () => {
  assert.equal(verifierProjet("")[0].ok, false);
  const l = verifierProjet(`Ma licence d'économie, 14/20, et mon stage m'ont donné envie de ce master. ${"Je veux comprendre le crédit agricole et travailler ensuite comme chargé d'évaluation. ".repeat(14)}`);
  assert.ok(l.every((x) => x.ok), JSON.stringify(l));
});
