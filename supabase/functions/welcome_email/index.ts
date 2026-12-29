import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { expediteurJobRadar } from "../_shared/expediteur.ts";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

// E-mail de bienvenue JobRadar.
// Deux usages :
//  - appel unitaire par le déclencheur d'inscription (user_id, to, full_name, account_email) ;
//  - rattrapage par lots (action "lot") pour les inscrits restés sans e-mail.
// La fonction est déployée sans vérification JWT : l'accès est contrôlé ici par CRON_SECRET.

type WelcomeEmailBody = {
  action?: string | null;
  limite?: number | null;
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
  if (v.toLowerCase().startsWith("bearer ")) v = v.slice(7).trim();
  return v;
}

function escapeHtml(input: string) {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function pickFirstName(...candidates: Array<string | null | undefined>) {
  for (const candidate of candidates) {
    const trimmed = clean(candidate);
    if (!trimmed) continue;
    // Une adresse e-mail ne donne pas un prénom fiable.
    if (trimmed.includes("@")) continue;
    return trimmed.split(/\s+/)[0];
  }
  return "";
}

function formatFirstName(value: string) {
  const trimmed = clean(value);
  if (!trimmed) return "";
  const lower = trimmed.toLocaleLowerCase("fr-FR");
  return lower.charAt(0).toLocaleUpperCase("fr-FR") + lower.slice(1);
}

function normalizeBaseUrl(value: string) {
  const trimmed = clean(value);
  if (!trimmed) return "";
  return trimmed.endsWith("/") ? trimmed.slice(0, -1) : trimmed;
}

const EMAIL_OK = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function buildWelcomeEmail(fullName: string, accountEmail: string) {
  const appBaseUrl = normalizeBaseUrl(
    clean(Deno.env.get("APP_BASE_URL")) || "https://jobradar.go4jobapp.com",
  );
  const supportEmail = clean(Deno.env.get("CONTACT_EMAIL")) || "contact@go4jobapp.com";

  const primaryUrl = `${appBaseUrl}/jobradar/feed`;
  const secondaryUrl = `${appBaseUrl}/jobradar/profile`;

  const firstName = formatFirstName(pickFirstName(fullName));
  const greeting = firstName ? `Bonjour ${escapeHtml(firstName)},` : "Bonjour,";

  const subject = "Bienvenue sur JobRadar";
  const html = `
<div style="font-family:Arial,sans-serif;background:#f5f7fb;padding:24px;color:#0b1420;">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:14px;border:1px solid #e6ebf2;padding:24px;">
    <div style="font-size:12px;letter-spacing:2px;font-weight:700;color:#0b5ed7;">JOBRADAR</div>
    <h1 style="margin:12px 0 8px;font-size:22px;line-height:1.3;">Bienvenue sur JobRadar</h1>
    <p style="margin:0 0 12px;font-size:15px;line-height:1.7;">${greeting}</p>
    <p style="margin:0 0 12px;font-size:15px;line-height:1.7;">
      Ton compte JobRadar est prêt. JobRadar t'aide à découvrir des offres d'emploi adaptées à ton profil
      et à suivre tes candidatures au même endroit.
    </p>
    <p style="margin:0 0 18px;font-size:14.5px;line-height:1.7;color:#4b5563;">
      Complète ton profil pour que les offres proposées te correspondent mieux.
    </p>
    <div style="margin-bottom:10px;">
      <a href="${primaryUrl}" style="display:inline-block;background:#0b5ed7;color:#ffffff;text-decoration:none;padding:12px 18px;border-radius:10px;font-weight:700;">Voir mes offres</a>
    </div>
    <div style="margin-bottom:18px;">
      <a href="${secondaryUrl}" style="color:#0b5ed7;text-decoration:none;font-size:14px;">Compléter mon profil</a>
    </div>
    <div style="font-size:13px;color:#5b6877;line-height:1.6;border-top:1px solid #eef2f8;padding-top:16px;">
      <div><strong>Compte :</strong> ${escapeHtml(accountEmail || "-")}</div>
      <div style="margin-top:10px;">Besoin d'aide ? Écris-nous à ${escapeHtml(supportEmail)}.</div>
      <div style="margin-top:12px;">L'équipe JobRadar</div>
    </div>
  </div>
</div>`;

  const text = [
    "Bienvenue sur JobRadar",
    "",
    firstName ? `Bonjour ${firstName},` : "Bonjour,",
    "",
    "Ton compte JobRadar est prêt. JobRadar t'aide à découvrir des offres d'emploi adaptées à ton profil et à suivre tes candidatures au même endroit.",
    "Complète ton profil pour que les offres proposées te correspondent mieux.",
    "",
    "Voir mes offres : " + primaryUrl,
    "Compléter mon profil : " + secondaryUrl,
    "",
    "Compte : " + (accountEmail || "-"),
    "Besoin d'aide ? Écris-nous à " + supportEmail + ".",
    "",
    "L'équipe JobRadar",
  ].join("\n");

  return { subject, html, text };
}

function adminClient(): SupabaseClient | null {
  const supabaseUrl = clean(Deno.env.get("SUPABASE_URL"));
  const serviceKey = clean(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"));
  if (!supabaseUrl || !serviceKey) return null;
  return createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
}

async function estExclu(admin: SupabaseClient, userId: string, email: string) {
  const norm = email.toLowerCase();
  const { data: sup } = await admin
    .from("email_suppressions")
    .select("id")
    .or(`email_normalized.eq.${norm},user_id.eq.${userId}`)
    .limit(1);
  if (sup && sup.length) return "suppression";
  const { data: tok } = await admin
    .from("email_unsubscribe_tokens")
    .select("id")
    .eq("user_id", userId)
    .not("used_at", "is", null)
    .limit(1);
  if (tok && tok.length) return "desinscrit";
  const { data: np } = await admin
    .from("notification_prefs")
    .select("user_id")
    .eq("user_id", userId)
    .not("unsubscribed_at", "is", null)
    .limit(1);
  if (np && np.length) return "desinscrit";
  return null;
}

type Resultat = { statut: "sent" | "failed" | "skipped" | "deja_traite"; erreur?: string };

// Réserve la ligne (requested -> sending) puis envoie. Une ligne déjà réservée ou envoyée n'est jamais renvoyée.
async function envoyerUn(
  admin: SupabaseClient,
  userId: string,
  fullName: string,
): Promise<Resultat> {
  const { data: pris } = await admin
    .from("user_welcome_emails")
    .update({ status: "sending", updated_at: new Date().toISOString() })
    .eq("user_id", userId)
    .in("status", ["requested", "queued"])
    .select("email")
    .maybeSingle();
  if (!pris) return { statut: "deja_traite" };

  const email = clean(pris.email);
  const maj = (patch: Record<string, unknown>) =>
    admin.from("user_welcome_emails").update({ ...patch, updated_at: new Date().toISOString() }).eq("user_id", userId);

  if (!EMAIL_OK.test(email)) {
    await maj({ status: "skipped", error: "adresse_invalide" });
    return { statut: "skipped", erreur: "adresse_invalide" };
  }
  const exclu = await estExclu(admin, userId, email);
  if (exclu) {
    await maj({ status: "skipped", error: exclu });
    return { statut: "skipped", erreur: exclu };
  }

  const resendKey = cleanSecret(Deno.env.get("RESEND_API_KEY"));
  const from = expediteurJobRadar(Deno.env.get("RESEND_FROM"));
  const replyTo = cleanSecret(Deno.env.get("RESEND_REPLY_TO"));
  if (!resendKey || !from) {
    await maj({ status: "requested", error: "missing_resend_config" });
    return { statut: "failed", erreur: "missing_resend_config" };
  }

  const { subject, html, text } = buildWelcomeEmail(fullName, email);
  const payload: Record<string, unknown> = {
    from,
    to: email,
    subject,
    html,
    text,
    tags: [{ name: "tag", value: "welcome" }],
  };
  if (replyTo) payload.reply_to = replyTo;

  const resp = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `welcome-${userId}`,
    },
    body: JSON.stringify(payload),
  });
  // deno-lint-ignore no-explicit-any
  let data: any = {};
  try {
    data = await resp.json();
  } catch {
    data = {};
  }

  if (!resp.ok) {
    // Limite de débit : on remet la ligne en attente pour le prochain lot.
    if (resp.status === 429) {
      await maj({ status: "requested", error: "rate_limited" });
      return { statut: "failed", erreur: "rate_limited" };
    }
    await maj({ status: "failed", error: String(data?.message || "resend_error").slice(0, 300) });
    return { statut: "failed", erreur: "resend_error" };
  }

  await maj({ status: "sent", provider_id: data?.id || null, sent_at: new Date().toISOString(), error: null });
  return { statut: "sent" };
}

async function nomComplet(admin: SupabaseClient, userId: string) {
  const { data } = await admin.auth.admin.getUserById(userId);
  const meta = (data?.user?.user_metadata ?? {}) as Record<string, unknown>;
  return clean(String(meta.full_name ?? meta.name ?? meta.prenom ?? ""));
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { ok: false, error: "method_not_allowed" });

  const cronSecret = cleanSecret(Deno.env.get("CRON_SECRET"));
  if (!cronSecret) return json(500, { ok: false, error: "server_misconfigured" });

  const authHeader = req.headers.get("authorization") || "";
  const bearer = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : null;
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

  const admin = adminClient();
  if (!admin) return json(500, { ok: false, error: "server_misconfigured" });

  if (body.action === "lot") {
    const limite = Math.min(Math.max(Number(body.limite) || 10, 1), 25);
    // Les nouveaux inscrits (14 derniers jours) passent d'abord, l'ancien stock ensuite.
    const depuis = new Date(Date.now() - 14 * 24 * 3600 * 1000).toISOString();
    const { data: recents, error } = await admin
      .from("user_welcome_emails")
      .select("user_id")
      .eq("status", "requested")
      .gte("created_at", depuis)
      .order("created_at", { ascending: true })
      .limit(limite);
    if (error) return json(500, { ok: false, error: "lecture_impossible" });

    let lignes: Array<{ user_id: string }> = recents ?? [];
    if (lignes.length < limite) {
      const { data: anciens, error: e2 } = await admin
        .from("user_welcome_emails")
        .select("user_id")
        .eq("status", "requested")
        .lt("created_at", depuis)
        .order("created_at", { ascending: true })
        .limit(limite - lignes.length);
      if (e2) return json(500, { ok: false, error: "lecture_impossible" });
      lignes = lignes.concat(anciens ?? []);
    }

    const bilan: Record<string, number> = { sent: 0, failed: 0, skipped: 0, deja_traite: 0 };
    for (const l of lignes) {
      const nom = await nomComplet(admin, l.user_id);
      const r = await envoyerUn(admin, l.user_id, nom);
      bilan[r.statut] = (bilan[r.statut] ?? 0) + 1;
      if (r.erreur === "rate_limited") break;
      await pause(700);
    }
    const { count } = await admin
      .from("user_welcome_emails")
      .select("user_id", { count: "exact", head: true })
      .eq("status", "requested");
    return json(200, { ok: true, bilan, restants: count ?? null });
  }

  const userId = clean(body.user_id);
  if (!userId) return json(400, { ok: false, error: "missing_user_id" });
  const r = await envoyerUn(admin, userId, clean(body.full_name));
  return json(r.statut === "failed" ? 500 : 200, { ok: r.statut !== "failed", ...r });
});
