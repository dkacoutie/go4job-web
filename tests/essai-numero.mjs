// Essai « numéro avant de partir vers l'offre » : parcours sur un écran de téléphone.
// Aucune donnée réelle : toutes les réponses de la base sont fabriquées ici, rien ne sort de la machine.
import { chromium } from "playwright";

const BASE = "http://127.0.0.1:4173";
const ID = "11111111-1111-4111-8111-111111111111";
const ORIGINE = "https://recruteur-exemple.test/offre-1";
const UA = "Mozilla/5.0 (Linux; Android 13; SM-A145F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";
const offre = {
  id: ID, title: "Comptable (H/F)", company_name: "Entreprise Exemple", location: "Lyon", country: "FR", country_codes: ["FR"],
  contract_type: "CDI", posted_at: "2026-12-30T00:00:00Z", expires_at: null, updated_at: "2026-12-30T00:00:00Z",
  description_text: "<p>Nous cherchons un comptable pour tenir les comptes, suivre les factures et préparer les déclarations. Trois ans d'expérience demandés.</p>",
  apply_url: ORIGINE, source_url: ORIGINE, source_name: "Site Exemple",
};
const utilisateur = { id: "22222222-2222-4222-8222-222222222222", aud: "authenticated", role: "authenticated", phone: "33612345678", email: "", app_metadata: { provider: "phone" }, user_metadata: {}, identities: [{ id: "1", provider: "phone" }], created_at: new Date().toISOString() };
const jeton = () => {
  const b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b({ alg: "HS256", typ: "JWT" })}.${b({ sub: utilisateur.id, exp: Math.floor(Date.now() / 1000) + 3600, role: "authenticated" })}.x`;
};

let echecs = 0;
function verifier(nom, vrai, detail = "") {
  if (!vrai) echecs += 1;
  console.log(`${vrai ? "ok   " : "ÉCHEC"} ${nom}${vrai ? "" : ` ${detail}`}`);
}

const navigateur = await chromium.launch();

async function visiteur({ groupe, ouvert = true, connu = false }) {
  const ctx = await navigateur.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true, userAgent: UA, locale: "fr-FR", timezoneId: "Europe/Paris" });
  const mesures = [];
  const erreurs = [];
  const json = (route, corps, status = 200) =>
    route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify(corps) });
  await ctx.route("**/*", (route) => {
    const r = route.request();
    const u = new URL(r.url());
    if (u.origin === BASE) return route.continue();
    if (u.hostname === "recruteur-exemple.test") return route.fulfill({ contentType: "text/html", body: "<h1>Page du recruteur</h1>" });
    if (!u.hostname.endsWith("supabase.test")) return route.abort();
    if (r.method() === "OPTIONS") return json(route, {});
    if (u.pathname.endsWith("/jobradar_mesure")) { mesures.push(r.postDataJSON().p_source); return json(route, null); }
    if (u.pathname.endsWith("/jobradar_essai_numero_ouvert")) return json(route, ouvert);
    if (u.pathname.endsWith("/jobradar_public_job_full")) return json(route, [offre]);
    if (u.pathname.endsWith("/auth/v1/settings")) return json(route, { external: { phone: true, email: true } });
    if (u.pathname.endsWith("/auth/v1/signup"))
      return connu
        ? json(route, { code: 422, error_code: "user_already_exists", msg: "User already registered" }, 422)
        : json(route, { access_token: jeton(), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r", user: utilisateur });
    if (u.pathname.endsWith("/auth/v1/user")) return json(route, utilisateur);
    if (u.pathname.endsWith("/jobradar_upsert_onboarding_alert")) {
      const p = r.postDataJSON();
      return json(route, { id: ID, name: p.p_name, keywords: p.p_keywords, countries: p.p_countries, frequency: p.p_frequency });
    }
    const seul = r.headers().accept?.includes("vnd.pgrst.object");
    // Une ligne enregistrée est rendue telle quelle, comme le ferait la base.
    if (r.method() !== "GET" && u.pathname.includes("/rest/v1/") && !u.pathname.includes("/rpc/")) {
      const corps = r.postDataJSON();
      const ligne = { id: ID, ...(Array.isArray(corps) ? corps[0] : corps) };
      return json(route, seul ? ligne : [ligne]);
    }
    return json(route, seul ? null : []);
  });
  await ctx.addInitScript((g) => {
    Object.defineProperty(navigator, "webdriver", { get: () => false });
    if (!localStorage.getItem("jr_essai_groupe")) localStorage.setItem("jr_essai_groupe", g);
  }, groupe);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => erreurs.push(e.message));
  await page.goto(`${BASE}/legal`);
  const reponse = page.waitForResponse((r) => r.url().includes("jobradar_essai_numero_ouvert") && r.request().method() === "POST");
  await page.goto(`${BASE}/offres/${ID}`);
  await reponse;
  await page.getByRole("heading", { name: "Comptable", level: 1 }).waitFor();
  const refus = page.getByRole("button", { name: /refuser|continuer sans accepter/i });
  if (await refus.count()) await refus.first().click();
  await page.waitForTimeout(300);
  const postuler = () => page.locator("#postuler a.btn", { hasText: "Postuler" });
  const essais = () => mesures.filter((m) => m.startsWith("essai_") || m.startsWith("postuler_")).sort().join(" ");
  return { ctx, page, erreurs, postuler, essais, fenetre: page.getByRole("dialog", { name: /Reçois aussi les offres/ }) };
}

async function arrive(v, geste) {
  const nouvelle = v.ctx.waitForEvent("page", { timeout: 5000 });
  await geste();
  const p = await nouvelle;
  await p.waitForLoadState();
  const url = p.url();
  await p.close();
  return url;
}

const SCENARIOS = {
  "groupe a : rien ne change": async () => {
    const v = await visiteur({ groupe: "a" });
    verifier("l'offre s'ouvre tout de suite", (await arrive(v, () => v.postuler().click())) === ORIGINE);
    verifier("aucun écran", (await v.fenetre.count()) === 0);
    verifier("mesure", v.essais() === "essai_num_a_clic essai_num_a_depart postuler_direct", v.essais());
    return v;
  },
  "groupe b, sans compte": async () => {
    const v = await visiteur({ groupe: "b" });
    await v.postuler().click();
    await v.fenetre.waitFor();
    for (const nom of ["Créer mon compte gratuit", "Continuer sans compte"]) {
      const b = await v.fenetre.getByText(nom, { exact: true }).boundingBox();
      verifier(`« ${nom} » visible sans défiler, 48 px au moins`, b && b.y >= 0 && b.y + b.height <= 700 && b.height >= 48, JSON.stringify(b));
    }
    verifier("pas de débordement en largeur", await v.page.evaluate(() => [document.documentElement, document.querySelector(".avantPartir__boite")].every((e) => e.scrollWidth <= e.clientWidth)));
    verifier("le clavier ne s'ouvre pas seul", await v.page.evaluate(() => document.activeElement?.tagName !== "INPUT"));
    await v.fenetre.getByRole("button", { name: "Créer mon compte gratuit" }).click();
    verifier("sans numéro : un message clair", await v.fenetre.getByRole("alert").isVisible());
    verifier("l'offre s'ouvre", (await arrive(v, () => v.fenetre.getByRole("link", { name: "Continuer sans compte" }).click())) === ORIGINE);
    verifier("mesure", v.essais() === "essai_num_b_clic essai_num_b_depart postuler_direct", v.essais());
    await v.page.getByText("As-tu envoyé ta candidature ?").waitFor();
    verifier("le compte n'est pas redemandé au retour", (await v.page.getByText("Reçois les offres comme celle-ci").count()) === 0);
    verifier("deuxième clic : départ direct", (await arrive(v, () => v.postuler().click())) === ORIGINE && (await v.fenetre.count()) === 0);
    await v.page.goBack();
    await v.page.waitForURL("**/legal", { timeout: 4000 }).catch(() => undefined);
    verifier("un seul « Retour » quitte l'offre", v.page.url().endsWith("/legal"), v.page.url());
    return v;
  },
  "groupe b, retour en arrière": async () => {
    const v = await visiteur({ groupe: "b" });
    await v.postuler().click();
    await v.fenetre.waitFor();
    await v.page.goBack();
    await v.fenetre.waitFor({ state: "detached" });
    verifier("« Retour » ferme l'écran et garde l'offre", v.page.url().endsWith(ID), v.page.url());
    verifier("« Postuler » mène ensuite à l'offre", (await arrive(v, () => v.postuler().click())) === ORIGINE);
    return v;
  },
  "groupe b, avec numéro": async () => {
    const v = await visiteur({ groupe: "b" });
    await v.postuler().click();
    await v.fenetre.getByLabel("Numéro WhatsApp").fill("06 12");
    await v.fenetre.getByRole("button", { name: "Créer mon compte gratuit" }).click();
    verifier("numéro incomplet refusé", (await v.fenetre.getByRole("alert").innerText()).includes("pas complet"));
    await v.fenetre.getByLabel("Numéro WhatsApp").fill("06 12 34 56 78");
    await v.fenetre.getByRole("button", { name: "Créer mon compte gratuit" }).click();
    await v.page.waitForURL("**/auth?inscription=1");
    verifier("numéro repris à l'inscription", (await v.page.getByLabel("Numéro WhatsApp").inputValue()) === "06 12 34 56 78");
    await v.page.getByPlaceholder("8 caractères minimum").fill("essai-Vert-92");
    await v.page.locator("form button[type=submit]").click();
    await v.page.waitForURL("**/jobradar/alerte-creee");
    await v.page.waitForTimeout(1500);
    verifier("compte compté", v.essais().includes("essai_num_b_compte") && v.essais().includes("essai_num_b_numero"), v.essais());
    const retour = v.page.getByRole("link", { name: "Postuler à mon offre" });
    await retour.waitFor();
    await retour.click();
    await v.page.waitForURL(`**/jobradar/jobs/${ID}`);
    verifier("la dernière page ramène à l'offre de départ", true);
    return v;
  },
  "groupe b, numéro déjà connu": async () => {
    const v = await visiteur({ groupe: "b", connu: true });
    await v.postuler().click();
    await v.fenetre.getByLabel("Numéro WhatsApp").fill("06 12 34 56 78");
    await v.fenetre.getByRole("button", { name: "Créer mon compte gratuit" }).click();
    await v.page.waitForURL("**/auth?inscription=1");
    await v.page.getByPlaceholder("8 caractères minimum").fill("essai-Vert-92");
    await v.page.locator("form button[type=submit]").click();
    verifier("« a déjà un compte » affiché", (await v.page.getByRole("alert").first().innerText()).includes("déjà un compte"));
    await v.page.goBack();
    await v.page.waitForURL(`**/offres/${ID}`);
    verifier("« Retour » ramène à l'offre", v.page.url().endsWith(ID));
    await v.page.getByRole("heading", { name: "Comptable", level: 1 }).waitFor();
    await v.page.waitForTimeout(500);
    verifier("l'offre reste accessible", (await arrive(v, () => v.postuler().click())) === ORIGINE);
    return v;
  },
  "essai fermé par la base": async () => {
    const v = await visiteur({ groupe: "b", ouvert: false });
    verifier("départ direct", (await arrive(v, () => v.postuler().click())) === ORIGINE && (await v.fenetre.count()) === 0);
    verifier("rien n'est compté dans l'essai", v.essais() === "postuler_direct", v.essais());
    return v;
  },
};

for (const [nom, jouer] of Object.entries(SCENARIOS)) {
  console.log(`\n${nom}`);
  try {
    const v = await jouer();
    verifier("aucune erreur dans la page", v.erreurs.length === 0, v.erreurs.join(" | "));
    await v.ctx.close();
  } catch (e) {
    verifier("parcours terminé", false, String(e).slice(0, 600));
  }
}
await navigateur.close();
console.log(`\n${echecs ? `${echecs} échec(s)` : "Tout passe"}`);
process.exit(echecs ? 1 : 0);
