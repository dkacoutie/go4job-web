// JobRadar : alertes et rappels d'Ama sur WhatsApp, mode gratuit.
//
// Règles (validées par Dieudonné le 13 déc. 2026) :
// - le candidat écrit le premier (lien du profil avec un code JR-XXXXXX, ou bouton d'un e-mail d'Ama avec un code long,
//   voir _shared/parcoursAma/codeLiaison.ts) ;
// - Ama n'écrit que dans la fenêtre gratuite de 24 h ouverte par le candidat, jamais de modèle payant ;
// - une offre doit vraiment correspondre au profil, sinon rien ne part (sauf rappel de profil ou
//   question mensuelle sur les entretiens) ;
// - un message par jour au plus, entre 7 h et 20 h à l'heure du candidat ;
// - rappel de profil une fois par semaine, deux fois au total ;
// - STOP arrête tout ;
// - jamais la même offre par e-mail et par WhatsApp (même journal que le digest e-mail) ;
// - quota mensuel JobRadar (app_settings.jobradar_whatsapp.monthly_cap) : le reste des 1 000
//   messages gratuits du numéro reste à Nexora.
//
// Routes :
//   POST /register : Nexora enregistre la clé de la passerelle (période ouverte, une seule fois)
//   POST /inbound  : message d'un candidat transmis par Nexora (signé)
//   POST /run      : passage horaire (x-cron-secret)
//   POST /test     : envoi immédiat à un compte, pour l'essai (x-cron-secret) ; kind = "liaison" rejoue un message
//                    entrant d'un numéro fictif (000…), sans qu'aucun message WhatsApp ne parte
//   POST /essai    : offres choisies pour un compte, sans envoi (x-cron-secret)
//   POST /mdp      : page « Nouveau mot de passe » du site (lien reçu sur WhatsApp, une fois, 15 minutes)
//
// Compte ouvert avec un numéro (28/12/2026) : pas d'e-mail, WhatsApp est son seul canal. Le message avec le code JR-
// confirme son numéro. « Mot de passe oublié » passe aussi par ici : la personne écrit la première, c'est gratuit.
// Réglage app_settings jobradar_whatsapp.compte_numero, éteint tant que les textes ne sont pas validés.
// L'envoi passe par Nexora (/api/whatsapp/relay), seul détenteur du jeton Meta.
//
// Le choix des offres est celui de l'alerte e-mail (send_job_alert_digest_v2), appelé en essai à blanc.

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
// Depuis le 19/12/2026, les offres viennent du tri de l'alerte e-mail
// (send_job_alert_digest_v2, essai à blanc) : une seule règle pour l'e-mail et WhatsApp.
import { CODE_RE, estCodeEmail } from "../_shared/parcoursAma/codeLiaison.ts";
import { chiffres as digits, ecritures, formeComplete } from "../_shared/telephone.ts";

type ProfileRow = {
  user_id: string;
  full_name?: string | null;
  headline?: string | null;
  location?: string | null;
  experience_years?: number | null;
  jobradar_onboarding?: Record<string, unknown> | null;
  skills?: string[] | null;
};
type SelectedJob = {
  id: string;
  title: string | null;
  company_name: string | null;
  country: string | null;
  location: string | null;
  score: number;
};

function cleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

const RELAY_URL = (Deno.env.get("NEXORA_RELAY_URL") ?? "https://nexorabid.app/api/whatsapp/relay").trim();
const APP_URL = (Deno.env.get("APP_BASE_URL") ?? "https://jobradar.go4jobapp.com").trim().replace(/\/$/, "");
const WINDOW_MS = 23 * 3600 * 1000;
const MAX_SKEW_S = 300;
const MIN_SCORE = 40;
const MAX_OFFERS = 3;
const MAX_NUDGES = 2;
const DAY_MS = 24 * 3600 * 1000;
// Numéro fictif des essais : aucun vrai numéro WhatsApp ne commence par 0. Rien n'est envoyé vers lui.
const NUMERO_ESSAI = "000";
const STOP_WORDS = new Set(["stop", "arret", "arrêt", "arreter", "arrêter", "desabonner", "désabonner", "unsubscribe"]);
const DEMAIN = { id: "jr_demain", title: "Recevoir demain" };
const JUNIOR_RE = /\b(stage|stagiaire|internship|intern|alternance|alternant|apprenti|apprentie|apprentissage)\b/i;

type Link = {
  user_id: string;
  wa_phone: string | null;
  link_code: string | null;
  link_code_expires_at: string | null;
  linked_at: string | null;
  last_inbound_at: string | null;
  next_send_at: string | null;
  last_sent_at: string | null;
  stopped_at: string | null;
  profile_nudges: number;
  last_profile_nudge_at: string | null;
  last_interview_ask_at: string | null;
};
type Profile = ProfileRow & { target_roles?: string[] | null; cv_file_path?: string | null; country_code?: string | null };
type Button = { id: string; title: string };

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function hex(buffer: ArrayBuffer) {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hmacHex(key: string, message: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(message)));
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function signatureOk(key: string, raw: string, req: Request) {
  const ts = (req.headers.get("x-bridge-timestamp") ?? "").trim();
  const sig = (req.headers.get("x-bridge-signature") ?? "").trim();
  if (!key || !/^\d+$/.test(ts) || !sig) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > MAX_SKEW_S) return false;
  return safeEqual(await hmacHex(key, `${ts}.${raw}`), sig);
}

function cronOk(req: Request) {
  const secret = (Deno.env.get("CRON_SECRET") ?? "").trim();
  const given = (req.headers.get("x-cron-secret") ?? "").trim();
  return Boolean(secret) && safeEqual(given, secret);
}

// Fuseau du candidat, tous pays couverts (27/12/2026). Pays du profil, sinon pays
// choisi à l'inscription, sinon Abidjan (UTC+0).
const FUSEAUX: Record<string, string> = {
  CI: "Africa/Abidjan", SN: "Africa/Dakar", ML: "Africa/Bamako", BF: "Africa/Ouagadougou", GN: "Africa/Conakry",
  TG: "Africa/Lome", GH: "Africa/Accra", LR: "Africa/Monrovia", SL: "Africa/Freetown", GM: "Africa/Banjul",
  GW: "Africa/Bissau", MR: "Africa/Nouakchott", CV: "Atlantic/Cape_Verde", BJ: "Africa/Porto-Novo", NE: "Africa/Niamey",
  NG: "Africa/Lagos", CM: "Africa/Douala", GA: "Africa/Libreville", CG: "Africa/Brazzaville", CD: "Africa/Kinshasa",
  CF: "Africa/Bangui", TD: "Africa/Ndjamena", MA: "Africa/Casablanca", DZ: "Africa/Algiers", TN: "Africa/Tunis",
  EG: "Africa/Cairo", KE: "Africa/Nairobi", ET: "Africa/Addis_Ababa", RW: "Africa/Kigali", BI: "Africa/Bujumbura",
  MG: "Indian/Antananarivo", DJ: "Africa/Djibouti", KM: "Indian/Comoro", ZA: "Africa/Johannesburg",
  FR: "Europe/Paris", BE: "Europe/Brussels", CH: "Europe/Zurich", LU: "Europe/Luxembourg", DE: "Europe/Berlin",
  ES: "Europe/Madrid", IT: "Europe/Rome", PT: "Europe/Lisbon", NL: "Europe/Amsterdam", GB: "Europe/London",
  CA: "America/Toronto", US: "America/New_York", HT: "America/Port-au-Prince", RE: "Indian/Reunion",
  MQ: "America/Martinique", GP: "America/Guadeloupe", IN: "Asia/Kolkata", AE: "Asia/Dubai",
};

// Compte ouvert avec un numéro et sans pays : l'indicatif de son WhatsApp. +1 et les pays à plusieurs fuseaux : le plus peuplé.
const INDICATIFS: Record<string, string> = {
  "225": "CI", "221": "SN", "223": "ML", "226": "BF", "224": "GN", "228": "TG", "233": "GH", "231": "LR", "232": "SL",
  "220": "GM", "245": "GW", "222": "MR", "238": "CV", "229": "BJ", "227": "NE", "234": "NG", "237": "CM", "241": "GA",
  "242": "CG", "243": "CD", "236": "CF", "235": "TD", "212": "MA", "213": "DZ", "216": "TN", "20": "EG", "254": "KE",
  "251": "ET", "250": "RW", "257": "BI", "261": "MG", "253": "DJ", "269": "KM", "27": "ZA", "33": "FR", "32": "BE",
  "41": "CH", "352": "LU", "49": "DE", "34": "ES", "39": "IT", "351": "PT", "31": "NL", "44": "GB", "1": "US",
  "509": "HT", "262": "RE", "596": "MQ", "590": "GP", "91": "IN", "971": "AE",
};
export function paysDuNumero(phone: string | null | undefined) {
  const d = digits(phone);
  return INDICATIFS[d.slice(0, 3)] ?? INDICATIFS[d.slice(0, 2)] ?? INDICATIFS[d.slice(0, 1)] ?? "";
}

function timeZoneFor(profile: Profile | null, phone: string | null) {
  const onb = (profile?.jobradar_onboarding ?? {}) as Record<string, unknown>;
  const p = (onb.profile && typeof onb.profile === "object" ? onb.profile : {}) as Record<string, unknown>;
  const choisis = Array.isArray(p.countryCodes) ? p.countryCodes.map((c) => String(c ?? "").toUpperCase()) : [];
  const code = [cleanString(profile?.country_code).toUpperCase(), ...choisis, paysDuNumero(phone)].find((c) => FUSEAUX[c]);
  return code ? FUSEAUX[code] : "Africa/Abidjan";
}

// Heure et date locales d'un instant, sans bibliothèque.
function local(at: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  const date = `${get("year")}-${get("month")}-${get("day")}`;
  const hour = Number(get("hour"));
  const offsetMs = Date.parse(`${date}T${get("hour")}:${get("minute")}:00Z`) - Math.floor(at.getTime() / 60000) * 60000;
  return { date, hour, offsetMs };
}

function atLocal(date: string, hour: number, minute: number, timeZone: string) {
  const guess = new Date(`${date}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00Z`);
  return new Date(guess.getTime() - local(guess, timeZone).offsetMs);
}

function addDays(date: string, days: number) {
  return new Date(Date.parse(`${date}T12:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

// « Recevoir demain » : le lendemain, dans la fenêtre gratuite et entre 7 h et 20 h locales.
// 27/12/2026 : le lendemain à 7 h d'abord, sinon 21 h après le message (marge d'au moins
// 1 h 50 avant la fin de la fenêtre, le passage a lieu toutes les 30 minutes), sinon le soir même.
export function nextSendAt(inbound: Date, timeZone: string): Date | null {
  const close = inbound.getTime() + WINDOW_MS - 10 * 60 * 1000;
  const today = local(inbound, timeZone).date;
  const tomorrow = addDays(today, 1);
  const candidates = [
    atLocal(tomorrow, 7, 0, timeZone),
    new Date(inbound.getTime() + 21 * 3600 * 1000),
    atLocal(today, 19, 0, timeZone),
  ];
  for (const at of candidates) {
    const { hour } = local(at, timeZone);
    if (at.getTime() > inbound.getTime() && at.getTime() < close && hour >= 7 && hour < 20) return at;
  }
  return null;
}

function firstName(profile: Profile | null) {
  // « KACOUTIE A. Dieudonné » -> « Dieudonné » : le premier mot qui n'est ni en capitales ni une initiale.
  const parts = cleanString(profile?.full_name).split(/\s+/).filter(Boolean);
  const pick = parts.find((p) => p.length > 2 && p !== p.toUpperCase() && !p.endsWith("."));
  return pick ? pick.charAt(0).toUpperCase() + pick.slice(1) : "";
}

function hello(profile: Profile | null) {
  const name = firstName(profile);
  return name ? `Bonjour ${name}` : "Bonjour";
}

const FOOTER = "Pour recevoir tes offres d'emploi de demain, touche « Recevoir demain » juste en dessous. Réponds STOP pour arrêter.";

export function welcomeText(profile: Profile | null) {
  return [
    `${hello(profile)}, c'est Ama de JobRadar. C'est noté : je t'enverrai ici les offres d'emploi qui correspondent vraiment à ton profil, une fois par jour au plus, entre 7 h et 20 h.`,
    "",
    FOOTER,
  ].join("\n");
}

function trim(text: string, max: number) {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length <= max ? t : t.slice(0, max - 1) + "…";
}

export function alertText(profile: Profile | null, jobs: SelectedJob[]) {
  const n = jobs.length;
  const head = n === 1
    ? `${hello(profile)}, une offre d'emploi correspond à ton profil aujourd'hui :`
    : `${hello(profile)}, ${n} offres d'emploi correspondent à ton profil aujourd'hui :`;
  const lines = [head, ""];
  jobs.forEach((job, i) => {
    const where = [cleanString(job.company_name), cleanString(job.location) || cleanString(job.country)].filter(Boolean).join(" · ");
    lines.push(`${i + 1}. ${trim(cleanString(job.title) || "Offre JobRadar", 80)}`);
    if (where) lines.push(`   ${trim(where, 70)}`);
    lines.push(`   ${APP_URL}/jobradar/jobs/${encodeURIComponent(job.id)}?source=whatsapp`);
  });
  lines.push("", FOOTER);
  return lines.join("\n");
}

export function nudgeText(profile: Profile | null) {
  return [
    `${hello(profile)}, je n'ai pas trouvé aujourd'hui d'offre d'emploi assez proche de ton profil.`,
    "Ajoute le poste que tu vises et ton CV, et je chercherai mieux pour toi :",
    `${APP_URL}/profile`,
    "",
    FOOTER,
  ].join("\n");
}

export function interviewText(profile: Profile | null) {
  return `${hello(profile)}, une question rapide : as-tu eu un entretien grâce à une offre d'emploi reçue avec JobRadar ce mois-ci ? Ta réponse m'aide à mieux choisir tes offres d'emploi.`;
}

const STOP_TEXT = "C'est fait, je ne t'écrirai plus sur WhatsApp. Tes offres d'emploi continuent par e-mail. Pour reprendre, ouvre ton profil JobRadar : " + `${APP_URL}/profile`;
// Comptes ouverts avec un numéro (textes proposés le 28/12/2026, à valider par Dieudonné).
export function welcomeNumeroText(profile: Profile | null) {
  return [
    `${hello(profile)}, c'est Ama de JobRadar. Ton compte est confirmé : tu te connectes avec ce numéro. Je t'enverrai ici les offres d'emploi qui correspondent vraiment à ton profil, une fois par jour au plus, entre 7 h et 20 h.`,
    "",
    "Chaque jour, touche « Recevoir demain » juste en dessous pour avoir les offres du lendemain. Réponds STOP pour arrêter.",
  ].join("\n");
}
const STOP_NUMERO_TEXT = "C'est fait, je ne t'écrirai plus sur WhatsApp. Ton compte reste ouvert et les offres t'attendent sur le site : " + `${APP_URL}/jobradar/feed`;
const HOW_TO_NUMERO_TEXT = "Bonjour, c'est Ama de JobRadar. Pour recevoir ici les offres d'emploi de ton métier, ouvre ton compte gratuit avec ton numéro WhatsApp : " + `${APP_URL}/auth?inscription=1`;
export function mdpText(jeton: string) {
  return [
    "Voici ton lien pour choisir un nouveau mot de passe JobRadar. Il sert une seule fois, pendant 15 minutes.",
    "",
    `${APP_URL}/mdp#${jeton}`,
    "",
    "Tu n'as rien demandé ? Ne touche pas au lien, rien ne change.",
  ].join("\n");
}
const MDP_INCONNU_TEXT = "Aucun compte JobRadar n'est ouvert avec ce numéro WhatsApp. Tu t'es inscrit avec une adresse e-mail ? Touche « Mot de passe oublié ? » sur la page de connexion. Pas encore de compte ? Tu peux le créer au même endroit : " + `${APP_URL}/auth`;
const MDP_LIMITE_TEXT = "Tu as déjà demandé trois liens aujourd'hui. Si le dernier ne marche plus, réessaie demain.";

const BAD_CODE_TEXT = "Ce code n'est plus valable. Ouvre ton profil JobRadar et touche « Recevoir mes offres d'emploi sur WhatsApp » pour en avoir un nouveau : " + `${APP_URL}/profile#whatsapp`;
const HOW_TO_TEXT = "Bonjour, c'est Ama de JobRadar. Pour recevoir tes offres d'emploi ici, ouvre ton profil JobRadar et touche « Recevoir mes offres d'emploi sur WhatsApp » : " + `${APP_URL}/profile#whatsapp`;
const SOON_TEXT = "Bonjour, c'est Ama de JobRadar. Les offres d'emploi JobRadar sur WhatsApp arrivent très bientôt. En attendant, tu les reçois par e-mail.";
const DEJA_RELIE_TEXT = "Bonjour, c'est Ama de JobRadar. Ce numéro WhatsApp reçoit déjà les offres d'emploi d'un compte JobRadar. Rien n'a changé.";
/** Jour sans offre, après une demande de la personne (texte proposé le 28/12/2026, à valider par Dieudonné). */
export function noOfferText(profile: Profile | null) {
  return [
    `${hello(profile)}, je n'ai pas trouvé aujourd'hui d'offre d'emploi assez proche de ton profil.`,
    "",
    FOOTER,
  ].join("\n");
}

const ACK_TEXT = "Bien reçu. Je t'écris demain si une offre d'emploi correspond à ton profil. Réponds STOP pour arrêter.";

async function settings(db: SupabaseClient) {
  const { data } = await db.from("app_settings").select("value").eq("key", "jobradar_whatsapp").maybeSingle();
  const v = (data?.value ?? {}) as Record<string, unknown>;
  return {
    monthlyCap: Number(v.monthly_cap ?? 600),
    open: v.open_to_candidates === true,
    sansOffre: v.message_sans_offre === true,
    compteNumero: v.compte_numero === true,
    reserve: Math.max(0, Number(v.reserve_sans_email ?? 200)),
  };
}

/** Adresse e-mail et numéro de connexion d'un compte. */
async function identifiants(db: SupabaseClient, userId: string) {
  const { data } = await db.auth.admin.getUserById(userId);
  return { email: cleanString(data?.user?.email), phone: digits(data?.user?.phone) };
}

async function bridgeKey(db: SupabaseClient) {
  const { data } = await db.from("jobradar_bridge_key").select("key, registration_open_until").eq("id", 1).maybeSingle();
  return data as { key: string | null; registration_open_until: string | null } | null;
}

async function logEvent(db: SupabaseClient, row: Record<string, unknown>) {
  const { error } = await db.from("jobradar_whatsapp_events").insert(row);
  if (error) console.warn("journal WhatsApp:", error.message);
}

async function sentThisMonth(db: SupabaseClient) {
  const start = new Date();
  start.setUTCDate(1);
  start.setUTCHours(0, 0, 0, 0);
  const { count } = await db.from("jobradar_whatsapp_events").select("id", { count: "exact", head: true })
    .eq("direction", "out").eq("status", "sent").gte("created_at", start.toISOString());
  return count ?? 0;
}

async function relay(db: SupabaseClient, to: string, text: string, buttons: Button[] = []) {
  const key = (await bridgeKey(db))?.key ?? "";
  if (!key) return { ok: false, error: "passerelle non enregistrée" };
  const body = JSON.stringify({ to, text, buttons });
  const ts = String(Math.floor(Date.now() / 1000));
  try {
    const resp = await fetch(RELAY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Bridge-Timestamp": ts, "X-Bridge-Signature": await hmacHex(key, `${ts}.${body}`) },
      body,
      signal: AbortSignal.timeout(20000),
    });
    const out = await resp.json().catch(() => ({}));
    return resp.ok && out?.ok ? { ok: true, id: String(out.id ?? "") } : { ok: false, error: String(out?.error ?? resp.status).slice(0, 300) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.name : "erreur" };
  }
}

// Envoi journalisé. Nombre de messages du mois vérifié avant chaque envoi.
async function send(db: SupabaseClient, link: { user_id: string | null; wa_phone: string }, kind: string, text: string,
  buttons: Button[] = [], jobIds: string[] = []) {
  if (link.wa_phone.startsWith(NUMERO_ESSAI)) {
    await logEvent(db, { user_id: link.user_id, wa_phone: link.wa_phone, direction: "out", kind, status: "essai", error: text.slice(0, 300) });
    return { ok: true, id: "essai" };
  }
  const conf = await settings(db);
  // Les derniers messages gratuits du mois vont aux comptes sans e-mail, aux confirmations et aux mots de passe : les
  // autres ont encore leurs offres par e-mail.
  const reserve = conf.compteNumero && KINDS_DU_JOUR.includes(kind) && link.user_id && (await identifiants(db, link.user_id)).email
    ? Math.min(conf.reserve, conf.monthlyCap)
    : 0;
  if ((await sentThisMonth(db)) >= conf.monthlyCap - reserve) {
    await logEvent(db, { user_id: link.user_id, wa_phone: link.wa_phone, direction: "out", kind, status: "quota" });
    return { ok: false, error: "quota" };
  }
  const result = await relay(db, link.wa_phone, text, buttons);
  await logEvent(db, {
    user_id: link.user_id, wa_phone: link.wa_phone, direction: "out", kind,
    status: result.ok ? "sent" : "failed", wamid: result.ok ? result.id : null,
    job_ids: jobIds.length ? jobIds : null, error: result.ok ? null : result.error,
  });
  return result;
}

async function fetchProfile(db: SupabaseClient, userId: string): Promise<Profile | null> {
  const { data } = await db.from("profiles")
    .select("user_id, full_name, headline, location, experience_years, jobradar_onboarding, skills, target_roles, cv_file_path, country_code")
    .eq("user_id", userId).maybeSingle();
  if (!data) return null;
  // Relié par le bouton d'un e-mail : un e-mail se transfère, alors Ama n'écrit pas le nom du compte à ce numéro.
  const { data: liaison } = await db.from("jobradar_whatsapp_events").select("answer")
    .eq("user_id", userId).eq("kind", "liaison").order("created_at", { ascending: false }).limit(1);
  const parEmail = ((liaison ?? []) as { answer: string | null }[])[0]?.answer === "email";
  return { ...data, full_name: parEmail ? null : data.full_name } as Profile;
}

async function findByPhone(db: SupabaseClient, phone: string): Promise<Link | null> {
  const { data } = await db.from("jobradar_whatsapp_links").select("*").in("wa_phone", ecritures(phone)).limit(1);
  return ((data ?? [])[0] ?? null) as Link | null;
}

// Offres qui correspondent vraiment, jamais déjà envoyées (e-mail ou WhatsApp) depuis 14 jours.
// Même tri que l'alerte e-mail : métier dans l'intitulé, pays et contrat respectés, doublons écartés.
async function matchingJobs(db: SupabaseClient, userId: string, profile: Profile | null): Promise<SelectedJob[]> {
  const since = new Date(Date.now() - 14 * DAY_MS).toISOString().slice(0, 10);
  // Offres déjà reçues sur WhatsApp : jamais deux fois. Celles reçues par e-mail sont aussi écartées, sauf pour la toute
  // première alerte WhatsApp : la personne vient d'écrire à Ama, elle reçoit les meilleures offres du moment.
  const { count: dejaAlertes } = await db.from("jobradar_whatsapp_events").select("id", { count: "exact", head: true })
    .eq("user_id", userId).eq("kind", "alerte").eq("status", "sent");
  let runsQuery = db.from("jobradar_digest_runs").select("id").eq("user_id", userId).gte("digest_date", since);
  if (!dejaAlertes) runsQuery = runsQuery.eq("channel", "whatsapp_ama");
  const { data: runs } = await runsQuery;
  const runIds = (runs ?? []).map((r: { id: string }) => r.id);
  const items = runIds.length ? await db.from("jobradar_digest_items").select("job_id").in("run_id", runIds) : { data: [] };
  const already = new Set<string>(((items.data ?? []) as { job_id: string }[]).map((r) => String(r.job_id)));
  const secret = (Deno.env.get("CRON_SECRET") ?? "").trim();
  const base = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
  let list: SelectedJob[] = [];
  try {
    const resp = await fetch(`${base}/functions/v1/send_job_alert_digest_v2`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""}`,
        "x-cron-secret": secret,
      },
      body: JSON.stringify({ user_id: userId, dry_run: true, limit: 10, ignore_history: !dejaAlertes }),
      signal: AbortSignal.timeout(40000),
    });
    const out = await resp.json().catch(() => ({}));
    list = Array.isArray(out?.selected_jobs) ? out.selected_jobs as SelectedJob[] : [];
    if (!resp.ok) console.warn("tri des offres WhatsApp:", resp.status, String(out?.error ?? "").slice(0, 200));
  } catch (e) {
    console.warn("tri des offres WhatsApp:", e instanceof Error ? e.name : e);
    return [];
  }
  // Un profil expérimenté ne reçoit ni stage ni alternance : l'offre doit vraiment lui correspondre.
  const experienced = Number(profile?.experience_years ?? 0) >= 2;
  return list
    .filter((j) => j && j.id && !already.has(String(j.id)))
    .filter((j) => Number(j.score ?? 0) >= MIN_SCORE)
    .filter((j) => !experienced || !JUNIOR_RE.test(cleanString(j.title)))
    .slice(0, MAX_OFFERS);
}

async function recordRun(db: SupabaseClient, userId: string, date: string, jobs: SelectedJob[]) {
  const { error } = await db.rpc("record_job_alert_digest", {
    p_user_id: userId, p_digest_date: date, p_channel: "whatsapp_ama",
    p_subject: `${jobs.length} offre(s) sur WhatsApp`, p_preheader: "Ama sur WhatsApp",
    p_items: jobs.map((job, i) => ({
      job_id: job.id, rank: i + 1, title: cleanString(job.title) || "Offre JobRadar",
      company_name: cleanString(job.company_name) || null, location: cleanString(job.location) || null,
      country: cleanString(job.country) || null, score: job.score,
    })),
  });
  if (error) console.warn("journal du digest WhatsApp:", error.message);
}

function profileIncomplete(profile: Profile | null) {
  const roles = (profile?.target_roles ?? []).filter(Boolean);
  return roles.length === 0 || !cleanString(profile?.cv_file_path);
}

// Le message du jour : offres, rappel de profil ou question sur les entretiens.
// La bienvenue et l'accusé de réception ne comptent pas (27/12/2026).
const KINDS_DU_JOUR = ["alerte", "rappel_profil", "question_entretien", "sans_offre"];

async function messageDuJourEnvoye(db: SupabaseClient, userId: string, now: Date, tz: string) {
  const { data } = await db.from("jobradar_whatsapp_events").select("created_at")
    .eq("user_id", userId).eq("direction", "out").eq("status", "sent").in("kind", KINDS_DU_JOUR)
    .gte("created_at", new Date(now.getTime() - DAY_MS).toISOString()).order("created_at", { ascending: false }).limit(5);
  const today = local(now, tz).date;
  return ((data ?? []) as { created_at: string }[]).some((r) => local(new Date(r.created_at), tz).date === today);
}

// Choisit et envoie le message du jour d'un candidat. Retourne ce qui s'est passé.
async function sendDaily(db: SupabaseClient, link: Link, now: Date, force = false): Promise<string> {
  if (!link.wa_phone || link.stopped_at) return "non relié";
  const inbound = link.last_inbound_at ? new Date(link.last_inbound_at) : null;
  if (!inbound || now.getTime() - inbound.getTime() >= WINDOW_MS) {
    await db.from("jobradar_whatsapp_links").update({ next_send_at: null, updated_at: now.toISOString() }).eq("user_id", link.user_id);
    return "fenêtre fermée";
  }
  const profile = await fetchProfile(db, link.user_id);
  const tz = timeZoneFor(profile, link.wa_phone);
  const here = local(now, tz);
  if (!force) {
    if (here.hour < 7 || here.hour >= 20) return "hors horaires";
    if (await messageDuJourEnvoye(db, link.user_id, now, tz)) {
      // Déjà servi aujourd'hui : on garde le rendez-vous du lendemain s'il tient dans la fenêtre.
      const next = nextSendAt(inbound, tz);
      await db.from("jobradar_whatsapp_links").update({ next_send_at: next && next.getTime() > now.getTime() ? next.toISOString() : null }).eq("user_id", link.user_id);
      return "déjà un message aujourd'hui";
    }
  }
  const wa = { user_id: link.user_id, wa_phone: link.wa_phone };
  const done = async (patch: Record<string, unknown>) => {
    await db.from("jobradar_whatsapp_links").update({ next_send_at: null, updated_at: now.toISOString(), ...patch }).eq("user_id", link.user_id);
  };
  const jobs = await matchingJobs(db, link.user_id, profile);
  if (jobs.length) {
    const r = await send(db, wa, "alerte", alertText(profile, jobs), [DEMAIN], jobs.map((j) => j.id));
    if (!r.ok) { await done({}); return `alerte non envoyée (${r.error})`; }
    await recordRun(db, link.user_id, here.date, jobs);
    await done({ last_sent_at: now.toISOString() });
    return `alerte envoyée (${jobs.length} offre(s))`;
  }
  const linkedFor = link.linked_at ? now.getTime() - Date.parse(link.linked_at) : 0;
  const lastAsk = link.last_interview_ask_at ? now.getTime() - Date.parse(link.last_interview_ask_at) : Infinity;
  if (linkedFor >= 14 * DAY_MS && lastAsk >= 30 * DAY_MS) {
    const r = await send(db, wa, "question_entretien", interviewText(profile),
      [{ id: "jr_entretien_oui", title: "Oui" }, { id: "jr_entretien_non", title: "Pas encore" }]);
    if (!r.ok) { await done({}); return `question non envoyée (${r.error})`; }
    await done({ last_sent_at: now.toISOString(), last_interview_ask_at: now.toISOString() });
    return "question sur les entretiens envoyée";
  }
  const lastNudge = link.last_profile_nudge_at ? now.getTime() - Date.parse(link.last_profile_nudge_at) : Infinity;
  if (profileIncomplete(profile) && link.profile_nudges < MAX_NUDGES && lastNudge >= 7 * DAY_MS) {
    const r = await send(db, wa, "rappel_profil", nudgeText(profile), [DEMAIN]);
    if (!r.ok) { await done({}); return `rappel non envoyé (${r.error})`; }
    await done({ last_sent_at: now.toISOString(), last_profile_nudge_at: now.toISOString(), profile_nudges: link.profile_nudges + 1 });
    return "rappel de profil envoyé";
  }
  // La personne a demandé ses offres (elle vient d'écrire ou a touché « Recevoir demain ») et il n'y en a pas :
  // Ama le lui dit, avec le bouton qui garde la conversation ouverte pour le lendemain. Réglage
  // app_settings jobradar_whatsapp.message_sans_offre, éteint tant que Dieudonné n'a pas validé le texte.
  if ((await settings(db)).sansOffre) {
    const r = await send(db, wa, "sans_offre", noOfferText(profile), [DEMAIN]);
    if (!r.ok) { await done({}); return `explication non envoyée (${r.error})`; }
    await done({ last_sent_at: now.toISOString() });
    return "explication sans offre envoyée";
  }
  await done({});
  await logEvent(db, { user_id: link.user_id, wa_phone: link.wa_phone, direction: "out", kind: "rien", status: "skipped" });
  return "aucune offre assez proche : rien envoyé";
}

async function touch(db: SupabaseClient, link: Link, now: Date) {
  const profile = await fetchProfile(db, link.user_id);
  const next = nextSendAt(now, timeZoneFor(profile, link.wa_phone));
  await db.from("jobradar_whatsapp_links").update({
    last_inbound_at: now.toISOString(), next_send_at: next?.toISOString() ?? null, updated_at: now.toISOString(),
  }).eq("user_id", link.user_id);
  return profile;
}

// Le candidat vient d'écrire : la fenêtre gratuite de 24 h est ouverte. S'il n'a pas eu
// son message du jour et qu'il est entre 7 h et 20 h chez lui, Ama envoie les offres tout
// de suite, puis garde le rendez-vous du lendemain dans la même fenêtre.
// JOBRADAR_WA_IMMEDIAT=0 coupe cet envoi immédiat. Retourne true si un message est parti.
async function servirMaintenant(db: SupabaseClient, userId: string, now: Date): Promise<boolean> {
  if (Deno.env.get("JOBRADAR_WA_IMMEDIAT") === "0") return false;
  const { data } = await db.from("jobradar_whatsapp_links").select("*").eq("user_id", userId).maybeSingle();
  const link = data as Link | null;
  if (!link || !link.wa_phone || link.stopped_at) return false;
  const keep = link.next_send_at;
  const out = await sendDaily(db, link, now);
  // sendDaily efface le rendez-vous : on remet celui du lendemain.
  if (keep && Date.parse(keep) > now.getTime()) {
    await db.from("jobradar_whatsapp_links").update({ next_send_at: keep }).eq("user_id", userId);
  }
  await logEvent(db, { user_id: userId, wa_phone: link.wa_phone, direction: "out", kind: "immediat", status: "skipped", error: out.slice(0, 120) });
  // « rien envoyé » ou « non envoyée » ne comptent pas : sans message parti, Ama répond quand même.
  return /^(alerte envoyée|question sur les entretiens envoyée|rappel de profil envoyé|explication sans offre envoyée)/.test(out);
}

// La personne a écrit son code depuis ce WhatsApp, en étant connectée au site : le numéro est à elle. Il devient son
// numéro de connexion, même si elle en avait un autre : faute de frappe à l'inscription, ou ancien numéro perdu qu'un
// inconnu peut recevoir. Un compte ouvert par e-mail ou Google le reçoit comme second moyen (le bouton du site l'annonce).
// Retourne true si le compte est sans e-mail et confirmé avec ce numéro.
async function confirmerNumero(db: SupabaseClient, userId: string, phone: string): Promise<boolean> {
  const { email, phone: actuel } = await identifiants(db, userId);
  if (phone.startsWith(NUMERO_ESSAI)) return !email;
  let confirme = formeComplete(actuel) === formeComplete(phone);
  if (!confirme) {
    const { error } = await db.auth.admin.updateUserById(userId, { phone: formeComplete(phone), phone_confirm: true });
    if (error) console.warn("numéro de connexion non ajouté:", error.code ?? error.status);
    confirme = !error;
  }
  // Preuve gardée : sans elle, un numéro tapé par quelqu'un d'autre ne donne aucun droit sur le compte.
  if (confirme) {
    const { error } = await db.rpc("jobradar_compte_numero_rpc", { p_action: "prouver", p_valeur: `${userId} ${phone}` });
    if (error) throw new Error(`prouver: ${error.code}`);
  }
  return !email && confirme;
}

// « Mot de passe oublié » d'un compte ouvert avec un numéro : le lien ne part qu'au numéro du compte, celui qui écrit.
async function motDePasseOublie(db: SupabaseClient, phone: string) {
  const { data, error } = await db.rpc("jobradar_compte_numero_rpc", { p_action: "demander", p_valeur: phone });
  if (error) throw new Error(`mot de passe: ${error.code}`);
  const r = (data ?? {}) as { issue?: string; jeton?: string; user_id?: string };
  const texte = r.issue === "lien" && r.jeton ? mdpText(r.jeton)
    : r.issue === "inconnu" ? MDP_INCONNU_TEXT
    : r.issue === "limite" ? MDP_LIMITE_TEXT
    : null;
  const qui = { user_id: r.user_id ?? null, wa_phone: phone };
  await logEvent(db, { ...qui, direction: "in", kind: "mot_de_passe", status: "received", answer: r.issue ?? null });
  if (texte) await send(db, qui, "mot_de_passe", texte);
}

// Numéro tout juste relié : bienvenue, puis les offres du jour tant que la fenêtre gratuite est ouverte.
// La liaison est notée d'abord : elle dit à fetchProfile si le nom du compte peut être écrit.
async function accueillir(db: SupabaseClient, link: Link, phone: string, now: Date, origine: "profil" | "email") {
  await logEvent(db, { user_id: link.user_id, wa_phone: phone, direction: "in", kind: "liaison", status: "received", answer: origine });
  const profile = await touch(db, link, now);
  const numero = (await settings(db)).compteNumero && origine === "profil" ? await confirmerNumero(db, link.user_id, phone) : false;
  await send(db, { user_id: link.user_id, wa_phone: phone }, "bienvenue", numero ? welcomeNumeroText(profile) : welcomeText(profile), [DEMAIN]);
  await db.from("jobradar_whatsapp_links").update({ last_sent_at: now.toISOString() }).eq("user_id", link.user_id);
  await servirMaintenant(db, link.user_id, now);
}

async function handleInbound(db: SupabaseClient, msg: { from: string; text: string; id: string }) {
  const now = new Date();
  const phone = digits(msg.from);
  if (!phone) return { handled: false };
  const text = String(msg.text ?? "");
  const button = String(msg.id ?? "");
  const word = text.trim().toLowerCase().replace(/[^a-zàâçéèêëîïôûùüÿ]/g, "");
  const link = await findByPhone(db, phone);

  if (STOP_WORDS.has(word)) {
    if (!link || link.stopped_at) return { handled: Boolean(link) };
    await db.from("jobradar_whatsapp_links").update({ stopped_at: now.toISOString(), next_send_at: null, updated_at: now.toISOString() }).eq("user_id", link.user_id);
    await logEvent(db, { user_id: link.user_id, wa_phone: phone, direction: "in", kind: "stop", status: "received" });
    const sansEmail = (await settings(db)).compteNumero && !(await identifiants(db, link.user_id)).email;
    await send(db, { user_id: link.user_id, wa_phone: phone }, "stop", sansEmail ? STOP_NUMERO_TEXT : STOP_TEXT);
    return { handled: true };
  }

  // Bouton « Mot de passe oublié ? » du site : « JobRadar : je veux un nouveau mot de passe. »
  if (/jobradar/i.test(text) && /mot de passe/i.test(text) && (await settings(db)).compteNumero) {
    await motDePasseOublie(db, phone);
    return { handled: true };
  }

  const code = text.match(CODE_RE)?.[0]?.toUpperCase();
  if (code && estCodeEmail(code)) {
    // Numéro déjà servi : le bouton d'un e-mail ne le change jamais de compte.
    const actif = Boolean(link && !link.stopped_at);
    // Usage unique : la même écriture vérifie le code, sa date et que le compte n'a jamais été relié, puis l'efface.
    const libre = () => db.from("jobradar_whatsapp_links").select("user_id")
      .eq("link_code", code).gt("link_code_expires_at", now.toISOString()).is("wa_phone", null).is("linked_at", null).maybeSingle();
    const { data: cible } = await libre();
    if (!cible && !actif) {
      await logEvent(db, { user_id: null, wa_phone: phone, direction: "in", kind: "code_invalide", status: "received", answer: "email" });
      await send(db, { user_id: null, wa_phone: phone }, "code_invalide", BAD_CODE_TEXT);
      return { handled: true };
    }
    if (cible && actif) {
      await logEvent(db, { user_id: link!.user_id, wa_phone: phone, direction: "in", kind: "deja_relie", status: "received", answer: "email" });
      await send(db, { user_id: link!.user_id, wa_phone: phone }, "deja_relie", DEJA_RELIE_TEXT);
      return { handled: true };
    }
    if (cible) {
      const userId = String((cible as { user_id: string }).user_id);
      // Numéro qui avait dit STOP pour un autre compte : il écrit de nouveau de lui-même, il quitte l'ancien.
      if (link) {
        await db.from("jobradar_whatsapp_links").update({ wa_phone: null, next_send_at: null, updated_at: now.toISOString() }).eq("user_id", link.user_id);
      }
      const { data: relie } = await db.from("jobradar_whatsapp_links").update({
        wa_phone: phone, linked_at: now.toISOString(), stopped_at: null,
        link_code: null, link_code_expires_at: null, updated_at: now.toISOString(),
      }).eq("user_id", userId).eq("link_code", code).is("wa_phone", null).is("linked_at", null).select("*").maybeSingle();
      if (!relie) return { handled: true }; // même message reçu deux fois : le premier a servi
      await accueillir(db, relie as Link, phone, now, "email");
      return { handled: true };
    }
    // Code déjà utilisé, écrit depuis un numéro relié : un message comme un autre, traité plus bas.
  } else if (code) {
    const { data } = await db.from("jobradar_whatsapp_links").select("*").eq("link_code", code).maybeSingle();
    const target = data as Link | null;
    if (!target || !target.link_code_expires_at || Date.parse(target.link_code_expires_at) < now.getTime()) {
      await logEvent(db, { user_id: target?.user_id ?? null, wa_phone: phone, direction: "in", kind: "code_invalide", status: "received" });
      await send(db, { user_id: target?.user_id ?? null, wa_phone: phone }, "code_invalide", BAD_CODE_TEXT);
      return { handled: true };
    }
    // Un numéro ne suit qu'un compte : il quitte l'ancien s'il en change, quelle que soit l'écriture gardée.
    await db.from("jobradar_whatsapp_links").update({ wa_phone: null, next_send_at: null, updated_at: now.toISOString() })
      .in("wa_phone", ecritures(phone)).neq("user_id", target.user_id);
    await db.from("jobradar_whatsapp_links").update({
      wa_phone: phone, linked_at: target.linked_at ?? now.toISOString(), stopped_at: null,
      link_code: null, link_code_expires_at: null, updated_at: now.toISOString(),
    }).eq("user_id", target.user_id);
    await accueillir(db, { ...target, wa_phone: phone, stopped_at: null } as Link, phone, now, "profil");
    return { handled: true };
  }

  if (link && !link.stopped_at) {
    await touch(db, link, now);
    if (button === "jr_demain") {
      await logEvent(db, { user_id: link.user_id, wa_phone: phone, direction: "in", kind: "demain", status: "received" });
      // Rien reçu aujourd'hui : les offres du jour tout de suite; sinon le rendez-vous de demain.
      await servirMaintenant(db, link.user_id, now);
    } else if (button === "jr_entretien_oui" || button === "jr_entretien_non") {
      await logEvent(db, { user_id: link.user_id, wa_phone: phone, direction: "in", kind: "entretien", status: "received",
        answer: button === "jr_entretien_oui" ? "oui" : "non" });
    } else {
      await logEvent(db, { user_id: link.user_id, wa_phone: phone, direction: "in", kind: "texte", status: "received" });
      const servi = await servirMaintenant(db, link.user_id, now);
      const recent = link.last_sent_at && now.getTime() - Date.parse(link.last_sent_at) < 20 * 3600 * 1000;
      if (!servi && !recent) {
        await send(db, { user_id: link.user_id, wa_phone: phone }, "accuse", ACK_TEXT);
        await db.from("jobradar_whatsapp_links").update({ last_sent_at: now.toISOString() }).eq("user_id", link.user_id);
      }
    }
    return { handled: true };
  }
  if (link) return { handled: true }; // a dit STOP : on ne répond plus, il reprend depuis son profil

  const mentionsJobRadar = button.startsWith("jr_") || text.toLowerCase().replace(/\s+/g, "").includes("jobradar");
  if (mentionsJobRadar) {
    const conf = await settings(db);
    await send(db, { user_id: null, wa_phone: phone }, "mode_emploi", !conf.open ? SOON_TEXT : conf.compteNumero ? HOW_TO_NUMERO_TEXT : HOW_TO_TEXT);
    return { handled: true };
  }
  return { handled: false };
}

// Page « Nouveau mot de passe » du site : le lien reçu sur WhatsApp et le mot de passe choisi.
const SITES = new Set([APP_URL, "https://jobradar.go4jobapp.com"]);
function cors(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") ?? "";
  return SITES.has(origin) || /^https:\/\/[a-z0-9-]+--go4job\.netlify\.app$/.test(origin)
    ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", Vary: "Origin" }
    : { Vary: "Origin" };
}

async function nouveauMotDePasse(db: SupabaseClient, raw: string): Promise<[number, Record<string, unknown>]> {
  const action = async (p_action: string, p_valeur: string) => {
    const { data, error } = await db.rpc("jobradar_compte_numero_rpc", { p_action, p_valeur });
    if (error) throw new Error(`${p_action}: ${error.code}`);
    return data as unknown;
  };
  let body: { jeton?: unknown; mot_de_passe?: unknown } = {};
  try { body = JSON.parse(raw || "{}"); } catch { /* corps illisible */ }
  const jeton = String(body.jeton ?? "").toUpperCase();
  const motDePasse = typeof body.mot_de_passe === "string" ? body.mot_de_passe : "";
  if (motDePasse.length < 8 || new TextEncoder().encode(motDePasse).length > 72) return [422, { ok: false, code: "mot_de_passe" }];
  const uid = (await action("utiliser", jeton)) as string | null;
  if (!uid) return [410, { ok: false, code: "lien" }];
  const { data, error } = await db.auth.admin.updateUserById(uid, { password: motDePasse });
  if (error) {
    await action("rendre", jeton);
    console.warn("nouveau mot de passe refusé:", error.code ?? error.status);
    return [422, { ok: false, code: /weak|password/i.test(`${error.code} ${error.message}`) ? "mot_de_passe" : "panne" }];
  }
  await action("fermer_sessions", uid);
  return [200, { ok: true, numero: data.user?.phone ?? null }];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== "POST") return json(405, { ok: false });
  const url = new URL(req.url);
  const route = url.pathname.split("/").filter(Boolean).pop() ?? "";
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const raw = await req.text();

  if (route === "register") {
    let key = "";
    try { key = String(JSON.parse(raw || "{}").key ?? ""); } catch { /* corps illisible */ }
    if (!/^[0-9a-f]{64}$/.test(key) || !(await signatureOk(key, raw, req))) return json(401, { ok: false });
    const row = await bridgeKey(db);
    if (row?.key) return safeEqual(row.key, key) ? json(200, { ok: true }) : json(409, { ok: false });
    if (!row?.registration_open_until || Date.parse(row.registration_open_until) < Date.now()) return json(403, { ok: false });
    const { error } = await db.from("jobradar_bridge_key").update({ key, registered_at: new Date().toISOString(), registration_open_until: null }).eq("id", 1).is("key", null);
    return error ? json(500, { ok: false }) : json(200, { ok: true });
  }

  if (route === "mdp") {
    let out: [number, Record<string, unknown>];
    try { out = await nouveauMotDePasse(db, raw); } catch (e) {
      console.error("nouveau mot de passe:", e instanceof Error ? e.message : e);
      out = [500, { ok: false, code: "panne" }];
    }
    return new Response(JSON.stringify(out[1]), { status: out[0], headers: { "Content-Type": "application/json", ...cors(req) } });
  }

  if (route === "inbound") {
    const key = (await bridgeKey(db))?.key ?? "";
    if (!(await signatureOk(key, raw, req))) return json(401, { ok: false });
    try {
      const msg = JSON.parse(raw || "{}");
      return json(200, await handleInbound(db, { from: String(msg.from ?? ""), text: String(msg.text ?? ""), id: String(msg.id ?? "") }));
    } catch (e) {
      console.error("inbound WhatsApp:", e instanceof Error ? e.message : e);
      return json(200, { handled: false });
    }
  }

  // Essai à blanc : les offres qu'Ama choisirait pour un compte, sans rien envoyer.
  if (route === "essai") {
    if (!cronOk(req)) return json(401, { ok: false });
    let userId = "";
    try { userId = String(JSON.parse(raw || "{}").user_id ?? ""); } catch { /* corps illisible */ }
    if (!userId) return json(400, { ok: false, error: "user_id manquant" });
    const profile = await fetchProfile(db, userId);
    const jobs = await matchingJobs(db, userId, profile);
    return json(200, { ok: true, offres: jobs.map((j) => ({ titre: j.title, employeur: j.company_name, pays: j.country, score: j.score })) });
  }

  if (route === "run" || route === "test") {
    if (!cronOk(req)) return json(401, { ok: false });
    const now = new Date();
    if (route === "test") {
      const body = JSON.parse(raw || "{}");
      if (body.kind === "liaison") {
        const from = String(body.from ?? "");
        if (!from.startsWith(NUMERO_ESSAI)) return json(400, { ok: false, error: "numéro d'essai attendu (000…)" });
        return json(200, await handleInbound(db, { from, text: String(body.text ?? ""), id: "" }));
      }
      const { data } = await db.from("jobradar_whatsapp_links").select("*").eq("user_id", String(body.user_id ?? "")).maybeSingle();
      if (!data) return json(404, { ok: false, error: "compte non relié" });
      const link = data as Link;
      if (body.kind === "bienvenue") {
        const profile = await fetchProfile(db, link.user_id);
        const r = await send(db, { user_id: link.user_id, wa_phone: link.wa_phone! }, "bienvenue", welcomeText(profile), [DEMAIN]);
        return json(200, { ok: r.ok, result: r });
      }
      return json(200, { ok: true, result: await sendDaily(db, link, now, true) });
    }
    const { data } = await db.from("jobradar_whatsapp_links").select("*")
      .not("wa_phone", "is", null).is("stopped_at", null).lte("next_send_at", now.toISOString()).limit(200);
    const results: Record<string, number> = {};
    for (const link of (data ?? []) as Link[]) {
      const out = await sendDaily(db, link, now);
      const label = out.replace(/\s*\(.*\)$/, "");
      results[label] = (results[label] ?? 0) + 1;
    }
    return json(200, { ok: true, checked: (data ?? []).length, results });
  }
  return json(404, { ok: false });
});
