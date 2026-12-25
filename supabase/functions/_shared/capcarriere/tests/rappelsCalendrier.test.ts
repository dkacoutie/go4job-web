// Rappels des dates limites dans l'alerte JobRadar.
import { test } from "node:test";
import assert from "node:assert/strict";
import { rappelsAVenir, rappelsHtml, rappelsTexte } from "../rappelsCalendrier.ts";

const l = (intitule: string, date: string | null, habituelle = false, lien = "https://www.ena.ci/") => ({ intitule, organisme: "ENA", date_limite: date, date_habituelle: habituelle, lien });

test("rappelsAVenir : dates certaines des 14 prochains jours, les plus proches d'abord", () => {
  const r = rappelsAVenir(
    [l("Loin", "2027-02-01"), l("Proche", "2026-12-20"), l("Demain", "2026-12-13"), l("Passee", "2026-12-01"), l("Habituelle", "2026-12-15", true), l("Sans date", null), l("Lien http", "2026-12-14", false, "http://x.ci")],
    "2026-12-12",
  );
  assert.deepEqual(r.map((x) => x.intitule), ["Demain", "Proche"]);
  assert.equal(r[0].jours, 1);
});

test("rappelsHtml et rappelsTexte : rien quand il n'y a rien, texte echappe sinon", () => {
  assert.equal(rappelsHtml([]), "");
  assert.deepEqual(rappelsTexte([]), []);
  const r = rappelsAVenir([l("Concours <ENA>", "2026-12-12")], "2026-12-12");
  assert.match(rappelsHtml(r), /Concours &lt;ENA&gt;/);
  assert.match(rappelsTexte(r).join("\n"), /dernier jour aujourd'hui/);
});
