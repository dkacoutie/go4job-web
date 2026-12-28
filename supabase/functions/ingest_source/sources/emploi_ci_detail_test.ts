import { completerAnnoncesEmploiCi, numeroWhatsApp, parseEmploiCiDetail } from "./emploi_ci_detail.ts";

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

const page = (contact: string, corps = CORPS) => `
<nav><a href="#">Détails de l'offre</a></nav>
<div class="alert">Pour signaler une erreur : <a href="mailto:plainte@educarriere.net">plainte@educarriere.net</a></div>
<h3>D&eacute;tails de l&#039;offre</h3><div>${corps}</div>
<div id="Postulez"><h4><i class="fa"></i> Veuillez transmettre votre candidature :</h4>${contact}</div>
<div><h2>🔔 Avis important aux candidats</h2><p>Aucun paiement.</p><a href="mailto:plainte@educarriere.net">x</a></div>`;
const CORPS =
  "Vous conduirez un camion entre Abidjan et Bouaké.<br><ul><li>Permis C et D</li><li>3 ans d&rsquo;exp&eacute;rience &amp; plus</li></ul><script>alert(1)</script><p>Salaire : 200 000 F</p>";

Deno.test("annonce Educarrière : texte, listes et e-mail", () => {
  const d = parseEmploiCiDetail(page('<a href="mailto:rh@exemple.ci">rh@exemple.ci</a>'));
  assert(d, "annonce lue");
  assert(d!.description_html.startsWith("<p>Vous conduirez un camion entre Abidjan et Bouaké.</p><ul><li>Permis C et D</li>"), d!.description_html);
  assert(d!.description_html.includes('<a href="mailto:rh@exemple.ci">Postuler par mail</a>'), "bouton e-mail");
  assert(d!.description_html.includes("3 ans d’expérience &amp; plus"), "entités");
  assert(!/alert\(|plainte@|Aucun paiement|Veuillez transmettre/.test(d!.description_html), "rien d'autre que l'annonce");
  assert(!d!.description_text.includes("\n") && d!.description_text.includes("rh@exemple.ci"), "texte sur une ligne, avec l'adresse");
});

Deno.test("annonce Educarrière : WhatsApp sans indicatif, puis site", () => {
  const w = parseEmploiCiDetail(page('<a href="https://wa.me/0701020304">0701020304</a>'));
  assert(w!.description_html.includes('href="https://wa.me/2250701020304">Postuler par WhatsApp'), w!.description_html);
  const s = parseEmploiCiDetail(page('<a href="https://recrutement.exemple.com/poste?id=3&amp;l=fr">ici</a>'));
  assert(s!.description_html.includes('href="https://recrutement.exemple.com/poste?id=3&amp;l=fr">Postuler en ligne'), s!.description_html);
  assert(numeroWhatsApp("+33 6 12 34 56 78") === "33612345678", "numéro étranger gardé");
  assert(numeroWhatsApp("12 34") === null, "numéro trop court refusé");
});

Deno.test("annonce Educarrière : adresse masquée par l'hébergeur", () => {
  const cle = 0x2a;
  const hex = [cle, ...[..."rh@exemple.ci"].map((c) => c.charCodeAt(0) ^ cle)].map((n) => n.toString(16).padStart(2, "0")).join("");
  const d = parseEmploiCiDetail(page(`<a href="/cdn-cgi/l/email-protection" class="__cf_email__" data-cfemail="${hex}">[email&#160;protected]</a>`));
  assert(d!.description_html.includes("mailto:rh@exemple.ci"), d!.description_html);
});

Deno.test("page inconnue ou adresse du site : rien n'est inventé", () => {
  assert(parseEmploiCiDetail("<html><body>Page introuvable</body></html>") === null, "page sans repère");
  const d = parseEmploiCiDetail(page('<a href="mailto:plainte@educarriere.net">x</a>'));
  assert(d && !d.description_html.includes("Comment postuler"), "adresse du site ignorée");
});

Deno.test("complète la base et s'arrête quand le site refuse", async () => {
  const ecrits: Record<string, unknown>[] = [];
  const offres = [1, 2, 3].map((n) => ({ id: `o${n}`, source_url: `https://emploi.educarriere.ci/offre-${n}-poste.html` }));
  const lecture = { select: () => lecture, eq: () => lecture, is: () => lecture, order: () => lecture, limit: () => Promise.resolve({ data: offres, error: null }) };
  const db = {
    from: () => ({ ...lecture, update: (v: Record<string, unknown>) => ({ eq: () => (ecrits.push(v), Promise.resolve({ error: null })) }) }),
  };
  const reponses = [new Response(page('<a href="mailto:rh@exemple.ci">x</a>')), new Response("vide"), new Response("non", { status: 429 })];
  const vrai = globalThis.fetch;
  globalThis.fetch = (() => Promise.resolve(reponses.shift()!)) as typeof fetch;
  try {
    const b = await completerAnnoncesEmploiCi(db, "source");
    assert(b.lues === 3 && b.completees === 1 && b.sans_annonce === 1 && b.arret === "site_429", JSON.stringify(b));
    assert(ecrits.length === 2 && "description_html" in ecrits[0] && "desc_last_error" in ecrits[1], JSON.stringify(ecrits));
  } finally {
    globalThis.fetch = vrai;
  }
});
