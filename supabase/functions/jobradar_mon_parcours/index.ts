// JobRadar : « Mon parcours » (question d'Ama, 26/12/2026).
//
// Le lien de l'e-mail ouvre la page /jobradar/mon-parcours de l'appli. Ouvrir la
// page n'enregistre rien : seule une action de la personne (un bouton) écrit.
//   POST { u, t, action: "voir" }                          → question suivante + compétences proposées
//   POST { u, t, action: "repondre", question, valeur }     → enregistre une réponse
//   POST { u, t, action: "confirmer", competence, oui }     → « Oui » ajoute au profil, « Retirer » écarte
//   POST { u, t, action: "effacer" }                        → efface les réponses de ce parcours
// Le jeton t est la signature HMAC de « mon_parcours:u » (même secret que les
// autres liens des e-mails). Il ne donne accès à rien d'autre que ces réponses.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import {
  libelleFormation,
  type Parcours,
  proposer,
  type QuestionId,
  questionSuivante,
  valeurValide,
} from "../_shared/jobradar/monParcours.ts";

const ORIGINS = new Set(["https://jobradar.go4jobapp.com", "http://localhost:5173", "http://127.0.0.1:5173"]);
const QUESTIONS = new Set<QuestionId>(["formation", "dernier_metier", "outils", "langues", "mobilite"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function cors(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && ORIGINS.has(origin) ? origin : "https://jobradar.go4jobapp.com",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function sign(secret: string, message: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return base64Url(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message))));
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function asObj(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {};
}

Deno.serve(async (req) => {
  const headers = { ...cors(req.headers.get("origin")), "Content-Type": "application/json" };
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return new Response(JSON.stringify({ ok: false }), { status: 405, headers });
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });

  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { return reply(400, { ok: false, error: "corps illisible" }); }
  const u = String(body.u ?? "").trim();
  const t = String(body.t ?? "").trim();
  if (!UUID.test(u) || !t) return reply(400, { ok: false, error: "lien incomplet" });
  const secret = (Deno.env.get("CRON_SECRET") ?? "").trim();
  if (!secret || !safeEqual(await sign(secret, `mon_parcours:${u}`), t)) return reply(401, { ok: false, error: "lien invalide" });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const [{ data: profil, error }, { data: alertes }] = await Promise.all([
    db.from("profiles").select("full_name, headline, skills, work_langs, jobradar_onboarding").eq("user_id", u).maybeSingle(),
    db.from("alerts").select("name").eq("user_id", u).eq("is_active", true).order("created_at", { ascending: true }).limit(1),
  ]);
  if (error || !profil) return reply(404, { ok: false, error: "profil introuvable" });

  const onb = asObj(profil.jobradar_onboarding);
  const metier = String(alertes?.[0]?.name ?? asObj(onb.profile).desiredRole ?? "").split(/[·•|]/)[0].replace(/^alerte\s+/i, "").trim();
  const parcours = asObj(onb.parcours) as Parcours;
  const skills: string[] = Array.isArray(profil.skills) ? profil.skills.map(String) : [];
  const langues: string[] = Array.isArray(profil.work_langs) ? profil.work_langs.map(String) : [];
  const prenom = String(profil.full_name ?? "").trim().split(/\s+/)[0] || null;

  const enregistrer = async (p: Parcours, extra: Record<string, unknown> = {}) => {
    const next = { ...onb, parcours: { ...p, mis_a_jour: new Date().toISOString() } };
    const { error: e } = await db.from("profiles").update({ jobradar_onboarding: next, ...extra }).eq("user_id", u);
    return !e;
  };
  const etat = (p: Parcours) => ({
    ok: true,
    prenom,
    metier,
    formation: libelleFormation(p.formation),
    question: questionSuivante(p, metier, langues.length > 0),
    proposees: p.proposees ?? [],
    confirmees: p.confirmees ?? [],
  });

  if (body.action === "repondre") {
    const q = String(body.question ?? "") as QuestionId;
    if (!QUESTIONS.has(q)) return reply(400, { ok: false, error: "question inconnue" });
    const v = valeurValide(q, body.valeur);
    if (v === null) return reply(400, { ok: false, error: "réponse invalide" });
    const p: Parcours = { ...parcours, [q]: v };
    const extra: Record<string, unknown> = {};
    if (q === "langues" && Array.isArray(v)) extra.work_langs = Array.from(new Set([...langues, ...v]));
    if (q === "dernier_metier" && typeof v === "string" && v !== "aucun" && !String(profil.headline ?? "").trim()) extra.headline = v;
    p.proposees = proposer(p, metier, skills);
    if (!await enregistrer(p, extra)) return reply(500, { ok: false, error: "enregistrement impossible" });
    return reply(200, etat(p));
  }

  if (body.action === "confirmer") {
    const c = String(body.competence ?? "").trim();
    if (!c || !(parcours.proposees ?? []).includes(c)) return reply(400, { ok: false, error: "compétence inconnue" });
    const oui = body.oui === true;
    const p: Parcours = {
      ...parcours,
      proposees: (parcours.proposees ?? []).filter((x) => x !== c),
      confirmees: oui ? Array.from(new Set([...(parcours.confirmees ?? []), c])) : parcours.confirmees ?? [],
      refusees: oui ? parcours.refusees ?? [] : Array.from(new Set([...(parcours.refusees ?? []), c])),
    };
    const extra = oui ? { skills: Array.from(new Set([...skills, c])) } : {};
    if (!await enregistrer(p, extra)) return reply(500, { ok: false, error: "enregistrement impossible" });
    return reply(200, etat(p));
  }

  if (body.action === "effacer") {
    // Efface les réponses de ce parcours et retire du profil les compétences confirmées ici.
    const retirer = new Set(parcours.confirmees ?? []);
    const extra = { skills: skills.filter((s) => !retirer.has(s)) };
    if (!await enregistrer({}, extra)) return reply(500, { ok: false, error: "effacement impossible" });
    return reply(200, etat({}));
  }

  return reply(200, etat(parcours));
});
