// Calendrier des concours et des bourses : controles sans IA. Pages fictives.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  aVenir,
  collecterSource,
  construireDate,
  controler,
  dateDansTexte,
  joursRestants,
  pageEnTexte,
  surLaPage,
  type CcCalEntree,
} from "../calendrier.ts";
import { CC_CAL_SOURCES } from "../calendrierSources.ts";

const AUJ = "2026-12-12";
const BOURSE = CC_CAL_SOURCES.find((s) => s.id === "mandela-washington")!;
const LISTE = CC_CAL_SOURCES.find((s) => s.id === "ena-communiques")!;

const HTML_BOURSE = `<html><head><title>x</title><script>var a = "October 1, 2099";</script></head><body>
<h1>Apply to the Fellowship</h1>
<p>Applications for the 2027 Fellowship close on October 13, 2026 at 12:00 p.m. Eastern Time.</p>
<p>Applicants must be between the ages of 25 and 35 at the time of application.</p>
<p>Applicants must be citizens of a Sub-Saharan African country.</p>
<p>The Fellowship covers travel, lodging and a stipend.</p>
${"<p>Leadership, civic engagement and public management in a six-week institute.</p>".repeat(6)}
</body></html>`;

test("pageEnTexte retire les scripts et garde les liens utiles", () => {
  const p = pageEnTexte(`${HTML_BOURSE}<a href="/details/concours-2027">Communiqué concours direct 2027</a><a href="/x">Ok</a>`, "https://exemple.org/apply");
  assert.ok(!p.texte.includes("2099"));
  assert.ok(p.texte.includes("October 13, 2026"));
  assert.deepEqual(p.liens, [{ texte: "Communiqué concours direct 2027", url: "https://exemple.org/details/concours-2027" }]);
});

test("surLaPage accepte une citation exacte et refuse une citation inventee", () => {
  const { texte } = pageEnTexte(HTML_BOURSE, BOURSE.url);
  assert.ok(surLaPage("Applications for the 2027 Fellowship close on October 13, 2026", texte));
  assert.ok(!surLaPage("Applications close on November 30, 2026 for all candidates worldwide", texte));
});

test("dateDansTexte exige jour, mois et annee ecrits", () => {
  assert.ok(dateDansTexte("close on October 13, 2026", 13, 10, 2026));
  assert.ok(dateDansTexte("Inscriptions du 16 mars au 30 avril 2026", 30, 4, 2026));
  assert.ok(dateDansTexte("date limite : 30/04/2026", 30, 4, 2026));
  assert.ok(dateDansTexte("deadline 2026-04-30", 30, 4, 2026));
  assert.ok(!dateDansTexte("close on October 13, 2026", 14, 10, 2026));
  assert.ok(!dateDansTexte("close on October 13, 2026", 13, 11, 2026));
  assert.ok(!dateDansTexte("close on October 13", 13, 10, 2026));
  assert.ok(!dateDansTexte("la maison est grande", 0, 5, 0));
});

test("construireDate : fin de mois, annee suivante et date habituelle", () => {
  assert.deepEqual(construireDate(0, 2, 2027, AUJ), { date: "2027-02-28", habituelle: false });
  assert.deepEqual(construireDate(20, 2, 0, AUJ), { date: "2027-02-20", habituelle: true });
  assert.deepEqual(construireDate(31, 12, 0, AUJ), { date: "2026-12-31", habituelle: true });
  assert.deepEqual(construireDate(1, 12, 0, AUJ), { date: "2027-12-01", habituelle: true });
});

test("controler garde ce qui est ecrit et retire date, age et pays inventes", () => {
  const page = pageEnTexte(HTML_BOURSE, BOURSE.url);
  const ok = controler(
    BOURSE,
    { entrees: [{ intitule: "Apply to the Fellowship", organisme: "", dateTexte: "Applications for the 2027 Fellowship close on October 13, 2026", jour: 13, mois: 10, annee: 2026, ageMax: 35, diplome: "", paysEligibles: "citizens of a Sub-Saharan African country", financement: "covers travel, lodging and a stipend", lien: "" }] },
    page,
    "2026-09-01",
  );
  assert.equal(ok.entrees.length, 1);
  const e = ok.entrees[0];
  assert.equal(e.dateLimite, "2026-10-13");
  assert.equal(e.dateHabituelle, false);
  assert.equal(e.ageMax, 35);
  assert.equal(e.lien, BOURSE.url);
  assert.deepEqual(ok.retraits, []);

  const faux = controler(
    BOURSE,
    { entrees: [{ intitule: "Apply to the Fellowship", dateTexte: "Deadline: 30 November 2026", jour: 30, mois: 11, annee: 2026, ageMax: 40, paysEligibles: "Open to all nationalities including Europe and Asia", diplome: "PhD in physics required" }] },
    page,
    "2026-09-01",
  );
  const f = faux.entrees[0];
  assert.equal(f.dateLimite, "");
  assert.equal(f.ageMax, 0);
  assert.equal(f.paysEligibles, "");
  assert.equal(f.diplome, "");
  assert.equal(faux.retraits.length, 4);
});

test("controler : une page de liste refuse un lien hors page et une annonce vide", () => {
  const html = `<p>Communiqué : ouverture du concours direct d'entrée à l'ENA, session 2027. Inscriptions jusqu'au 15 janvier 2027.</p>
<a href="https://www.ena.ci/communique/2027">Ouverture du concours direct ENA 2027</a>${"<p>Autres communiqués de l'école.</p>".repeat(10)}`;
  const page = pageEnTexte(html, LISTE.url);
  const r = controler(
    LISTE,
    {
      entrees: [
        { intitule: "Ouverture du concours direct d'entrée à l'ENA, session 2027", dateTexte: "Inscriptions jusqu'au 15 janvier 2027", jour: 15, mois: 1, annee: 2027, lien: "https://www.ena.ci/communique/2027" },
        { intitule: "Autres communiqués de l'école", dateTexte: "", jour: 0, mois: 0, annee: 0, lien: "https://ailleurs.example/piege" },
      ],
    },
    page,
    AUJ,
  );
  assert.equal(r.entrees.length, 1);
  assert.equal(r.entrees[0].dateLimite, "2027-01-15");
  assert.equal(r.entrees[0].lien, "https://www.ena.ci/communique/2027");
  assert.ok(r.retraits.some((x) => x.includes("sans date ni lien")));
});

test("collecterSource signale une page refusee ou vide sans appeler l'IA", async () => {
  let appels = 0;
  const llm = async () => {
    appels++;
    return { entrees: [] };
  };
  const refus = await collecterSource(llm, async () => ({ ok: false, status: 403, text: async () => "" }), BOURSE.id, AUJ);
  assert.equal(refus.rapport.etat, "erreur");
  const vide = await collecterSource(llm, async () => ({ ok: true, status: 200, text: async () => "<div id=root></div>" }), BOURSE.id, AUJ);
  assert.equal(vide.rapport.etat, "illisible");
  assert.equal(appels, 0);
  const lue = await collecterSource(llm, async () => ({ ok: true, status: 200, text: async () => HTML_BOURSE }), BOURSE.id, AUJ);
  assert.equal(lue.rapport.etat, "lu");
  assert.equal(appels, 1);
});

const ent = (id: string, dateLimite: string, habituelle = false, extra: Partial<CcCalEntree> = {}): CcCalEntree => ({
  id,
  sourceId: "x",
  type: "bourse",
  intitule: id,
  organisme: "",
  destination: "France",
  dateLimite,
  dateHabituelle: habituelle,
  dateTexte: "",
  ageMax: 0,
  diplome: "",
  paysEligibles: "",
  financement: "",
  lien: "https://exemple.org",
  vuLe: AUJ,
  ...extra,
});

test("aVenir retire les dates passees, trie par date et filtre", () => {
  const liste = [
    ent("passee", "2026-12-01"),
    ent("sans-date", ""),
    ent("fevrier-habituel", "2027-02-20", true),
    ent("janvier", "2027-01-08"),
    ent("mars", "2027-03-01", false, { type: "concours_ci", destination: "Côte d'Ivoire", ageMax: 35 }),
  ];
  assert.deepEqual(aVenir(liste, AUJ).map((e) => e.id), ["janvier", "fevrier-habituel", "mars", "sans-date"]);
  assert.deepEqual(aVenir(liste, AUJ, { type: "concours_ci" }).map((e) => e.id), ["mars"]);
  assert.deepEqual(aVenir(liste, AUJ, { age: 40, type: "concours_ci" }).map((e) => e.id), []);
  assert.deepEqual(aVenir(liste, AUJ, { texte: "fevrier" }).map((e) => e.id), ["fevrier-habituel"]);
  assert.equal(joursRestants("2027-01-08", AUJ), 27);
});

test("typeSelonIntitule : une bourse annoncée sur une page de concours devient une bourse", async () => {
  const { typeSelonIntitule } = await import("../calendrier.ts");
  const { CC_CAL_SOURCES } = await import("../calendrierSources.ts");
  const mfp = CC_CAL_SOURCES.find((s) => s.id === "mfp-communiques")!;
  assert.equal(typeSelonIntitule(mfp, "BOURSES D'ÉTUDES OFFERT PAR LE GOUVERNEMENT CORÉEN"), "bourse");
  assert.equal(typeSelonIntitule(mfp, "Concours direct d'entrée à l'ENS"), "concours_ci");
});

test("depuisLaBase : masque ce que la page ne montrait plus a la derniere lecture", async () => {
  const { depuisLaBase } = await import("../calendrier.ts");
  const ligne = (id: string, vu: string) => ({
    id, source_id: "ena-communiques", type: "concours_ci" as const, intitule: id, organisme: "ENA", destination: "Côte d'Ivoire",
    date_limite: null, date_habituelle: false, date_texte: "", age_max: 0, diplome: "", pays_eligibles: "", financement: "", lien: "https://www.ena.ci/", vu_le: vu,
  });
  const r = depuisLaBase(
    [ligne("ancienne", "2026-12-01"), ligne("actuelle", "2026-12-12")],
    [{ source_id: "ena-communiques", etat: "lu", entrees: 1, message: "", lu_le: "2026-12-12T02:40:00+00:00" }],
  );
  assert.deepEqual(r.entrees.map((e) => e.id), ["actuelle"]);
  assert.equal(r.collecteLe, "2026-12-12");
  // Source en erreur : les entrees deja connues restent visibles.
  const r2 = depuisLaBase([ligne("ancienne", "2026-12-01")], [{ source_id: "ena-communiques", etat: "erreur", entrees: 0, message: "page refusée (403)", lu_le: "2026-12-12T02:40:00+00:00" }]);
  assert.equal(r2.entrees.length, 1);
});

test("lecture : adresse de secours apres une 404, jamais apres un refus 403, source mise de cote non lue", async () => {
  const { lireSource } = await import("../calendrier.ts");
  const longue = `<html><body><p>${"Programme officiel. ".repeat(30)}</p></body></html>`;
  const vues: string[] = [];
  const fetch404 = async (url: string) => {
    vues.push(url);
    return url.endsWith("/apply/")
      ? { ok: false, status: 404, text: async () => "" }
      : { ok: true, status: 200, text: async () => longue };
  };
  const mandela = CC_CAL_SOURCES.find((s) => s.id === "mandela-washington")!;
  const r = await lireSource(fetch404, mandela);
  assert.equal(r.ok, true);
  assert.equal(r.ok && r.urlLue, "https://www.mandelawashingtonfellowship.org/");

  const vues403: string[] = [];
  const fetch403 = async (url: string) => {
    vues403.push(url);
    return { ok: false, status: 403, text: async () => "" };
  };
  const r2 = await lireSource(fetch403, { ...mandela });
  assert.equal(r2.ok, false);
  assert.deepEqual(vues403, ["https://www.mandelawashingtonfellowship.org/apply/"]);

  const bad = await collecterSource(async () => ({}), fetch403, "bad-ypp", AUJ);
  assert.equal(bad.rapport.etat, "a_verifier");
});

test("pageEnTexte lit les articles d'un flux RSS comme des liens", () => {
  const rss = `<rss><channel><title>AIP</title><item><title><![CDATA[Ouverture du concours direct d'entrée à l'ENA 2027]]></title><link>https://www.aip.ci/concours-ena-2027/</link></item></channel></rss>`;
  const p = pageEnTexte(rss, "https://www.aip.ci/?s=concours&feed=rss2");
  assert.deepEqual(p.liens[0], { texte: "Ouverture du concours direct d'entrée à l'ENA 2027", url: "https://www.aip.ci/concours-ena-2027/" });
});

test("controler : un programme seul, lu sans date, reste au calendrier sans date", () => {
  const page = { texte: "Mandela Washington Fellowship for Young African Leaders. " + "About the Fellowship. ".repeat(20), liens: [] };
  const { entrees } = controler(BOURSE, { entrees: [] }, page, AUJ, "https://www.mandelawashingtonfellowship.org/");
  assert.equal(entrees.length, 1);
  assert.equal(entrees[0].dateLimite, "");
  assert.equal(entrees[0].lien, "https://www.mandelawashingtonfellowship.org/");
});
