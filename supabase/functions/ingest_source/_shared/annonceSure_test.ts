import { estAnnonceEssai, nettoyerHtml, preparerAnnonces } from "./annonceSure.ts";

function egal(recu: unknown, attendu: unknown, quoi: string) {
  if (JSON.stringify(recu) !== JSON.stringify(attendu)) {
    throw new Error(`${quoi} : ${JSON.stringify(recu)} au lieu de ${JSON.stringify(attendu)}`);
  }
}

Deno.test("un HTML propre ressort à l'identique", () => {
  const html = '<h3>Profil</h3><ul><li>Permis B &amp; C</li></ul><p class="note">Écris à <a href="mailto:rh@exemple.org">rh</a><br /></p>';
  egal(nettoyerHtml(html), { html, actif: false }, "html propre");
  egal(nettoyerHtml("Niveau <BAC+2> ou < 5 ans").html, "Niveau &lt;BAC+2> ou &lt; 5 ans", "texte gardé");
});

Deno.test("rien d'actif ne passe", () => {
  const cas: Array<[string, string]> = [
    ['<p>a</p><iframe src="https://exemple.invalid/p.html" width=1 height=1></iframe>', "<p>a</p>"],
    ["<p>a</p><script>alert(1)</script>", "<p>a</p>"],
    ['<p onclick="alert(1)" style="x">a</p>', "<p>a</p>"],
    ["<img src=x onerror=alert(1)><p>a</p>", "<p>a</p>"],
    ['<a href="java&#x09;script:alert(1)">a</a>', "<a>a</a>"],
    ['<a href="&#106;avascript&colon;alert(1)">a</a>', "<a>a</a>"],
    ["<p>a</p><iframe src=//exemple.invalid", "<p>a</p>&lt;iframe src=//exemple.invalid"],
  ];
  for (const [entree, attendu] of cas) egal(nettoyerHtml(entree), { html: attendu, actif: true }, entree);
});

Deno.test("les essais sont écartés, jamais les métiers du test", () => {
  egal(estAnnonceEssai("ABC TEST OFFRE XSS", "Description de poste", true), true, "essai de faille");
  for (const titre of ["Test", "Offre test 2", "Annonce d'essai", "TEST OFFRE NE PAS POSTULER"]) {
    egal(estAnnonceEssai(titre, "", false), true, titre);
  }
  const metiers = [
    "Testeur", "Test Engineer", "Test Lead", "Offre test engineer", "Technicien essais", "Chargé d'essais", "Pentester XSS",
    "QA Test", "Pilote d'essai", "Agent de test COVID", "Responsable test", "Offre d'emploi",
  ];
  for (const titre of metiers) egal(estAnnonceEssai(titre, "", false), false, titre);
  egal(estAnnonceEssai("Test", "x".repeat(300), true), false, "vrai texte");
});

Deno.test("une vraie offre avec du code actif est nettoyée et gardée", () => {
  const r = preparerAnnonces([
    { external_id: "1", title: "Comptable", description_html: "<p>Bon <script>1</script>poste</p>", job_json: { raw: { description: "<b>x</b><script>1</script>" } } },
    { external_id: "2", title: "Offre test", description_html: "<p>x</p>" },
  ]);
  egal(r.essais, ["2"], "essais");
  egal(r.nettoyees, ["1"], "nettoyées");
  egal(r.lignes[0].description_html, "<p>Bon poste</p>", "html");
  egal(r.lignes[0].job_json, { raw: { description: "<b>x</b>" } }, "copie de la source");
});
