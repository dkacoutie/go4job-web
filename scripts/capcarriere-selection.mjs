// Prepare les donnees du parcours d'orientation CapCarriere.
//   node scripts/capcarriere-selection.mjs chemin/vers/selection-complete.json chemin/vers/pieces.json
// Lit la selection relevee (formations et bourses), garde seulement les champs
// affiches ou compares, ajoute les prix courts de donnees/prix.json et ecrit
// src/capcarriere/parcours/donnees/selection.json. Le code ne change pas quand
// la selection change.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const dossier = fileURLToPath(new URL("../src/capcarriere/parcours/donnees/", import.meta.url));
const source = JSON.parse(readFileSync(process.argv[2], "utf8"));
const prix = JSON.parse(readFileSync(`${dossier}prix.json`, "utf8"));

const CHAMPS = ["id", "type", "pays", "nom", "etablissement", "ville", "niveau", "langue", "duree", "cout_scolarite", "date_limite", "statut_date", "comment_postuler", "selectivite", "url", "verifie_le", "relu_deuxieme_fois", "aide_ia", "intermediaire_refuse", "mode_du_pack", "etablissement_id", "regles"];
// Les conditions encore ouvertes, dites avec des mots simples. Le sens ne change pas.
const SIMPLE = [
  [/^prérequis exact non publié.*/, "l'école ne dit pas précisément quelles études il faut avoir faites : pose-lui la question"],
  [/^diplôme exact demandé non précisé$/, "l'école ne dit pas précisément quel diplôme elle demande : pose-lui la question"],
  [/^licences acceptées non précisées.*/, "l'école ne dit pas quelles licences elle accepte : pose-lui la question"],
  [/^domaine exact à lire sur la page$/, "le domaine exact est à lire sur la page de l'école"],
  [/^la liste lue est celle de 2026-2027 : vérifier que la formation est encore ouverte pour 2027$/, "la formation était ouverte aux étrangers pour 2026 : vérifie qu'elle l'est encore pour 2027"],
  [/^la liste lue est celle de 2026-2027 : vérifier que la formation est encore dans Études en France pour 2027$/, "la formation était dans Études en France pour 2026 : vérifie qu'elle y est encore pour 2027"],
  [/^demander à l'université la moyenne exigée pour un diplôme hors Belgique.*/, "l'université demande une moyenne pour les diplômes hors Belgique : demande-lui laquelle"],
  [/^programme contingenté : /, "places limitées : "],
];
// Un point signale par la fiche de la formation, a dire aussi sous la bourse.
const AJOUTS = { "FR-B01": ["la liste 2027 des masters qui y donnent droit est à vérifier"] };
const PAYS = ["France", "Canada", "Belgique"];

// Lisible par un etudiant : sigles en toutes lettres et dates en francais.
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const clair = (t) =>
  t
    .replace(/\b(20\d\d)-(\d\d)-(\d\d)\b/g, (_, a, m, j) => `${Number(j) === 1 ? "1er" : Number(j)} ${MOIS[Number(m) - 1]} ${a}`)
    .replace(/\b(?:la plateforme )?EEF\b/g, "Études en France")
    .replace(/ \((?:voir )?(?:CA|FR|BE)-[BF]\d\d\)/g, "")
    .replace(/\b(?:bourse |la |pour )?(?:CA|FR|BE)-[BF]\d\d\b/g, (x) => (/^bourse/.test(x) ? "bourse" : /^pour/.test(x) ? "pour cette école" : "cette bourse"));
const TEXTES = ["cout_scolarite", "date_limite", "comment_postuler"];
const soucis = [];
const vus = new Set();
const fiches = source.fiches.map((f) => {
  for (const c of CHAMPS) if (f[c] === undefined) soucis.push(`${f.id} : champ absent, ${c}`);
  if (vus.has(f.id)) soucis.push(`${f.id} : identifiant en double`);
  vus.add(f.id);
  if (!PAYS.includes(f.pays)) soucis.push(`${f.id} : pays inconnu, ${f.pays}`);
  if (!/^https?:\/\//.test(f.url)) soucis.push(`${f.id} : adresse officielle absente`);
  const sortie = Object.fromEntries(CHAMPS.map((c) => [c, f[c]]));
  // Les crédits belges entre crochets ne parlent pas a un etudiant etranger.
  sortie.nom = sortie.nom.replace(/ \[120\]/, "").replace(/^(.*?) \[60\](.*)$/, "$1$2 (60 crédits)");
  for (const c of TEXTES) sortie[c] = clair(sortie[c]);
  if (prix[f.id]) sortie.prix = { texte: prix[f.id][0], tri: prix[f.id][1] };
  else if (!f.id.startsWith("BE-F")) soucis.push(`${f.id} : pas de prix court`);
  const points = [...f.regles.points_a_dire, ...(AJOUTS[f.id] ?? [])].map((t) => SIMPLE.reduce((x, [de, a]) => x.replace(de, a), t).replace(/ ([:;?!])/g, "\u00a0$1"));
  // L'espace Campus France du pays est traite a part, avec ses dates.
  sortie.regles = { ...f.regles, points_a_dire: points, conseils: f.regles.conseils.map((t) => t.replace(/ ([:;?!])/g, "\u00a0$1")) };
  return sortie;
});
if (soucis.length) console.warn(soucis.join("\n"));
writeFileSync(`${dossier}selection.json`, `${JSON.stringify({ releve_le: source.releve_le, statut: source.statut ?? "en controle", fiches }, null, 1)}\n`);
// Les ecoles et bourses qui interdisent l'IA, pour le blocage cote serveur.
const seules = fiches.filter((f) => f.mode_du_pack === "guidage seul").map((f) => f.id);
const serveur = fileURLToPath(new URL("../supabase/functions/_shared/capcarriere/guidageSeul.ts", import.meta.url));
writeFileSync(serveur, readFileSync(serveur, "utf8").replace(/\/\* ids \*\/[\s\S]*?\/\* fin \*\//, `/* ids */ ${JSON.stringify(seules)} /* fin */`));
// Les pieces a reunir (deuxieme fichier, facultatif) : seulement ce qui s'affiche.
if (process.argv[3]) {
  const p = JSON.parse(readFileSync(process.argv[3], "utf8"));
  const pieces = p.pieces.map(({ id, nom, explication, delai, controle, habituelle_pour }) => ({ id, nom, explication, delai, cocher: controle === "cocher seulement", habituelle_pour }));
  const citees = Object.fromEntries(Object.entries(p.citees).map(([id, c]) => [id, Object.keys(c)]).filter(([id]) => vus.has(id)));
  writeFileSync(`${dossier}pieces.json`, `${JSON.stringify({ pieces, citees })}\n`);
}
console.log(`${fiches.length} fiches ecrites, ${soucis.length} point(s) a regarder`);
