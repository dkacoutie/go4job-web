import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
const srv = spawn("npx", ["vite", "preview", "--port", "4173"], { stdio: "inherit" });
await new Promise((r) => setTimeout(r, 4000));
const U = "11111111-1111-4111-8111-111111111111";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const exp = Math.floor(Date.now() / 1000) + 36000;
const user = { id: U, aud: "authenticated", role: "authenticated", email: "test@exemple.com", app_metadata: {}, user_metadata: {}, created_at: "2026-10-01T00:00:00Z" };
const token = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: U, exp, role: "authenticated" })}.x`;
const session = { access_token: token, refresh_token: "r", token_type: "bearer", expires_in: 36000, expires_at: exp, user };
const br = await chromium.launch();
let bad = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "OK" : "ECHEC"} ${n} ${d}`); if (!ok) bad++; };
async function essai(nom, { largeur, profil, url, alertes = [], connecte = true }) {
  const ctx = await br.newContext({ viewport: { width: largeur, height: largeur < 600 ? 844 : 900 } });
  const inserts = []; const erreurs = []; let lignes = [...alertes];
  await ctx.route("https://exemple.supabase.co/**", async (route) => {
    const q = route.request(); const u = new URL(q.url()); const h = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "content-range" };
    if (q.method() === "OPTIONS") return route.fulfill({ status: 200, headers: h });
    const objet = (q.headers().accept || "").includes("vnd.pgrst.object");
    const j = (d, n = 0) => route.fulfill({ status: 200, headers: { ...h, "content-range": `0-0/${n}` }, contentType: "application/json", body: JSON.stringify(d) });
    if (u.pathname.startsWith("/auth/v1/user")) return j(user);
    if (u.pathname.endsWith("/profiles")) { const p = { user_id: U, full_name: "Test", jobradar_onboarding: profil, jobradar_onboarding_completed_at: null }; return j(objet ? p : [p], 1); }
    if (u.pathname.endsWith("/alerts")) {
      if (q.method() === "POST") { const c = JSON.parse(q.postData()); const l = Array.isArray(c) ? c[0] : c; inserts.push(l); lignes = [{ id: "a1", created_at: new Date().toISOString(), ...l }]; return route.fulfill({ status: 201, headers: h, body: "" }); }
      return j(lignes, lignes.length);
    }
    return j(objet ? null : []);
  });
  if (connecte) await ctx.addInitScript((s) => localStorage.setItem("go4job.auth", s), JSON.stringify(session));
  const p = await ctx.newPage();
  p.on("pageerror", (e) => erreurs.push(e.message));
  await p.goto(`http://localhost:4173${url}`); await p.waitForTimeout(3000);
  const refus = p.getByRole("button", { name: "Refuser" }); if (await refus.count()) await refus.first().click().catch(() => {});
  await p.waitForTimeout(400);
  const f = `verif/${nom}.jpg`;
  await p.screenshot({ path: f, type: "jpeg", quality: 45 });
  return { p, ctx, inserts, erreurs, f };
}
const connu = { version: 1, profile: { desiredRole: "Comptable", countryCodes: ["SN", "FR"] }, preferences: {} };
for (const [n, l] of [["tel", 390], ["ordi", 1280]]) {
  const t = await essai(`prete-${n}`, { largeur: l, profil: connu, url: "/jobradar/alerts" });
  const bloc = t.p.getByTestId("alerte-prete");
  check(`${n} bloc visible`, (await bloc.count()) === 1, t.p.url());
  if (await bloc.count()) {
    console.log("TEXTE", (await bloc.innerText()).replace(/\n+/g, " | "));
    await t.p.getByRole("button", { name: "Activer mon alerte" }).click(); await t.p.waitForTimeout(2000);
    check(`${n} une seule alerte creee`, t.inserts.length === 1, JSON.stringify(t.inserts));
    check(`${n} pays gardes`, JSON.stringify(t.inserts[0]?.countries) === '["SN","FR"]');
    check(`${n} bloc parti apres`, (await bloc.count()) === 0);
    await t.p.screenshot({ path: `verif/apres-${n}.jpg`, type: "jpeg", quality: 45 });
  } else console.log("PAGE", (await t.p.locator("body").innerText()).slice(0, 1500));
  check(`${n} sans erreur`, t.erreurs.length === 0, t.erreurs.join(" / "));
  check(`${n} sans debordement`, await t.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await t.ctx.close();
}
let t = await essai("inconnu", { largeur: 390, profil: null, url: "/jobradar/alerts" });
check("metier inconnu : formulaire normal", (await t.p.getByTestId("alerte-prete").count()) === 0 && t.erreurs.length === 0); await t.ctx.close();
t = await essai("deja", { largeur: 390, profil: connu, url: "/jobradar/alerts", alertes: [{ id: "a", user_id: U, name: "Vendeur", keywords: ["vendeur"], countries: ["CI"], country: "CI", frequency: "daily", channels: ["email"], is_active: true, created_at: "2026-11-01T00:00:00Z" }] });
check("alerte deja la : rien de propose", (await t.p.getByTestId("alerte-prete").count()) === 0 && t.erreurs.length === 0); await t.ctx.close();
t = await essai("sans-compte", { largeur: 390, profil: null, url: "/jobradar/alerts?nom=Comptable&pays=SN", connecte: false });
const etat = await t.p.evaluate(() => JSON.stringify(history.state));
check("lien protege garde son adresse", t.p.url().endsWith("/auth") && etat.includes("nom=Comptable"), etat); await t.ctx.close();
t = await essai("parcours", { largeur: 390, profil: null, url: "/jobradar/mon-parcours", connecte: false });
check("mon parcours s'ouvre", (await t.p.locator("body").innerText()).includes("Lien expiré ou incomplet") && t.erreurs.length === 0); await t.ctx.close();
for (const f of ["prete-tel", "apres-tel", "prete-ordi"]) { try { console.log(`IMG ${f} ${readFileSync(`verif/${f}.jpg`).toString("base64").replace(/(.{3000})/g, `$1\nIMG ${f} `)}`); } catch { /* absent */ } }
await br.close(); srv.kill();
process.exit(bad ? 1 : 0);
