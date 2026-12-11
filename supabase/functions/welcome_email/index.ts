import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { prenomDepuis, renderEmail } from "../_shared/parcoursAma/messages.ts";

type WelcomeEmailBody = {
    user_id?: string | null;
    to?: string | null;
    full_name?: string | null;
    account_email?: string | null;
};

function json(status: number, body: Record<string, unknown>) {
    return new Response(JSON.stringify(body), {
          status,
          headers: { "content-type": "application/json; charset=utf-8" },
    });
}

function clean(value: string | null | undefined) {
    return (value ?? "").trim();
}

function cleanSecret(value: string | undefined | null): string {
    let v = (value ?? "").trim();
    v = v.replace(/^['"]|['"]$/g, "");
    if (v.toLowerCase().startsWith("bearer ")) {
          v = v.slice(7).trim();
    }
    return v;
}

function normalizeBaseUrl(value: string) {
    const trimmed = clean(value);
    if (!trimmed) return "";
    return trimmed.endsWith("/") ? trimmed.slice(0, -1) : trimmed;
}

// Bienvenue d'Ama (parcours JobRadar). Texte dans ../_shared/parcoursAma/messages.ts.
function buildWelcomeEmail(body: WelcomeEmailBody) {
  const appBaseUrl = normalizeBaseUrl(
    clean(Deno.env.get("APP_BASE_URL")) || "https://jobradar.go4jobapp.com",
  );
  const r = renderEmail("ama_bienvenue", {
    prenom: prenomDepuis(body.full_name, body.account_email || body.to) || null,
    appUrl: appBaseUrl,
    avatarUrl: `${appBaseUrl}/ama/ama-avatar.png`,
    // E-mail de service : le lien mène aux réglages des notifications.
    unsubscribeUrl: `${appBaseUrl}/profile`,
  });
  return { subject: r.subject, html: r.html, text: r.text };
}

async function updateWelcomeStatus(userId: string, patch: Record<string, unknown>) {
    const supabaseUrl = clean(Deno.env.get("SUPABASE_URL"));
    const serviceKey = clean(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"));
    if (!supabaseUrl || !serviceKey) return;

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
    await admin.from("user_welcome_emails").update(patch).eq("user_id", userId);
}

Deno.serve(async (req) => {
    if (req.method !== "POST") return json(405, { ok: false, error: "method_not_allowed" });

             const cronSecret = cleanSecret(Deno.env.get("CRON_SECRET"));
    if (!cronSecret) return json(500, { ok: false, error: "server_misconfigured" });

             const authHeader = req.headers.get("authorization") || "";
    const bearer = authHeader.toLowerCase().startsWith("bearer ")
      ? authHeader.slice(7).trim()
          : null;
    const cronHeader = (req.headers.get("x-cron-secret") || "").trim();

             if (!((bearer && bearer === cronSecret) || (cronHeader && cronHeader === cronSecret))) {
                   return json(401, { ok: false, error: "unauthorized" });
             }

             let body: WelcomeEmailBody;
    try {
          body = (await req.json()) as WelcomeEmailBody;
    } catch {
          return json(400, { ok: false, error: "invalid_json" });
    }

             const to = clean(body.to);
    if (!to) return json(400, { ok: false, error: "missing_to" });

             const { subject, html, text } = buildWelcomeEmail(body);

             const resendKey = cleanSecret(Deno.env.get("RESEND_API_KEY"));
    const from = cleanSecret(Deno.env.get("RESEND_FROM"));
    const replyTo = cleanSecret(Deno.env.get("RESEND_REPLY_TO"));

             if (!resendKey || !from) {
                   if (body.user_id) {
                           await updateWelcomeStatus(body.user_id, {
                                     status: "failed",
                                     error: "missing_resend_config",
                           });
                   }
                   return json(500, { ok: false, error: "missing_resend_config" });
             }

             const fromAddress = from.includes("<") ? from.slice(from.indexOf("<") + 1, from.indexOf(">")) : from;
             const payload: Record<string, unknown> = {
                   from: `Ama de JobRadar <${fromAddress}>`,
                   to,
                   subject,
                   html,
                   text,
             };

             if (replyTo) payload.reply_to = replyTo;
    payload.tags = [{ name: "tag", value: "welcome" }];

             const resp = await fetch("https://api.resend.com/emails", {
                   method: "POST",
                   headers: {
                           Authorization: `Bearer ${resendKey}`,
                           "Content-Type": "application/json",
                   },
                   body: JSON.stringify(payload),
             });

             let data: any = {};
    try {
          data = await resp.json();
    } catch {
          data = {};
    }

             if (!resp.ok) {
                   if (body.user_id) {
                           await updateWelcomeStatus(body.user_id, {
                                     status: "failed",
                                     error: data?.message || "resend_error",
                           });
                   }
                   return json(500, { ok: false, error: "resend_error" });
             }

             if (body.user_id) {
                   await updateWelcomeStatus(body.user_id, {
                           status: "sent",
                           provider_id: data?.id || null,
                           sent_at: new Date().toISOString(),
                   });
             }

             return json(200, { ok: true, id: data?.id || null });
});
