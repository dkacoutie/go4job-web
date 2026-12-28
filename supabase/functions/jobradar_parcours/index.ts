// jobradar_parcours : envoie le bon message d'Ama au bon inscrit.
//
// Modes (corps JSON { mode }) :
//   preview : rend tous les messages avec un exemple, n'envoie rien.
//   plan    : calcule qui recevrait quoi aujourd'hui, n'envoie rien.
//   test    : envoie les messages d'exemple à l'adresse de test seulement
//             (et sur son Telegram s'il est relié). Rien vers les inscrits.
//   run     : envoi réel. Refusé tant que app_settings 'jobradar_parcours'
//             n'a pas enabled = true, et il faut confirm = "ENVOYER".
//   alerte  : alerte de panne à l'équipe seulement (faite aussi au début de chaque « run »).
// En test, « compte » met le vrai bouton WhatsApp de ce compte dans l'e-mail d'essai.
// « compte » (user_id) limite plan et run à un seul inscrit, pour vérifier le parcours sur un compte d'essai.
//
// Appel protégé par CRON_SECRET (en-tête x-cron-secret ou Bearer).

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import {
  AMA_WHATSAPP_NUMERO,
  PARCOURS_KEYS,
  paysNomDepuis,
  prenomDepuis,
  renderEmail,
  renderTelegram,
  type OffreCarte,
  type ParcoursContext,
  type ParcoursKey,
} from "../_shared/parcoursAma/messages.ts";
import {
  choisir,
  CLE_ANNONCE_WHATSAPP,
  priorite,
  REGLAGES_PAR_DEFAUT,
  sousPlafond,
  type Candidat,
  type ParcoursReglages,
} from "../_shared/parcoursAma/choisir.ts";
import { estCodeEmail, JOURS_CODE_EMAIL, lienLiaison, nouveauCodeEmail } from "../_shared/parcoursAma/codeLiaison.ts";
import { brevoPret, envoyerParBrevo } from "../_shared/envoiBrevo.ts";
import { fuseauPour, heureLocale } from "../_shared/parcoursAma/fuseau.ts";
import { CODE_ENVOYEE, CODE_REFUSEE, JOURS_AVANT_RAPPEL, preparerAlerte, type Signal } from "../_shared/alerteTechnique.ts";

const APP_URL = "https://jobradar.go4jobapp.com";
const AVATAR_URL = `${APP_URL}/ama/ama-avatar.png`;
const UNSUBSCRIBE_BASE_URL = "https://fygsoucyzmfainnbdpvw.supabase.co/functions/v1/email_unsubscribe";
const FROM_NAME = "Ama de JobRadar";
// Seules adresses autorisées en mode test.
const TEST_RECIPIENTS = ["d.kacoutie@gmail.com"];
const INTERNAL = new Set(["d.kacoutie@gmail.com", "infos.go4job@gmail.com"]);

type Body = { mode?: string; keys?: string[]; confirm?: string; limit?: number; court?: boolean; paye?: boolean; fournisseur?: string; compte?: string; reprise?: boolean; maintenant?: string };

function clean(v: string | undefined | null) {
  let s = (v ?? "").trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) s = s.slice(1, -1).trim();
  return s.toLowerCase().startsWith("bearer ") ? s.slice(7).trim() : s;
}

function autorise(req: Request) {
  const secret = clean(Deno.env.get("CRON_SECRET"));
  if (!secret) return false;
  const auth = req.headers.get("authorization") ?? "";
  const bearer = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  return bearer === secret || (req.headers.get("x-cron-secret") ?? "").trim() === secret;
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function masque(email: string) {
  const [l, d] = email.split("@");
  return l && d ? `${l.slice(0, 2)}***@${d}` : "***";
}

function dateFr(iso: string | null | undefined) {
  if (!iso) return null;
  const d = new Date(iso);
  return `le ${d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}`;
}

function exemple(key: ParcoursKey, unsubscribeUrl: string): ParcoursContext {
  return {
    prenom: "Aïcha",
    poste: "Assistante de direction",
    appUrl: APP_URL,
    avatarUrl: AVATAR_URL,
    unsubscribeUrl,
    jobTitle: "Assistante de direction",
    company: "Groupe Atlantique",
    jobUrl: "/offres",
    dateFin: "le jeudi 18 décembre",
    jourGratuite: "lundi",
    montant: "3 900 FCFA",
    nbOffres: 1800,
  };
}

// ------------------------------------------------ offres de la semaine

const MOTS_VIDES = new Set([
  "pour", "avec", "dans", "chez", "poste", "emploi", "offre", "senior", "junior", "stage", "stagiaire",
  "charge", "chargee", "agent", "abidjan", "cote", "ivoire",
]);

function normaliser(t: string | null | undefined) {
  return (t ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/** Mots utiles du poste ou des alertes, sans accents, au singulier approximatif. */
export function motsCles(textes: (string | null | undefined)[]) {
  const mots = new Set<string>();
  for (const t of textes) {
    for (const w of normaliser(t).split(/[^a-z0-9]+/)) {
      if (w.length < 4 || MOTS_VIDES.has(w)) continue;
      mots.add(w.length > 6 ? w.replace(/(es|e|s)$/, "") : w);
    }
  }
  return [...mots].slice(0, 8);
}

type LigneOffre = { id: string; title: string | null; company_name: string | null; location: string | null; sort_at: string | null };

/**
 * Offres publiées ces 7 derniers jours dans ses pays, triées par nombre de mots du
 * poste ou des alertes présents dans le titre, puis par date. Moins de 3 offres qui
 * correspondent : on prend les plus récentes du pays (offresCiblees = false).
 */
async function offresDeLaSemaine(
  sb: SupabaseClient,
  p: { textes: (string | null | undefined)[]; pays: string[] },
  nombre: number,
): Promise<{ offres: OffreCarte[]; ciblees: boolean }> {
  const pays = p.pays.length ? p.pays : ["CI"];
  const depuis = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
  const { data, error } = await sb
    .from("v_jobs_active")
    .select("id, title, company_name, location, sort_at")
    .overlaps("country_codes", pays)
    .gte("sort_at", depuis)
    .order("sort_at", { ascending: false, nullsFirst: false })
    .limit(400);
  if (error) throw new Error(`offres:${error.message}`);
  const vues = new Set<string>();
  const lignes = ((data ?? []) as LigneOffre[]).filter((o) => {
    const cle = `${normaliser(o.title)}|${normaliser(o.company_name)}`;
    if (!o.title || vues.has(cle)) return false;
    vues.add(cle);
    return true;
  });
  const mots = motsCles(p.textes);
  const notees = lignes
    .map((o, rang) => ({ o, rang, score: mots.filter((m) => normaliser(o.title).includes(m)).length }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.rang - b.rang);
  const ciblees = notees.length >= 3;
  const choisies = (ciblees ? notees.map((x) => x.o) : lignes).slice(0, nombre);
  return {
    ciblees,
    offres: choisies.map((o) => ({ id: o.id, titre: (o.title ?? "").trim(), entreprise: o.company_name, lieu: o.location })),
  };
}

async function contexteHebdo(sb: SupabaseClient, c: Candidat): Promise<Partial<ParcoursContext>> {
  const { data: alertes } = await sb
    .from("alerts")
    .select("name, keywords, search_query, countries, country")
    .eq("user_id", c.user_id)
    .eq("is_active", true);
  const textes: string[] = [c.poste ?? ""];
  const pays = new Set<string>();
  for (const a of (alertes ?? []) as { name: string | null; keywords: string[] | null; search_query: string | null; countries: string[] | null; country: string | null }[]) {
    textes.push(a.search_query ?? "", ...(a.keywords ?? []));
    for (const x of a.countries ?? []) pays.add(x.toUpperCase());
    if (a.country) pays.add(a.country.toUpperCase());
  }
  if (c.country_code) pays.add(c.country_code.toUpperCase());
  const premier = [...pays][0] ?? "CI";
  const { offres, ciblees } = await offresDeLaSemaine(sb, { textes, pays: [...pays] }, c.digest_7j ? 3 : 5);
  return {
    offres,
    offresCiblees: ciblees,
    recoitDigest: c.digest_7j,
    aCv: c.has_cv,
    paysNom: paysNomDepuis(premier),
    codePartage: c.user_id.replace(/[^a-f0-9]/gi, "").toLowerCase().slice(0, 12),
  };
}

async function reglages(sb: SupabaseClient): Promise<ParcoursReglages> {
  const { data } = await sb.from("app_settings").select("value").eq("key", "jobradar_parcours").maybeSingle();
  const v = (data?.value ?? {}) as Partial<ParcoursReglages>;
  return { ...REGLAGES_PAR_DEFAUT, ...v, enabled: v.enabled === true };
}

/**
 * Annonce d'Ama sur WhatsApp : anciens inscrits encore à prévenir (« requested » dans jobradar_annonce_ama_envois) et
 * personnes à ne pas prévenir (déjà traitées, WhatsApp déjà activé un jour, e-mails coupés dans le profil).
 */
async function etatWhatsApp(sb: SupabaseClient): Promise<{ liste: Set<string>; exclus: Set<string> }> {
  // Lecture page par page : l'API ne rend que 1 000 lignes à la fois.
  const lire = async (table: string, colonnes: string, filtre: "linked_at" | "notif_email" | null) => {
    const lignes: { user_id: string; status?: string }[] = [];
    for (let de = 0; ; de += 1000) {
      let q = sb.from(table).select(colonnes).order("user_id").range(de, de + 999);
      if (filtre === "linked_at") q = q.not("linked_at", "is", null);
      if (filtre === "notif_email") q = q.eq("notif_email", false);
      const { data, error } = await q;
      if (error) throw new Error(`annonce_whatsapp:${error.message}`);
      const page = (data ?? []) as unknown as { user_id: string; status?: string }[];
      lignes.push(...page);
      if (page.length < 1000) return lignes;
    }
  };
  const envois = await lire("jobradar_annonce_ama_envois", "user_id, status", null);
  const relies = await lire("jobradar_whatsapp_links", "user_id", "linked_at");
  const coupes = await lire("profiles", "user_id", "notif_email");
  return {
    liste: new Set(envois.filter((x) => x.status === "requested").map((x) => x.user_id)),
    exclus: new Set([...envois.filter((x) => x.status !== "requested"), ...relies, ...coupes].map((x) => x.user_id)),
  };
}

/** Comptes reliés à WhatsApp qui n'écrivent plus à Ama depuis 48 h et n'ont jamais reçu d'offre par WhatsApp.
 *  48 h : la fenêtre gratuite de 24 h est fermée depuis au moins un jour, le robot a eu le temps d'envoyer.
 *  Pas de limite haute : l'e-mail ne part qu'une fois, et seulement quand Ama a une offre pour la personne.
 *  Sont écartés : STOP sur WhatsApp, e-mails coupés dans le profil. Rebonds et désinscriptions : « blocked ».
 *  Rend le fuseau de chacun, pour n'envoyer que de 8 h à 19 h chez lui. */
async function aReprendreWhatsApp(sb: SupabaseClient, now: number): Promise<Map<string, string>> {
  const { data: liens, error } = await sb
    .from("jobradar_whatsapp_links")
    .select("user_id, wa_phone, last_inbound_at")
    .not("wa_phone", "is", null)
    .is("stopped_at", null)
    .lte("last_inbound_at", new Date(now - 48 * 3600 * 1000).toISOString())
    .limit(1000);
  if (error) throw new Error(`reprise_whatsapp:${error.message}`);
  const lignes = (liens ?? []) as { user_id: string; wa_phone: string }[];
  const ids = lignes.map((l) => l.user_id);
  if (!ids.length) return new Map();
  const { data: servis } = await sb
    .from("jobradar_whatsapp_events")
    .select("user_id")
    .in("user_id", ids)
    .eq("kind", "alerte")
    .eq("status", "sent");
  const dejaServis = new Set((servis ?? []).map((e: { user_id: string }) => e.user_id));
  const { data: profils } = await sb.from("profiles").select("user_id, country_code, notif_email").in("user_id", ids);
  const parId = new Map(((profils ?? []) as { user_id: string; country_code: string | null; notif_email: boolean | null }[]).map((p) => [p.user_id, p]));
  const out = new Map<string, string>();
  for (const l of lignes) {
    const p = parId.get(l.user_id);
    if (dejaServis.has(l.user_id) || p?.notif_email === false) continue;
    out.set(l.user_id, fuseauPour(p?.country_code, l.wa_phone));
  }
  return out;
}

/** Offres qu'Ama enverrait sur WhatsApp à cette personne maintenant (essai à blanc, rien envoyé). -1 si l'essai échoue. */
async function offresWhatsAppDispo(userId: string): Promise<number> {
  try {
    const base = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
    const resp = await fetch(`${base}/functions/v1/jobradar_whatsapp/essai`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-cron-secret": clean(Deno.env.get("CRON_SECRET")) },
      body: JSON.stringify({ user_id: userId }),
      signal: AbortSignal.timeout(50000),
    });
    const out = await resp.json().catch(() => ({}));
    return resp.ok && Array.isArray(out?.offres) ? out.offres.length : -1;
  } catch {
    return -1;
  }
}

async function lienDesinscription(sb: SupabaseClient, c: { user_id: string | null; email: string }, emailKey: string, segment: string) {
  const { data, error } = await sb
    .from("email_unsubscribe_tokens")
    .insert({ user_id: c.user_id, email: c.email, email_normalized: c.email.trim().toLowerCase(), email_key: emailKey, segment })
    .select("token")
    .single();
  if (error || !data?.token) throw new Error(`unsubscribe_token:${error?.message ?? "missing"}`);
  return `${UNSUBSCRIBE_BASE_URL}?token=${encodeURIComponent(data.token)}`;
}

/** Bouton de l'annonce WhatsApp : code personnel, à usage unique, gardé avec sa date de fin (voir codeLiaison.ts).
 *  Refusé si le compte a déjà été relié, ou si la personne est en train de se relier depuis son profil. */
async function lienWhatsAppPersonnel(sb: SupabaseClient, userId: string): Promise<string> {
  const code = nouveauCodeEmail();
  const maintenant = new Date();
  const ligne = {
    link_code: code,
    link_code_expires_at: new Date(maintenant.getTime() + JOURS_CODE_EMAIL * 24 * 3600 * 1000).toISOString(),
  };
  const { data: avant, error } = await sb
    .from("jobradar_whatsapp_links")
    .select("link_code, link_code_expires_at, linked_at, wa_phone")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`lien_whatsapp:${error.message}`);
  if (!avant) {
    const { error: e1 } = await sb.from("jobradar_whatsapp_links").insert({ user_id: userId, ...ligne });
    if (e1) throw new Error(`lien_whatsapp:${e1.message}`);
    return lienLiaison(AMA_WHATSAPP_NUMERO, code);
  }
  if (avant.linked_at || avant.wa_phone) throw new Error("lien_whatsapp:deja_relie");
  const enCours = avant.link_code && !estCodeEmail(avant.link_code) && Date.parse(avant.link_code_expires_at ?? "") > maintenant.getTime();
  if (enCours) throw new Error("lien_whatsapp:liaison_en_cours");
  const { data: apres, error: e2 } = await sb
    .from("jobradar_whatsapp_links")
    .update({ ...ligne, updated_at: maintenant.toISOString() })
    .eq("user_id", userId)
    .is("linked_at", null)
    .is("wa_phone", null)
    .select("user_id");
  if (e2 || !apres?.length) throw new Error(`lien_whatsapp:${e2?.message ?? "deja_relie"}`);
  return lienLiaison(AMA_WHATSAPP_NUMERO, code);
}

async function envoyerEmail(
  to: string,
  r: ReturnType<typeof renderEmail>,
  unsubscribeUrl: string,
  key: string,
  fournisseur: "resend" | "brevo" = "resend",
) {
  const desinscription = { "List-Unsubscribe": `<${unsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
  // Brevo seulement s'il est demandé dans les réglages ET configuré ; sinon Resend comme avant.
  if (fournisseur === "brevo" && brevoPret()) {
    return await envoyerParBrevo({
      fromName: FROM_NAME,
      to,
      subject: r.subject,
      html: r.html,
      text: r.text,
      replyTo: clean(Deno.env.get("RESEND_REPLY_TO")) || null,
      headers: desinscription,
      tags: ["jobradar_parcours", key.replace(/[^a-zA-Z0-9_-]/g, "_")],
    });
  }
  const apiKey = clean(Deno.env.get("RESEND_API_KEY"));
  const from = clean(Deno.env.get("RESEND_FROM"));
  const replyTo = clean(Deno.env.get("RESEND_REPLY_TO"));
  if (!apiKey || !from) throw new Error("resend_not_configured");
  const adresse = from.includes("<") ? from.slice(from.indexOf("<") + 1, from.indexOf(">")) : from;
  const payload: Record<string, unknown> = {
    from: `${FROM_NAME} <${adresse}>`,
    to,
    subject: r.subject,
    html: r.html,
    text: r.text,
    headers: { "List-Unsubscribe": `<${unsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    tags: [{ name: "source", value: "jobradar_parcours" }, { name: "key", value: key.replace(/[^a-zA-Z0-9_-]/g, "_") }],
  };
  if (replyTo) payload.reply_to = replyTo;
  const resp = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await resp.json().catch(() => ({}));
  return { ok: resp.ok, id: typeof data?.id === "string" ? data.id : null, status: resp.status, fournisseur: "resend" as const };
}

/** Alerte de panne à l'équipe. Le journal reçoit la vraie réponse du service d'e-mail. */
async function alerteTechnique(sb: SupabaseClient): Promise<Record<string, unknown>> {
  const depuis = (heures: number) => new Date(Date.now() - heures * 3600 * 1000).toISOString();
  const { data: dites, error: e0 } = await sb
    .from("jobradar_health_events")
    .select("created_at, details")
    .eq("code", CODE_ENVOYEE)
    .gte("created_at", depuis(JOURS_AVANT_RAPPEL * 24));
  if (e0) throw new Error(`alerte_journal:${e0.message}`);
  // Une par jour au plus : le second passage du matin ne redit rien.
  if ((dites ?? []).some((d) => d.created_at >= depuis(20))) return { alerte: "deja_envoyee" };
  const { data: signaux, error: e1 } = await sb
    .from("jobradar_health_events")
    .select("code, level, details")
    .in("level", ["warning", "critical"])
    .gte("created_at", depuis(24))
    .limit(1000);
  if (e1) throw new Error(`alerte_signaux:${e1.message}`);
  const { count, error: e2 } = await sb
    .from("email_logs")
    .select("id", { count: "exact", head: true })
    .in("status", ["failed", "bounced"])
    .gte("created_at", depuis(24));
  if (e2) throw new Error(`alerte_refus:${e2.message}`);
  const dejaDits = (dites ?? []).flatMap((d) => ((d.details as { codes?: string[] } | null)?.codes ?? []));
  const alerte = preparerAlerte((signaux ?? []) as Signal[], dejaDits, count ?? 0);
  if (!alerte) return { alerte: "rien_de_nouveau" };
  const res = brevoPret()
    ? await envoyerParBrevo({ fromName: "JobRadar", to: TEST_RECIPIENTS[0], subject: alerte.subject, html: alerte.html, text: alerte.text, tags: ["alerte_technique"] })
    : { ok: false, id: null, status: 0 };
  await sb.from("jobradar_health_events").insert({
    level: res.ok ? "info" : "critical",
    code: res.ok ? CODE_ENVOYEE : CODE_REFUSEE,
    details: { codes: alerte.codes, reponse: res.status, id: res.id },
  });
  return { alerte: res.ok ? "envoyee" : "refusee", reponse: res.status, codes: alerte.codes };
}

async function envoyerTelegram(chatId: string, text: string) {
  const token = clean(Deno.env.get("TELEGRAM_BOT_TOKEN"));
  if (!token) return { ok: false, status: 0 };
  const resp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
  });
  return { ok: resp.ok, status: resp.status };
}

// ------------------------------------------------ prix des Pass (lus dans la grille, jamais écrits en dur)

type PrixPass = { d7: string; d30: string; d90: string };
const UEMOA = new Set(["CI", "SN", "ML", "BF", "BJ", "TG", "NE", "GW"]);
let prixCache: PrixPass | null | undefined;

function fcfa(n: number) {
  return `${n.toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ")} FCFA`;
}

async function prixPassFcfa(sb: SupabaseClient): Promise<PrixPass | null> {
  if (prixCache !== undefined) return prixCache;
  const { data } = await sb
    .from("billing_plan_prices")
    .select("amount_minor, currency, is_active, billing_plans!inner(code, is_active)")
    .eq("currency", "XOF")
    .eq("is_active", true);
  const par: Record<string, number> = {};
  for (const r of (data ?? []) as { amount_minor: number; billing_plans: { code: string; is_active: boolean } }[]) {
    if (r.billing_plans?.is_active) par[r.billing_plans.code] = r.amount_minor;
  }
  prixCache = par.pass_7d && par.pass_30d && par.pass_90d
    ? { d7: fcfa(par.pass_7d), d30: fcfa(par.pass_30d), d90: fcfa(par.pass_90d) }
    : null;
  return prixCache;
}

/** Les prix en FCFA ne sont cités qu'aux inscrits de la zone UEMOA (ou sans pays connu). Ailleurs, aucun prix. */
function prixPour(c: { country_code: string | null }, prix: PrixPass | null) {
  const pays = (c.country_code ?? "").toUpperCase();
  return !pays || UEMOA.has(pays) ? prix : null;
}

function contexte(c: Candidat, unsubscribeUrl: string): ParcoursContext {
  return {
    prenom: prenomDepuis(c.full_name, c.email) || null,
    poste: c.poste,
    appUrl: APP_URL,
    avatarUrl: AVATAR_URL,
    unsubscribeUrl,
    jobTitle: c.last_ready_title,
    company: c.last_ready_company,
    jobUrl: null,
    dateFin: dateFr(c.pass_ends_at ?? c.last_pass_ended_at),
    jourGratuite: "lundi",
    montant: c.pending_payment_amount ? `${c.pending_payment_amount.toLocaleString("fr-FR")} ${c.pending_payment_currency ?? "FCFA"}` : null,
    aPaye: c.ever_paid || !!c.last_pass_ended_at,
    passActif: c.pass_active,
  };
}

serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });
  if (!autorise(req)) return json(401, { error: "unauthorized" });
  const body = (await req.json().catch(() => ({}))) as Body;
  const mode = body.mode ?? "plan";
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const keys = (body.keys?.length ? body.keys : PARCOURS_KEYS).filter((k): k is ParcoursKey => PARCOURS_KEYS.includes(k as ParcoursKey));

  if (mode === "preview") {
    const prixApercu = await prixPassFcfa(sb);
    return json(200, {
      messages: keys.map((k) => {
        const r = renderEmail(k, { ...exemple(k, `${UNSUBSCRIBE_BASE_URL}?token=exemple`), prixPass: prixApercu });
        return { key: k, subject: r.subject, preheader: r.preheader, text: r.text, telegram: renderTelegram(k, exemple(k, "")) };
      }),
    });
  }

  if (mode === "test") {
    const prixTest = await prixPassFcfa(sb);
    // Le nouveau site est en ligne depuis le 11/12/2026 : les tests pointent vers lui.
    const apercu = APP_URL;
    const ex = exemple("ama_hebdo", "");
    const hebdoTest = keys.includes("ama_hebdo")
      ? await offresDeLaSemaine(sb, { textes: [ex.poste], pays: ["CI"] }, body.court ? 3 : 5)
      : { offres: [], ciblees: false };
    const ctxTest = (k: ParcoursKey, unsub: string): ParcoursContext => ({
      ...exemple(k, unsub),
      appUrl: apercu,
      avatarUrl: `${apercu}/ama/ama-avatar.png`,
      offres: hebdoTest.offres,
      offresCiblees: hebdoTest.ciblees,
      recoitDigest: body.court === true,
      aCv: true,
      paysNom: "Côte d'Ivoire",
      aPaye: body.paye === true,
      passActif: false,
      prixPass: prixTest,
      lienWhatsApp: lienEssai,
    });
    const lienEssai = body.compte && keys.includes("ama_whatsapp") ? await lienWhatsAppPersonnel(sb, body.compte) : null;
    const resultats: Record<string, unknown>[] = [];
    for (const to of TEST_RECIPIENTS) {
      for (const k of keys) {
        // Vrai lien de désinscription, lié à la seule adresse de test : l'essai vérifie toute la chaîne.
        const unsub = await lienDesinscription(sb, { user_id: null, email: to }, `test_${k}`, renderEmail(k, ctxTest(k, "")).segment);
        const r = renderEmail(k, ctxTest(k, unsub));
        const etiquette = body.paye ? "[TEST, a déjà payé]" : "[TEST]";
        const res = await envoyerEmail(to, { ...r, subject: `${etiquette} ${r.subject}` }, unsub, `test_${k}`, body.fournisseur === "brevo" ? "brevo" : "resend");
        resultats.push({ key: k, email: res.ok, status: res.status });
        await new Promise((ok) => setTimeout(ok, 700)); // limite Resend : 2 envois par seconde
      }
    }
    // Telegram : uniquement le compte relié à l'adresse de test.
    const { data: liste } = await sb.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const ids = (liste?.users ?? [])
      .filter((u: { email?: string }) => TEST_RECIPIENTS.includes((u.email ?? "").trim().toLowerCase()))
      .map((u: { id: string }) => u.id);
    const { data: profils } = ids.length
      ? await sb.from("profiles").select("telegram_chat_id").in("user_id", ids).not("telegram_chat_id", "is", null)
      : { data: [] };
    let telegramEnvoyes = 0;
    for (const p of (profils ?? []) as { telegram_chat_id: string }[]) {
      for (const k of keys) {
        const t = renderTelegram(k, ctxTest(k, ""));
        if (!t) continue;
        const res = await envoyerTelegram(String(p.telegram_chat_id), `[TEST]\n${t}`);
        if (res.ok) telegramEnvoyes++;
        resultats.push({ key: k, telegram: res.ok, status: res.status });
      }
    }
    return json(200, {
      mode,
      envoyes_a: TEST_RECIPIENTS,
      emails_ok: resultats.filter((x) => x.email === true).length,
      telegram_ok: telegramEnvoyes,
      resultats,
    });
  }

  if (mode === "alerte" || mode === "run") {
    // Une panne de l'alerte ne prive jamais les inscrits de leurs messages.
    const bilan = await alerteTechnique(sb).catch((e) => ({ alerte: "erreur", detail: e instanceof Error ? e.message : String(e) }));
    if (mode === "alerte") return json(200, { mode, ...bilan });
    if (bilan.alerte === "erreur") console.error("alerte_technique", bilan);
  }

  const r = await reglages(sb);
  // « keys » en mode run ou plan : ce passage ne traite que ces messages, parmi ceux autorisés (ex. passage de 15 h).
  if ((mode === "run" || mode === "plan") && body.keys?.length) {
    r.seulement = (r.seulement?.length ? r.seulement : PARCOURS_KEYS).filter((k) => body.keys!.includes(k));
    // Aucun des messages demandés n'est autorisé (ex. reprise éteinte) : ce passage n'envoie rien. Une liste vide
    // voudrait dire « tout autorisé » plus bas, d'où l'arrêt ici.
    if (r.seulement.length === 0) return json(200, { mode, total: 0, envoye: 0, raison: "messages demandés non autorisés dans les réglages" });
  }
  // Reprise WhatsApp demandée pour un seul compte (envoi décidé par Dieudonné), sans l'allumer pour tous.
  if (body.reprise && body.compte) r.seulement = [...(r.seulement ?? []), "ama_whatsapp_reprise"];
  const { data, error } = await sb.rpc("jobradar_parcours_candidats");
  if (error) return json(500, { error: "candidats", detail: error.message });
  // « maintenant » : essai à blanc d'un autre moment (mode plan seulement).
  const now = mode === "plan" && body.maintenant && Number.isFinite(Date.parse(body.maintenant)) ? Date.parse(body.maintenant) : Date.now();
  // L'annonce WhatsApp ne part que par Brevo, avec son propre plafond.
  const annonceActive = (r.plafond_whatsapp ?? 0) > 0 && r.fournisseur === "brevo" && brevoPret();
  const wa = annonceActive ? await etatWhatsApp(sb) : null;
  // Reprise WhatsApp : pas avant reglages.reprise_des (première date d'envoi choisie), puis de 8 h à 19 h chez chacun.
  const repriseOuverte = r.seulement?.includes("ama_whatsapp_reprise") &&
    (!r.reprise_des || now >= Date.parse(r.reprise_des));
  const repriseFuseaux = r.seulement?.includes("ama_whatsapp_reprise") ? await aReprendreWhatsApp(sb, now) : new Map<string, string>();
  // Reprise due pour qui Ama a des offres : les autres e-mails d'Ama attendent qu'elle soit partie.
  const repriseAttendue = new Set<string>();
  for (const id of repriseFuseaux.keys()) {
    if (body.compte && id !== body.compte) continue;
    if ((await offresWhatsAppDispo(id)) >= 1) repriseAttendue.add(id);
  }
  const reprise = new Set([...repriseFuseaux].filter(([, tz]) => repriseOuverte && (() => {
    const h = heureLocale(now, tz);
    return h >= 8 && h < 19;
  })()).map(([id]) => id));
  const decisions = (data as Candidat[])
    .filter((c) => !INTERNAL.has(c.email_normalized))
    .filter((c) => !body.compte || c.user_id === body.compte)
    .map((c) => ({ ...c, whatsapp_liste: wa?.liste.has(c.user_id) ?? false, whatsapp_exclu: wa ? wa.exclus.has(c.user_id) : true, whatsapp_a_reprendre: reprise.has(c.user_id), whatsapp_reprise_attendue: repriseAttendue.has(c.user_id) && !(c.sent_keys ?? []).includes("ama_whatsapp_reprise") }))
    .map((c) => ({ c, d: choisir(c, now, r) }))
    .filter((x) => x.d)
    // À priorité égale, l'annonce WhatsApp sert les inscrits les plus récents d'abord : un nouveau n'attend pas la file des anciens.
    .sort((a, b) =>
      priorite(a.d!.key) - priorite(b.d!.key) ||
      (a.d!.key === "ama_whatsapp" ? Date.parse(b.c.created_at) - Date.parse(a.c.created_at) : 0)
    );
  const prix = await prixPassFcfa(sb);

  if (mode === "plan") {
    // Même contrôle qu'à l'envoi : la reprise WhatsApp n'est retenue que si Ama a au moins une offre maintenant.
    const sansOffre: string[] = [];
    for (let i = decisions.length - 1; i >= 0; i--) {
      if (decisions[i].d!.key !== "ama_whatsapp_reprise") continue;
      if ((await offresWhatsAppDispo(decisions[i].c.user_id)) < 1) {
        sansOffre.push(masque(decisions[i].c.email));
        decisions.splice(i, 1);
      }
    }
    // Simulation du plafond du jour (e-mails d'Ama déjà partis aujourd'hui, réserve prioritaire comprise).
    const debutPlan = new Date(now);
    debutPlan.setUTCHours(0, 0, 0, 0);
    const { count: dejaPlan } = await sb.from("email_logs").select("id", { count: "exact", head: true })
      .like("email_key", "ama\\_%").eq("dry_run", false).gte("created_at", debutPlan.toISOString());
    const horsAnnonce = decisions.filter((x) => x.d!.key !== "ama_whatsapp");
    const passe = sousPlafond(horsAnnonce.map((x) => x.d!.key), dejaPlan ?? 0, r, Math.min(r.plafond_passage, body.limit ?? Infinity));
    const sousLePlafond: Record<string, number> = {};
    horsAnnonce.forEach((x, i) => { if (passe[i]) sousLePlafond[x.d!.key] = (sousLePlafond[x.d!.key] ?? 0) + 1; });
    const parMessage: Record<string, number> = {};
    for (const x of decisions) parMessage[x.d!.key] = (parMessage[x.d!.key] ?? 0) + 1;
    return json(200, {
      mode,
      reglages: r,
      total: decisions.length,
      par_message: parMessage,
      exemples: decisions.slice(0, 10).map((x) => ({ email: masque(x.c.email), message: x.d!.key, raison: x.d!.raison })),
      reprise_en_attente_offre: sansOffre,
      deja_envoyes_ce_jour: dejaPlan ?? 0,
      partiraient_ce_passage: sousLePlafond,
      maintenant: new Date(now).toISOString(),
    });
  }

  if (mode !== "run") return json(400, { error: "mode_inconnu" });
  if (!r.enabled) return json(200, { mode, envoye: 0, raison: "parcours désactivé (app_settings jobradar_parcours.enabled)" });
  if (body.confirm !== "ENVOYER") return json(400, { error: "confirmation_manquante" });
  const heure = new Date(now).getUTCHours();
  if (heure < 8 || heure >= 19) return json(200, { mode, envoye: 0, raison: "hors des heures d'envoi (8 h à 19 h)" });

  const debutJour = new Date(now);
  debutJour.setUTCHours(0, 0, 0, 0);
  const { count } = await sb
    .from("email_logs")
    .select("id", { count: "exact", head: true })
    .like("email_key", "ama\\_%")
    .eq("dry_run", false)
    .gte("created_at", debutJour.toISOString());
  const { count: countWa } = await sb
    .from("email_logs")
    .select("id", { count: "exact", head: true })
    .eq("email_key", CLE_ANNONCE_WHATSAPP)
    .eq("dry_run", false)
    .gte("created_at", debutJour.toISOString());
  const pause = () => new Promise((ok) => setTimeout(ok, 700));
  // Plafond du jour partagé : les messages prioritaires (service, rappels datés, reprise WhatsApp) gardent
  // r.reserve_prioritaire places (5 par défaut) que les autres ne prennent jamais. Le plafond total ne change pas.
  const reserve = Math.max(0, Math.min(r.reserve_prioritaire ?? 5, r.plafond_jour));
  let envoyesJour = count ?? 0;
  let envoyesPassage = 0;
  const maxPassage = Math.min(r.plafond_passage, body.limit ?? Infinity);
  const placeLibre = (key: ParcoursKey) =>
    envoyesPassage < maxPassage && envoyesJour < (priorite(key) <= 4 ? r.plafond_jour : r.plafond_jour - reserve);
  let resteWa = Math.min((r.plafond_whatsapp ?? 0) - (countWa ?? 0), r.plafond_passage, body.limit ?? Infinity);
  const journal = [];

  for (const { c, d } of decisions) {
    const annonce = d!.key === "ama_whatsapp";
    if (annonce ? resteWa <= 0 : !placeLibre(d!.key)) {
      if (!annonce && priorite(d!.key) <= 4) journal.push({ email: masque(c.email), message: d!.key, action: "ignore", raison: "plafond du jour atteint" });
      continue;
    }
    let extra: Partial<ParcoursContext> = {};
    if (d!.key === "ama_hebdo") {
      extra = await contexteHebdo(sb, c);
      if ((extra.offres?.length ?? 0) < 3) {
        journal.push({ email: masque(c.email), message: d!.key, action: "ignore", raison: "moins de 3 offres cette semaine" });
        continue;
      }
    }
    if (d!.key === "ama_whatsapp_reprise") {
      // On n'invite à écrire que si Ama a vraiment des offres à envoyer : sinon la personne serait déçue une seconde fois.
      const n = await offresWhatsAppDispo(c.user_id);
      if (n < 1) {
        journal.push({ email: masque(c.email), message: d!.key, action: "ignore", raison: n < 0 ? "essai WhatsApp impossible" : "aucune offre WhatsApp aujourd'hui" });
        continue;
      }
    }
    if (annonce) {
      try {
        extra.lienWhatsApp = await lienWhatsAppPersonnel(sb, c.user_id);
      } catch (e) {
        // Sans lien personnel, rien ne part : la personne reste à prévenir au prochain passage.
        journal.push({ email: masque(c.email), message: d!.key, action: "echec", raison: e instanceof Error ? e.message : "lien_whatsapp" });
        continue;
      }
    }
    const ctx = (u: string) => ({ ...contexte(c, u), prixPass: prixPour(c, prix), ...extra });
    let unsub: string;
    try {
      unsub = await lienDesinscription(sb, c, d!.emailKey, renderEmail(d!.key, ctx("")).segment);
    } catch (e) {
      // Sans lien de désinscription, rien ne part pour cette personne ; les autres envois continuent.
      journal.push({ email: masque(c.email), message: d!.key, action: "echec", raison: e instanceof Error ? e.message : "unsubscribe_token" });
      continue;
    }
    const rendu = renderEmail(d!.key, ctx(unsub));
    // Réserver la ligne d'abord : la contrainte unique empêche un double envoi.
    const { data: ligne, error: e1 } = await sb
      .from("email_logs")
      .insert({
        user_id: c.user_id,
        email: c.email,
        email_normalized: c.email_normalized,
        segment: rendu.segment,
        email_key: d!.emailKey,
        template_version: d!.key === "ama_hebdo" ? "ama_hebdo_v1" : "ama_v1",
        subject: rendu.subject,
        dry_run: false,
        status: "queued",
        metadata: { source: "jobradar_parcours", raison: d!.raison },
      })
      .select("id")
      .single();
    if (e1 || !ligne) {
      journal.push({ email: masque(c.email), message: d!.key, action: "ignore", raison: e1?.message ?? "deja_reserve" });
      continue;
    }
    const res = await envoyerEmail(c.email, rendu, unsub, d!.emailKey, r.fournisseur ?? "resend");
    await sb
      .from("email_logs")
      .update({ status: res.ok ? "sent" : "failed", resend_message_id: res.id, sent_at: res.ok ? new Date().toISOString() : null })
      .eq("id", ligne.id);
    if (annonce) {
      await sb
        .from("jobradar_annonce_ama_envois")
        .upsert({
          user_id: c.user_id,
          email: c.email_normalized,
          status: res.ok ? "sent" : "failed",
          provider_id: res.id,
          sent_at: res.ok ? new Date().toISOString() : null,
          error: res.ok ? null : `brevo_${res.status}`,
          updated_at: new Date().toISOString(),
        }, { onConflict: "user_id" });
    }
    let tg = null;
    if (res.ok && r.telegram && c.telegram_chat_id && c.telegram_on) {
      const t = renderTelegram(d!.key, ctx(unsub));
      if (t) tg = await envoyerTelegram(c.telegram_chat_id, t);
    }
    journal.push({ email: masque(c.email), message: d!.key, envoye: res.ok, telegram: tg?.ok ?? null });
    if (res.ok) {
      if (annonce) resteWa--;
      else { envoyesJour++; envoyesPassage++; }
    }
    await pause();
  }

  return json(200, { mode, envoye: journal.filter((j) => j.envoye).length, journal });
});
