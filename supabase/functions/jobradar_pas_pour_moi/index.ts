// JobRadar : « Pas pour moi » depuis l'e-mail d'alerte (19/12/2026).
//
// Le lien de l'e-mail ouvre la page /jobradar/pas-pour-moi de l'appli, qui
// affiche l'offre et demande de confirmer (avec une raison facultative).
// Cette fonction ne fait que :
//   POST { u, j, t, action: "voir" }                → l'intitulé de l'offre
//   POST { u, j, t, action: "refuser", reason? }    → enregistre le refus
// Le jeton t est la signature HMAC de « pas_pour_moi:u:j » (même secret que
// le lien de désinscription). Un refus sert ensuite au tri des alertes.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const RAISONS = new Set(["metier", "lieu", "niveau", "autre"]);
const ORIGINS = new Set(["https://jobradar.go4jobapp.com", "http://localhost:5173", "http://127.0.0.1:5173"]);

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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  const headers = { ...cors(req.headers.get("origin")), "Content-Type": "application/json" };
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return new Response(JSON.stringify({ ok: false }), { status: 405, headers });
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });

  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { return reply(400, { ok: false, error: "corps illisible" }); }
  const u = String(body.u ?? "").trim();
  const j = String(body.j ?? "").trim();
  const t = String(body.t ?? "").trim();
  if (!UUID.test(u) || !UUID.test(j) || !t) return reply(400, { ok: false, error: "lien incomplet" });
  const secret = (Deno.env.get("CRON_SECRET") ?? "").trim();
  if (!secret || !safeEqual(await sign(secret, `pas_pour_moi:${u}:${j}`), t)) return reply(401, { ok: false, error: "lien invalide" });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: job } = await db.from("jobs").select("id, title, company_name, location, country").eq("id", j).maybeSingle();

  if (body.action === "refuser") {
    const raison = String(body.reason ?? "").trim().toLowerCase();
    const { error } = await db.from("job_feedback").upsert(
      { user_id: u, job_id: j, action: "dismissed", via: "email", reason: RAISONS.has(raison) ? raison : null },
      { onConflict: "user_id,job_id" },
    );
    if (error) {
      console.error("pas pour moi:", error.message);
      return reply(500, { ok: false, error: "enregistrement impossible" });
    }
    return reply(200, { ok: true, enregistre: true });
  }
  return reply(200, {
    ok: true,
    offre: job ? { titre: job.title, employeur: job.company_name, lieu: job.location || job.country } : null,
  });
});
