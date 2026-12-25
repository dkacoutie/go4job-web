// Export Word et PDF : ordre des rubriques, langue, texte sur pour le PDF. Profil fictif.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cvBlocks, exportLang, lettreBlocks, pdfSafe } from "../../../../../src/capcarriere/dossierExport.ts";
import type { CcCv } from "../cvModel.ts";

const cv: CcCv = {
  titre: "Chargée de suivi-évaluation",
  profil: "Profil court.",
  experiences: [{ poste: "Assistante", employeur: "ONG Test", lieu: "Bouaké", debut: "mars 2021", fin: "aujourd'hui", realisations: ["Une action"] }],
  formation: [{ diplome: "Master", etablissement: "École", lieu: "Abidjan", annee: "2020" }],
  competences: ["Excel"],
  langues: [{ langue: "Français", niveau: "langue maternelle" }],
  certifications: [],
  autres: [],
};

test("les rubriques suivent l'ordre de la cible", () => {
  const b = cvBlocks(["Awa Test"], cv, ["Profil", "Expérience professionnelle", "Formation", "Langues", "Compétences"], "fr");
  const titres = b.filter((x) => x.kind === "heading").map((x) => (x as { text: string }).text);
  assert.deepEqual(titres, ["Profil", "Expérience professionnelle", "Formation", "Langues", "Compétences"]);
});

test("en anglais, les titres sont en anglais", () => {
  const b = cvBlocks(["Awa Test"], cv, ["Header", "Summary", "Professional Experience", "Education", "Skills", "Languages"], "en");
  assert.ok(b.some((x) => x.kind === "heading" && x.text === "Education"));
  assert.equal(exportLang("offre", "We are looking for an officer with the skills for our programs"), "en");
  assert.equal(exportLang("offre", "Nous cherchons un chargé de suivi pour les projets de la zone"), "fr");
});

test("la lettre finit par le nom et l'objet n'a pas de virgule parasite", () => {
  const b = lettreBlocks(["Awa Test", "Abidjan"], { objet: "Candidature", paragraphes: ["Madame, Monsieur,"], formule: "Salutations." }, "fr");
  const last = b[b.length - 1];
  assert.equal(last.kind === "para" && last.text, "Awa Test");
  const objet = b.find((x) => x.kind === "entry");
  assert.equal(objet && objet.kind === "entry" ? objet.sep : "", " ");
});

test("le PDF ne recoit que des caracteres que la police sait afficher", () => {
  assert.equal(pdfSafe("1 200 ménages → ok"), "1 200 ménages  ok");
});
