// JobRadar : liste « Pour toi » de l'appli (19/12/2026).
//
// Même tri que l'alerte e-mail et WhatsApp : la fonction vérifie la personne
// connectée, puis demande à send_job_alert_digest_v2 un essai à blanc pour elle
// (rien n'est envoyé). Une seule règle de tri pour tous les canaux.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const ORIGINS = new Set(["https://jobradar.go4jobapp.com", "http://localhost:5173", "http://127.0.0.1:5173"]);

function cors(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && ORIGINS.has(origin) ? origin : "https://jobradar.go4jobapp.com",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

Deno.serve(async (req) => {
  const headers = { ...cors(req.headers.get("origin")), "Content-Type": "application/json" };
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
  if (req.method !== "POST") return reply(405, { ok: false });

  const url = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return reply(401, { ok: false, error: "non connecté" });
  const admin = createClient(url, service, { auth: { persistSession: false } });
  const { data: who, error: whoErr } = await admin.auth.getUser(token);
  if (whoErr || !who?.user?.id) return reply(401, { ok: false, error: "non connecté" });

  try {
    const resp = await fetch(`${url}/functions/v1/send_job_alert_digest_v2`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${service}`,
        "x-cron-secret": (Deno.env.get("CRON_SECRET") ?? "").trim(),
      },
      body: JSON.stringify({ user_id: who.user.id, dry_run: true, ignore_history: true, limit: 40 }),
      signal: AbortSignal.timeout(40000),
    });
    const out = await resp.json().catch(() => ({}));
    if (!resp.ok) return reply(502, { ok: false, error: "tri indisponible" });
    const offres = (Array.isArray(out?.selected_jobs) ? out.selected_jobs : [])
      .map((j: { id: string; score: number; reasons?: string[] }) => ({ id: j.id, score: j.score, raisons: j.reasons ?? [] }));
    return reply(200, { ok: true, metier_defini: out?.reason !== "metier_non_defini", offres });
  } catch (_e) {
    return reply(504, { ok: false, error: "tri indisponible" });
  }
});
