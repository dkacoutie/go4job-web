// Essais des paiements : les vraies fonctions, une vraie base Postgres locale, un faux Paystack.
// Aucun argent, aucun appel dehors. Lancer avec lancer.sh.
import postgres from "npm:postgres@3.4.5";

const sql = postgres(Deno.env.get("ESSAI_BASE")!, { max: 6, onnotice: () => {} });
const SECRET = "sk_live_essai";
Object.entries({
  SUPABASE_URL: "http://base.essai", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service", CRON_SECRET: "cron",
  PAYSTACK_SECRET_KEY: SECRET, PAYSTACK_CALLBACK_URL: "https://site.essai/pass", BREVO_API_KEY: "b", BREVO_FROM: "a@b.essai", RESEND_REPLY_TO: "r@b.essai",
}).forEach(([k, v]) => Deno.env.set(k, v));

// ---------------------------------------------------------------- faux Paystack, faux envoi
type T = { status: string; amount: number; currency?: string; paid_at?: string };
const chezPaystack = new Map<string, T>();
let ouvertures = 0, muet = false;
let pendantLecture: (() => Promise<void>) | null = null;
const emails: { subject: string }[] = [];
let connecte = "";

// ---------------------------------------------------------------- PostgREST réduit, posé sur la vraie base
const J = (b: unknown, s = 200) => new Response(b === undefined ? null : JSON.stringify(b), { status: s, headers: { "content-type": "application/json" } });
const id = (c: string) => { if (!/^[a-z_]+$/.test(c)) throw new Error(`colonne ${c}`); return `"${c}"`; };
const col = (c: string) => { const m = c.match(/^([a-z_]+)->>([a-z_]+)$/); return m ? `${id(m[1])}->>'${m[2]}'` : id(c); };
const OPS: Record<string, string> = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=", like: "like" };

function filtres(u: URL, valeurs: unknown[]) {
  const ou: string[] = [];
  for (const [k, v] of u.searchParams) {
    if (["select", "order", "limit", "columns", "on_conflict"].includes(k)) continue;
    const [op, ...r] = v.split("."); const val = r.join(".");
    if (op === "in") { valeurs.push(val.slice(1, -1).split(",").map((x) => x.replace(/^"|"$/g, ""))); ou.push(`${col(k)}::text = any($${valeurs.length}::text[])`); }
    else if (OPS[op]) {
      const date = /_at$/.test(k);
      valeurs.push(op === "like" ? val.replace(/\*/g, "%") : val);
      ou.push(date ? `${col(k)} ${OPS[op]} $${valeurs.length}::text::timestamptz` : `${col(k)}::text ${OPS[op]} $${valeurs.length}::text`);
    } else throw new Error(`filtre ${k}=${v}`);
  }
  return ou.length ? ` where ${ou.join(" and ")}` : "";
}
const objet = (h: Headers) => (h.get("accept") ?? "").includes("vnd.pgrst.object");

async function base(u: URL, m: string, h: Headers, corps: string | undefined): Promise<Response> {
  const p = u.pathname.replace("/rest/v1/", "");
  try {
    if (p.startsWith("rpc/")) {
      const a = JSON.parse(corps ?? "{}"); const f = id(p.slice(4)); const ks = Object.keys(a);
      const vs = ks.map((k) => a[k] !== null && typeof a[k] === "object" && !Array.isArray(a[k]) ? sql.json(a[k]) : a[k]);
      const args = ks.map((k, i) => `${id(k)} => $${i + 1}${k === "p_only_if_statuses" ? "::text[]" : k === "p_payload_patch" ? "::jsonb" : k === "p_payment_id" ? "::uuid" : k === "p_paid_at" ? "::text::timestamptz" : "::text"}`);
      const r = await sql.unsafe(`select to_jsonb(x) r from ${f}(${args.join(", ")}) x`, vs as never[]);
      return J(r[0].r);
    }
    const t = id(p); const vs: unknown[] = [];
    if (m === "POST") {
      const l = JSON.parse(corps!);
      const r = await sql.unsafe(`insert into ${t} (${Object.keys(l).map(id).join(",")}) select ${Object.keys(l).map(id).join(",")} from jsonb_populate_record(null::${t}, $1::jsonb) returning to_jsonb(${t}.*) r`, [sql.json(l)] as never[]);
      return (h.get("prefer") ?? "").includes("representation") ? J(objet(h) ? r[0].r : r.map((x) => x.r), 201) : J(undefined, 201);
    }
    if (m === "PATCH") {
      const l = JSON.parse(corps!); vs.push(sql.json(l)); const ou = filtres(u, vs);
      await sql.unsafe(`update ${t} set (${Object.keys(l).map(id).join(",")}) = (select ${Object.keys(l).map((k) => `z.${id(k)}`).join(",")} from jsonb_populate_record(null::${t}, $1::jsonb) z)${ou}`.replace(/= \(select z/, "= (select z"), vs as never[]);
      return J(undefined, 204);
    }
    const ou = filtres(u, vs);
    if (m === "HEAD") {
      const [{ n }] = await sql.unsafe(`select count(*)::int n from ${t}${ou}`, vs as never[]);
      return new Response(null, { status: 200, headers: { "content-range": `*/${n}` } });
    }
    const o = u.searchParams.get("order"); const [oc, od] = (o ?? "").split(".");
    const plan = u.searchParams.get("select")?.includes("billing_plans!inner") ? ` || jsonb_build_object('billing_plans', (select to_jsonb(b) from billing_plans b where b.id = ${t}.plan_id))` : "";
    const r = await sql.unsafe(`select to_jsonb(${t}.*)${plan} r from ${t}${ou}${o ? ` order by ${id(oc)} ${od === "desc" ? "desc" : "asc"}` : ""}${u.searchParams.get("limit") ? ` limit ${Number(u.searchParams.get("limit"))}` : ""}`, vs as never[]);
    if (objet(h)) return r.length === 1 ? J(r[0].r) : J({ code: "PGRST116", message: "0 ou plusieurs lignes", details: `The result contains ${r.length} rows` }, 406);
    return J(r.map((x) => x.r));
  } catch (e) {
    return J({ message: (e as Error).message, code: "P0001" }, 400);
  }
}

globalThis.fetch = (async (i: string | URL | Request, o: RequestInit = {}) => {
  const u = new URL(i instanceof Request ? i.url : String(i));
  const m = o.method ?? "GET"; const h = new Headers(o.headers);
  if (u.host === "api.paystack.co") {
    if (muet) return J({ status: false }, 503);
    if (u.pathname.endsWith("/initialize")) {
      ouvertures += 1; const b = JSON.parse(String(o.body));
      chezPaystack.set(b.reference, { status: "abandoned", amount: b.amount });
      return J({ status: true, data: { authorization_url: `https://checkout.essai/${b.reference}`, access_code: "x", reference: b.reference } });
    }
    const t = chezPaystack.get(decodeURIComponent(u.pathname.split("/").pop()!));
    const reponse = t ? J({ status: true, data: { currency: "XOF", ...t } }) : J({ status: false }, 404);
    if (pendantLecture) { const f = pendantLecture; pendantLecture = null; await f(); }
    return reponse;
  }
  if (u.host === "api.brevo.com") { emails.push(JSON.parse(String(o.body))); return J({ messageId: "m" }, 201); }
  if (u.pathname === "/auth/v1/user") return J({ id: connecte, email: "essai@x.test", aud: "authenticated" });
  if (u.pathname.startsWith("/auth/v1/admin/users/")) return J({ id: u.pathname.split("/").pop(), email: `${u.pathname.split("/").pop()}@x.test` });
  if (u.pathname.startsWith("/rest/v1/")) return await base(u, m, h, o.body === undefined || o.body === null ? undefined : String(o.body));
  throw new Error(`appel dehors refusé : ${u}`);
}) as typeof fetch;

// ---------------------------------------------------------------- les vraies fonctions
type H = (r: Request) => Promise<Response>;
let capture: H | null = null;
Object.defineProperty(Deno, "serve", { value: (f: H) => { capture = f; } });
(globalThis as Record<string, unknown>).__serve = (f: H) => { capture = f; };
const charger = async (nom: string) => { capture = null; await import(`./functions/${nom}/index.ts`); return capture! as H; };
const F = {
  webhook: await charger("paystack_webhook"), verify: await charger("paystack_verify"), init: await charger("paystack_initialize"),
  relire: await charger("paystack_reconcile_pending"), rappel: await charger("jobradar_payment_reminder_send"),
};
const hex = async (t: string, k = SECRET) => {
  const c = await crypto.subtle.importKey("raw", new TextEncoder().encode(k), { name: "HMAC", hash: "SHA-512" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", c, new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");
};
const webhook = async (ref: string, o: Partial<T> & { event?: string; faux?: boolean } = {}) => {
  const t = { ...(chezPaystack.get(ref) ?? { status: "success", amount: 0 }), ...o };
  const b = JSON.stringify({ event: o.event ?? "charge.success", data: { reference: ref, currency: "XOF", ...t } });
  return (await F.webhook(new Request("http://f", { method: "POST", body: b, headers: { "x-paystack-signature": await hex(b, o.faux ? "faux" : SECRET) } }))).status;
};
const poste = async (f: H, corps: unknown, qui = "") => {
  connecte = qui;
  const r = await f(new Request("http://f", { method: "POST", body: JSON.stringify(corps), headers: { authorization: "Bearer x", "x-cron-secret": "cron" } }));
  return { s: r.status, b: await r.json() };
};

// ---------------------------------------------------------------- données inventées
const plans: Record<string, string> = {};
for (const [code, nom, jours, prix, fin] of [["pass_7d", "7", 7, 1500, null], ["pass_30d", "30", 30, 3900, null], ["cc_eef", "Pack", 30, 9900, "2027-09-30T23:59:00Z"]] as const) {
  const [p] = await sql`insert into billing_plans (code,name,duration_days,access_until) values (${code},${nom},${jours},${fin}) returning id`;
  await sql`insert into billing_plan_prices (plan_id,currency,amount_minor) values (${p.id},'XOF',${prix})`;
  plans[code] = p.id;
}
const regler = async (v: Record<string, unknown> | null) => {
  await sql`delete from app_settings`;
  if (v) await sql`insert into app_settings values ('jobradar_rappel_paiement', ${sql.json(v as never)})`;
};
await regler({ approved: true, depuis: "2000-01-01" });
const PRIX: Record<string, number> = { pass_7d: 1500, pass_30d: 3900, cc_eef: 9900 };
const personne = async () => (await sql`insert into auth.users (email) values ('x') returning id`)[0].id as string;
let n = 0;
/** Une tentative, commencée il y a `min` minutes, connue des deux côtés. */
const essai = async (qui: string, code: string, statut: string, distant: string, min = 60) => {
  const ref = `g4j_${code}_${++n}`; const t = new Date(Date.now() - min * 6e4);
  const [p] = await sql`insert into billing_payments (user_id,plan_id,amount_minor,currency,provider_code,provider_payment_id,payment_method_type,status,failure_reason,provider_payload,created_at,updated_at)
    values (${qui},${plans[code]},${PRIX[code]},'XOF','paystack',${ref},'any',${statut},${statut === "pending" ? null : statut},${sql.json({ paystack_init: { authorization_url: `https://checkout.essai/${ref}` } })},${t},${t}) returning id`;
  chezPaystack.set(ref, { status: distant, amount: PRIX[code] * 100 });
  return { id: p.id as string, ref };
};
const paye = (ref: string) => { chezPaystack.get(ref)!.status = "success"; };
const pass = async (qui: string) => (await sql`select *, round(extract(epoch from ends_at-now())/86400)::int jours from billing_subscriptions where user_id=${qui} and status='active'`)[0];
const etat = async (i: string) => (await sql`select status from billing_payments where id=${i}`)[0].status;
const signaux = async (code: string, i: string) => Number((await sql`select count(*) n from jobradar_health_events where code=${code} and details->>'payment_id'=${i}`)[0].n);

const bilan: [string, boolean, string][] = [];
const cas = async (nom: string, f: () => Promise<Record<string, [unknown, unknown]>>) => {
  try {
    const r = await f(); const ko = Object.entries(r).filter(([, [a, b]]) => JSON.stringify(a) !== JSON.stringify(b));
    bilan.push([nom, !ko.length, ko.map(([k, [a, b]]) => `${k} : ${JSON.stringify(a)} au lieu de ${JSON.stringify(b)}`).join("; ")]);
  } catch (e) { bilan.push([nom, false, (e as Error).message]); }
};

await cas("Pass dit abandonné, puis confirmé : il s'ouvre pour 30 jours", async () => {
  const u = await personne(), p = await essai(u, "pass_30d", "abandoned", "success");
  const s = await webhook(p.ref);
  return { http: [s, 200], etat: [await etat(p.id), "paid"], jours: [(await pass(u))?.jours, 30] };
});
await cas("Pack CapCarrière dit abandonné, puis confirmé : il s'ouvre jusqu'au 30 septembre 2027", async () => {
  const u = await personne(), p = await essai(u, "cc_eef", "abandoned", "success");
  await webhook(p.ref);
  return { acces: [(await sql`select ends_at from capcarriere_access where user_id=${u}`)[0]?.ends_at?.toISOString().slice(0, 10), "2027-09-30"] };
});
await cas("La même confirmation reçue trois fois n'ouvre qu'une fois", async () => {
  const u = await personne(), p = await essai(u, "pass_30d", "abandoned", "success");
  await webhook(p.ref); await webhook(p.ref); await webhook(p.ref);
  return { jours: [(await pass(u))?.jours, 30], ouvertures: [Number((await sql`select count(*) n from billing_events where user_id=${u} and event_type like 'pass_%'`)[0].n), 1] };
});
await cas("Confirmation et retour sur le site au même moment : une seule ouverture", async () => {
  const u = await personne(), p = await essai(u, "pass_30d", "abandoned", "success");
  const [, , v] = await Promise.all([webhook(p.ref), webhook(p.ref), poste(F.verify, { reference: p.ref }, u)]);
  return { jours: [(await pass(u))?.jours, 30], site: [v.b.ok, true] };
});
await cas("Confirmation arrivée pendant qu'on lit « en cours » : le paiement n'est pas effacé", async () => {
  const u = await personne(), p = await essai(u, "pass_30d", "pending", "ongoing", 5);
  pendantLecture = async () => { await webhook(p.ref, { status: "success" }); };
  await poste(F.verify, { reference: p.ref }, u);
  return { etat: [await etat(p.id), "paid"], jours: [(await pass(u))?.jours, 30] };
});
await cas("Un refus reçu après le paiement ne ferme rien", async () => {
  const u = await personne(), p = await essai(u, "pass_30d", "abandoned", "success");
  await webhook(p.ref); await webhook(p.ref, { status: "failed", event: "charge.failed" });
  return { etat: [await etat(p.id), "paid"], jours: [(await pass(u))?.jours, 30] };
});
await cas("Montant différent : rien ne s'ouvre, l'équipe est prévenue", async () => {
  const u = await personne(), p = await essai(u, "pass_30d", "abandoned", "success");
  await webhook(p.ref, { amount: 100 });
  return { etat: [await etat(p.id), "failed"], pass: [await pass(u), undefined], signal: [await signaux("paiement_montant_different", p.id), 1] };
});
await cas("Fausse signature : refusée, rien ne bouge", async () => {
  const u = await personne(), p = await essai(u, "pass_30d", "abandoned", "success");
  return { http: [await webhook(p.ref, { faux: true }), 400], etat: [await etat(p.id), "abandoned"] };
});
await cas("Déjà payé sans le savoir, la personne touche encore « payer » : le Pass s'ouvre, aucun nouveau paiement", async () => {
  const u = await personne(), p = await essai(u, "pass_30d", "abandoned", "success", 90); const avant = ouvertures;
  const r = await poste(F.init, { plan_code: "pass_30d" }, u);
  return { reponse: [[r.s, r.b.error, r.b.paiement_retrouve], [409, "pass_already_active", true]], nouveaux: [ouvertures - avant, 0], etat: [await etat(p.id), "paid"], jours: [(await pass(u))?.jours, 30] };
});
await cas("Même chose pour le pack CapCarrière", async () => {
  const u = await personne(); await essai(u, "cc_eef", "abandoned", "success", 90); const avant = ouvertures;
  const r = await poste(F.init, { plan_code: "cc_eef" }, u); const r2 = await poste(F.init, { plan_code: "cc_eef" }, u);
  return { reponse: [[r.s, r.b.error], [409, "pack_already_active"]], encore: [r2.b.error, "pack_already_active"], nouveaux: [ouvertures - avant, 0] };
});
await cas("Page de paiement encore ouverte : on y revient, pas de second paiement à côté", async () => {
  const u = await personne(), p = await essai(u, "pass_30d", "abandoned", "abandoned", 5); const avant = ouvertures;
  const r = await poste(F.init, { plan_code: "pass_30d" }, u);
  return { reponse: [[r.s, r.b.reference, r.b.authorization_url], [200, p.ref, `https://checkout.essai/${p.ref}`]], nouveaux: [ouvertures - avant, 0] };
});
await cas("Changer de Pass avant de payer reste possible", async () => {
  const u = await personne(); await essai(u, "pass_7d", "abandoned", "abandoned", 5); const avant = ouvertures;
  const r = await poste(F.init, { plan_code: "pass_30d" }, u);
  return { http: [r.s, 200], nouveaux: [ouvertures - avant, 1] };
});
await cas("Argent peut-être en route pour une autre offre : on fait attendre", async () => {
  const u = await personne(); await essai(u, "pass_7d", "pending", "ongoing", 5);
  const r = await poste(F.init, { plan_code: "pass_30d" }, u);
  return { reponse: [[r.s, r.b.error], [409, "payment_pending"]] };
});
await cas("Le prix demandé est celui de la grille", async () => {
  const u = await personne(); const r = await poste(F.init, { plan_code: "pass_30d" }, u);
  return { montant: [chezPaystack.get(r.b.reference)?.amount, 390000] };
});
await cas("Un Pass JobRadar ouvert n'empêche pas d'acheter le pack CapCarrière", async () => {
  const u = await personne(), p = await essai(u, "pass_30d", "abandoned", "success"); await webhook(p.ref);
  const r = await poste(F.init, { plan_code: "cc_eef" }, u); chezPaystack.get(r.b.reference)!.status = "success";
  const v = await poste(F.verify, { reference: r.b.reference }, u);
  return { achat: [r.s, 200], site: [v.b.ok, true], pack: [(await sql`select count(*)::int n from capcarriere_access where user_id=${u}`)[0].n, 1], double: [Number((await sql`select count(*) n from jobradar_health_events where code='paiement_en_double' and details->>'autre_paiement'=${p.id}`)[0].n), 0] };
});
await cas("Deux paiements réussis pour le même Pass : signalé une seule fois", async () => {
  const u = await personne(), a = await essai(u, "pass_30d", "abandoned", "success", 90), b = await essai(u, "pass_30d", "abandoned", "success", 50);
  await webhook(a.ref); await webhook(b.ref); await webhook(b.ref); await webhook(a.ref);
  return { signal: [(await signaux("paiement_en_double", a.id)) + (await signaux("paiement_en_double", b.id)), 1], jours: [(await pass(u))?.jours, 60] };
});
await cas("Racheter un Pass 7 jours une fois fini n'est pas un double", async () => {
  const u = await personne(), a = await essai(u, "pass_7d", "abandoned", "success", 60 * 24 * 9);
  await webhook(a.ref, { paid_at: new Date(Date.now() - 9 * 864e5).toISOString() });
  await sql`update billing_subscriptions set ends_at = now() - interval '2 days' where user_id=${u}`;
  const b = await essai(u, "pass_7d", "pending", "success", 5); await webhook(b.ref);
  return { signal: [await signaux("paiement_en_double", b.id), 0], jours: [(await pass(u))?.jours, 7] };
});
await cas("Aucune confirmation reçue : la relecture automatique ouvre le Pass", async () => {
  const u = await personne(), p = await essai(u, "pass_30d", "abandoned", "success", 300);
  const r = await poste(F.relire, { dry_run: false, limit: 30, max_age_hours: 48 });
  return { etat: [await etat(p.id), "paid"], jours: [(await pass(u))?.jours, 30], erreurs: [r.b.errors, []] };
});
await cas("Payé mais accès resté fermé : la relecture automatique l'ouvre", async () => {
  const u = await personne(); await essai(u, "pass_30d", "paid", "success", 300);
  await poste(F.relire, { dry_run: false, limit: 30, max_age_hours: 48 });
  return { jours: [(await pass(u))?.jours, 30] };
});
await cas("Toujours pas payé : rien ne s'ouvre, relu au plus toutes les 4 heures", async () => {
  const u = await personne(), p = await essai(u, "pass_30d", "abandoned", "abandoned", 300);
  const v = async () => (await sql`select provider_payload->>'relu_le' v from billing_payments where id=${p.id}`)[0].v;
  await poste(F.relire, { dry_run: false, limit: 30 }); const a = await v(); await poste(F.relire, { dry_run: false, limit: 30 });
  return { etat: [await etat(p.id), "abandoned"], relu: [!!a, true], une_fois: [await v(), a], pass: [await pass(u), undefined] };
});

// ---------------------------------------------------------------- le rappel
Date.prototype.getUTCHours = () => 10;
const rappel = async () => { const avant = emails.length; const r = await poste(F.rappel, { dry_run: false, confirm: "SEND_JOBRADAR_PAYMENT_REMINDER_V1", limit: 20 }); return { envoyes: emails.length - avant, b: r.b }; };
const vider = async () => { await sql`update billing_payments set created_at = created_at - interval '10 days'`; };
await cas("Rappel : payé entre-temps, rien ne part et le Pass s'ouvre", async () => {
  await vider(); const u = await personne(), p = await essai(u, "pass_30d", "abandoned", "abandoned"); paye(p.ref);
  const r = await rappel();
  return { envoyes: [r.envoyes, 0], raison: [r.b.ecartes, { paye_entre_temps: 1 }], jours: [(await pass(u))?.jours, 30], ensuite: [(await rappel()).envoyes, 0] };
});
await cas("Rappel : pas payé, un seul e-mail, jamais deux", async () => {
  await vider(); await essai(await personne(), "pass_30d", "abandoned", "abandoned");
  return { envoyes: [(await rappel()).envoyes, 1], titre: [emails.at(-1)?.subject, "Ton paiement JobRadar n'est pas arrivé"], ensuite: [(await rappel()).envoyes, 0] };
});
await cas("Rappel : Paystack ne répond pas, ou paiement en cours, on se tait", async () => {
  await vider(); const p = await essai(await personne(), "pass_30d", "abandoned", "abandoned");
  muet = true; const a = await rappel(); muet = false; chezPaystack.get(p.ref)!.status = "ongoing"; const b = await rappel();
  return { muet: [a.envoyes, 0], en_cours: [b.envoyes, 0] };
});
await cas("Rappel : jamais pour CapCarrière", async () => {
  await vider(); await essai(await personne(), "cc_eef", "abandoned", "abandoned");
  return { envoyes: [(await rappel()).envoyes, 0] };
});

await cas("Rappel : un compte de l'équipe n'en reçoit pas", async () => {
  await vider(); const u = await personne(); await essai(u, "pass_30d", "abandoned", "abandoned"); await sql`insert into admin_users values (${u}, 'admin')`;
  const r = await rappel();
  return { envoyes: [r.envoyes, 0], raison: [r.b.ecartes, { compte_interne: 1 }] };
});
await cas("Rappel : un paiement commencé avant l'allumage n'en reçoit pas", async () => {
  await vider(); await essai(await personne(), "pass_30d", "abandoned", "abandoned"); await regler({ approved: true, depuis: new Date(Date.now() - 30 * 6e4).toISOString() });
  const r = await rappel();
  return { envoyes: [r.envoyes, 0], raison: [r.b.ecartes, { avant_allumage: 1 }] };
});
await cas("Rappel : éteint par le réglage, rien ne part", async () => {
  await regler({ approved: false }); return { envoyes: [(await rappel()).envoyes, 0], raison: [(await rappel()).b.raison, "éteint"] };
});

for (const [nom, ok, d] of bilan) console.log(`${ok ? "OK " : "NON"} ${nom}${d ? ` (${d})` : ""}`);
console.log(`${bilan.filter((b) => b[1]).length} sur ${bilan.length}`);
await sql.end();
Deno.exit(bilan.every((b) => b[1]) ? 0 : 1);
