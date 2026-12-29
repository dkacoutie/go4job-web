import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { expediteurJobRadar } from "../_shared/expediteur.ts";
import {
  createClient,
  type SupabaseClient,
} from "https://esm.sh/@supabase/supabase-js@2.45.4";
import {
  baseDiagnostics,
  buildBlocks,
  buildCriteria,
  buildPreheader,
  buildSubject,
  cleanString,
  finalizeDiagnostics,
  isIncompleteProfile,
  normalizeOptions,
  pickHeroJob,
  reasonForCount,
  recordBelowPreviewThresholdJobs,
  selectRelevantJobs,
  type AlertRow,
  type DigestBlock,
  type JobRow,
  type PreviewJobAlertBody,
  type ProfileRow,
  type SelectedJob,
} from "../preview_job_alert_digest/_lib.ts";
import { buildRelevanceOrFilter } from "../preview_job_alert_digest/_lib.ts";
// Prénom : seulement depuis le nom du profil, même règle que les e-mails d'Ama.
import { prenomDepuis } from "../_shared/parcoursAma/messages.ts";
import {
  buildIntents,
  countryColumnValues,
  ajouterVariantes,
  analyserLieu,
  apprendreDesRefus,
  compterMots,
  corrigerAvecTitres,
  duplicateKey,
  exigencesOffre,
  titleKey,
  intentsProches,
  matchJob,
  matchJobIntent,
  ouvrirSiLieu,
  procheAcceptable,
  titleSearchPatterns,
  vocabulaireDesTitres,
} from "../_shared/jobradar/rapprochement.ts";
import { htmlProches, htmlQuestion, type OffreProche, preheaderProches, preheaderQuestion, sujetProches, sujetQuestion, texteProches, texteQuestion } from "../_shared/jobradar/emailProches.ts";
import { rappelsAVenir, rappelsHtml, rappelsTexte } from "../_shared/capcarriere/rappelsCalendrier.ts";

const JOB_SELECT_COLUMNS = `
  id, title, company_name, location, country, remote_type, contract_type, seniority,
  published_at, posted_at, scraped_at, created_at, updated_at, last_seen_at,
  description_text, official_desc, tags, job_skills, required_skills, optional_skills,
  job_family, source_url, apply_url, external_id, is_active, is_expired, job_status
`;

type SendJobAlertDigestV2Body = PreviewJobAlertBody & {
  allow_send?: boolean | null;
  confirm?: string | null;
  date_yyyy_mm_dd?: string | null;
};

type NotificationPrefsRow = {
  digest_enabled?: boolean | null;
  unsubscribed_at?: string | null;
};

type ApplicationRow = {
  job_id?: string | null;
};

type FeedbackRow = {
  job_id?: string | null;
  reason?: string | null;
};

type RecentDigestItemRow = {
  job_id?: string | null;
  title?: string | null;
  company_name?: string | null;
};

type ExistingNotificationLog = {
  id: number | string;
  channel: string;
  status: string;
};

type ResendResult = {
  ok: boolean;
  id: string | null;
  status: number;
  message: string;
};

const CONFIRM_SEND = "SEND_JOB_ALERT_DIGEST_V2";
const NOTIFICATION_CHANNEL = "job_alert_digest_v2";
// Chaine WhatsApp JobRadar (compte Business +225 01 51 67 67 67, creee le 15/12/2026).
const CHAINE_WHATSAPP_URL = "https://whatsapp.com/channel/0029VbEaSYe7NoZu2LgqGO3q";
const CHAINE_TEXTE = "Les meilleures offres du jour arrivent aussi sur la chaîne WhatsApp JobRadar. C'est gratuit.";
const DUPLICATE_CHANNELS = ["email", "email_non_paying_digest", NOTIFICATION_CHANNEL];
const REQUEST_TIMEOUT_MS = 15_000;
const CODE_VERSION = "rapprochement_v10_domaines_20261228";

const RECENT_DIGEST_EXCLUSION_DAYS = 7;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify({ code_version: CODE_VERSION, ...body }), {
    status,
    headers: {
      ...corsHeaders,
      "content-type": "application/json; charset=utf-8",
    },
  });
}

function cleanSecret(value: string | undefined | null): string {
  let v = (value ?? "").trim();
  v = v.replace(/^['"]|['"]$/g, "");
  if (v.toLowerCase().startsWith("bearer ")) v = v.slice(7).trim();
  return v;
}

function isAuthorized(req: Request) {
  const secret = cleanSecret(Deno.env.get("CRON_SECRET"));
  if (!secret) return { ok: false, status: 500, error: "server_misconfigured" };

  const authHeader = req.headers.get("authorization") ?? "";
  const bearer = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const cronHeader = cleanSecret(req.headers.get("x-cron-secret"));

  if (bearer === secret || cronHeader === secret) {
    return { ok: true, status: 200, error: null };
  }

  return { ok: false, status: 401, error: "unauthorized" };
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.trim());
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function digestDateFrom(body: SendJobAlertDigestV2Body) {
  const raw = cleanString(body.date_yyyy_mm_dd);
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : new Date().toISOString().slice(0, 10);
}

function recentExclusionCutoffFrom(digestDate: string, days: number) {
  const base = new Date(`${digestDate}T00:00:00.000Z`);
  if (Number.isNaN(base.getTime())) {
    const fallback = new Date();
    fallback.setUTCDate(fallback.getUTCDate() - days);
    return fallback.toISOString().slice(0, 10);
  }
  base.setUTCDate(base.getUTCDate() - days);
  return base.toISOString().slice(0, 10);
}

function base64Url(bytes: Uint8Array): string {
  const bin = String.fromCharCode(...bytes);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function sign(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return base64Url(new Uint8Array(sig));
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function appUrlFromEnv() {
  return (cleanSecret(Deno.env.get("APP_BASE_URL")) || "https://jobradar.go4jobapp.com").replace(/\/$/, "");
}

function jobUrl(appUrl: string, jobId: string) {
  return `${appUrl}/jobradar/jobs/${encodeURIComponent(jobId)}?source=email_digest_v2`;
}

function buildHtml(params: {
  subject: string;
  preheader: string;
  jobs: SelectedJob[];
  blocks: DigestBlock[];
  appUrl: string;
  unsubscribeUrl: string;
  calendrierHtml?: string;
  pasPourMoi?: Record<string, string>;
}) {
  const primaryUrl = `${params.appUrl}/jobradar/feed?source=email_digest_v2`;
  const editUrl = `${params.appUrl}/jobradar/onboarding?source=email_digest_v2`;
  const rows = params.jobs.slice(0, 5).map((job) => {
    const meta = [job.company_name, job.location || job.country, job.remote_type, job.contract_type]
      .filter(Boolean)
      .join(" · ");
    return `
      <tr>
        <td style="padding:14px 0;border-top:1px solid #e5e7eb;">
          <a href="${jobUrl(params.appUrl, job.id)}" style="font-weight:800;color:#111827;text-decoration:none;">
            ${escapeHtml(job.title || "Offre JobRadar")}
          </a>
          ${meta ? `<div style="margin-top:4px;color:#64748b;font-size:13px;">${escapeHtml(meta)}</div>` : ""}
          ${params.pasPourMoi?.[job.id] ? `<div style="margin-top:6px;font-size:12px;"><a href="${params.pasPourMoi[job.id]}" style="color:#64748b;text-decoration:underline;">Pas pour moi</a></div>` : ""}
        </td>
      </tr>
    `;
  }).join("");
  const blockLabels = params.blocks
    .map((block) => `<li>${escapeHtml(block.title)} (${block.count})</li>`)
    .join("");

  return `
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(params.preheader)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f7fb;padding:24px 0;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:680px;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
            <tr><td style="height:6px;background:#0052cc;font-size:0;line-height:6px;">&nbsp;</td></tr>
            <tr>
              <td style="padding:24px;">
                <div style="font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#64748b;font-weight:800;">JobRadar</div>
                <h1 style="margin:8px 0 8px 0;color:#0f172a;font-size:22px;line-height:1.25;">${escapeHtml(params.subject)}</h1>
                <p style="margin:0;color:#64748b;font-size:14px;line-height:1.5;">${escapeHtml(params.preheader)}</p>
                <p style="margin:18px 0 0 0;">
                  <a href="${primaryUrl}" style="display:inline-block;background:#0052cc;color:#ffffff;text-decoration:none;padding:12px 18px;border-radius:8px;font-weight:800;">Voir mes offres selectionnees</a>
                </p>
              </td>
            </tr>
            <tr><td style="padding:0 24px 8px 24px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table></td></tr>
            ${blockLabels ? `<tr><td style="padding:8px 24px 20px 24px;color:#111827;"><ul style="margin:0;padding-left:18px;">${blockLabels}</ul></td></tr>` : ""}
            ${params.calendrierHtml ?? ""}
            <tr>
              <td style="padding:4px 24px 20px 24px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:12px 14px;background:#ecf7f0;border:1px solid #c9e8d4;border-radius:10px;color:#1f2937;font-size:14px;line-height:1.5;">
                  ${escapeHtml(CHAINE_TEXTE)}<br>
                  <a href="${CHAINE_WHATSAPP_URL}" style="display:inline-block;margin-top:8px;padding:9px 16px;background:#23704c;border-radius:999px;color:#ffffff;font-weight:800;text-decoration:none;">Suivre la chaîne WhatsApp</a>
                </td></tr></table>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 24px;border-top:1px solid #e5e7eb;color:#64748b;font-size:12px;text-align:center;">
                <a href="${editUrl}" style="color:#64748b;text-decoration:underline;">Modifier mes criteres</a> ·
                <a href="${params.unsubscribeUrl}" style="color:#64748b;text-decoration:underline;">Se desinscrire</a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  `;
}

function buildText(params: {
  subject: string;
  preheader: string;
  jobs: SelectedJob[];
  appUrl: string;
  unsubscribeUrl: string;
  calendrierTexte?: string[];
}) {
  const lines = params.jobs.slice(0, 5).flatMap((job) => [
    `- ${job.title || "Offre JobRadar"}${job.company_name ? ` - ${job.company_name}` : ""}`,
    `  ${jobUrl(params.appUrl, job.id)}`,
  ]);

  return [
    "JobRadar",
    params.subject,
    params.preheader,
    "",
    ...lines,
    ...(params.calendrierTexte ?? []),
    "",
    CHAINE_TEXTE,
    `Suivre la chaîne WhatsApp : ${CHAINE_WHATSAPP_URL}`,
    "",
    `Voir mes offres selectionnees: ${params.appUrl}/jobradar/feed?source=email_digest_v2`,
    `Modifier mes criteres: ${params.appUrl}/jobradar/onboarding?source=email_digest_v2`,
    `Se desinscrire: ${params.unsubscribeUrl}`,
  ].join("\n");
}

async function fetchProfile(supabase: SupabaseClient, userId: string) {
  const full = await supabase
    .from("profiles")
    .select("user_id, full_name, headline, location, experience_years, jobradar_onboarding, skills")
    .eq("user_id", userId)
    .maybeSingle<ProfileRow>();

  if (!full.error) return full;

  return await supabase
    .from("profiles")
    .select("user_id, full_name, headline, location, experience_years, skills")
    .eq("user_id", userId)
    .maybeSingle<ProfileRow>();
}

async function findDuplicateLog(supabase: SupabaseClient, email: string, digestDate: string) {
  const { data, error } = await supabase
    .from("notification_logs")
    .select("id, channel, status")
    .eq("to_email", email)
    .eq("digest_date", digestDate)
    .in("channel", DUPLICATE_CHANNELS)
    .eq("status", "sent")
    .limit(1)
    .returns<ExistingNotificationLog[]>();

  if (error) throw new Error(`notification_log_lookup_failed:${error.message}`);
  return data?.[0] ?? null;
}

async function fetchRecentlySentJobIds(
  supabase: SupabaseClient,
  userId: string,
  sinceDigestDate: string,
): Promise<{ data: RecentDigestItemRow[] | null; error: { message: string } | null }> {
  const runsRes = await supabase
    .from("jobradar_digest_runs")
    .select("id")
    .eq("user_id", userId)
    .gte("digest_date", sinceDigestDate);

  if (runsRes.error) return { data: null, error: runsRes.error };

  const runIds = (runsRes.data ?? [])
    .map((row: { id?: string | null }) => row.id)
    .filter((id): id is string => Boolean(id));

  if (runIds.length === 0) return { data: [], error: null };

  return await supabase
    .from("jobradar_digest_items")
    .select("job_id, title, company_name")
    .in("run_id", runIds)
    .returns<RecentDigestItemRow[]>();
}

async function logStatus(
  supabase: SupabaseClient,
  payload: {
    user_id: string;
    to_email: string;
    digest_date: string;
    status: "sent" | "failed";
    provider_id?: string | null;
    error?: string | null;
  },
) {
  const { error } = await supabase.from("notification_logs").upsert({
    user_id: payload.user_id,
    to_email: payload.to_email,
    channel: NOTIFICATION_CHANNEL,
    digest_date: payload.digest_date,
    status: payload.status,
    provider: "resend",
    provider_id: payload.provider_id ?? null,
    error: payload.error ?? null,
  }, { onConflict: "to_email,channel,digest_date" });

  if (error) throw new Error(`notification_log_write_failed:${error.message}`);
}

async function recordDigestRun(
  supabase: SupabaseClient,
  payload: {
    user_id: string;
    digest_date: string;
    channel: string;
    subject: string;
    preheader: string;
    jobs: SelectedJob[];
  },
): Promise<string> {
  const items = payload.jobs.map((job, index) => ({
    job_id: job.id,
    rank: index + 1,
    title: cleanString(job.title) || "Offre JobRadar",
    company_name: cleanString(job.company_name) || null,
    location: cleanString(job.location) || null,
    country: cleanString(job.country) || null,
    score: job.score,
  }));

  const { data, error } = await supabase.rpc("record_job_alert_digest", {
    p_user_id: payload.user_id,
    p_digest_date: payload.digest_date,
    p_channel: payload.channel,
    p_subject: payload.subject,
    p_preheader: payload.preheader,
    p_items: items,
  });

  if (error) throw new Error(`digest_run_record_failed:${error.message}`);
  return String(data);
}

async function sendWithResend(payload: Record<string, unknown>, resendKey: string): Promise<ResendResult> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    let data: Record<string, unknown> = {};
    try {
      data = await resp.json();
    } catch {
      data = {};
    }

    return {
      ok: resp.ok,
      id: typeof data.id === "string" ? data.id : null,
      status: resp.status,
      message: typeof data.message === "string" ? data.message : `resend_status_${resp.status}`,
    };
  } catch (error) {
    return {
      ok: false,
      id: null,
      status: 0,
      message: error instanceof Error ? error.message : "resend_request_failed",
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { ok: false, error: "method_not_allowed" });

  const auth = isAuthorized(req);
  if (!auth.ok) return json(auth.status, { ok: false, error: auth.error });

  let body: SendJobAlertDigestV2Body;
  try {
    body = (await req.json()) as SendJobAlertDigestV2Body;
  } catch {
    return json(400, { ok: false, error: "invalid_json" });
  }

  // Fonction d'essai jobradar_tri_essai : même code, jamais d'envoi.
  const essai = new URL(req.url).pathname.includes("jobradar_tri_essai");
  const dryRun = essai || body.dry_run !== false;
  const mode = dryRun ? "dry_run" : "controlled_send";
  const userId = cleanString(body.user_id);
  const digestDate = digestDateFrom(body);

  if (!userId) return json(400, { ok: false, error: "missing_user_id" });
  if (!isUuid(userId)) return json(400, { ok: false, error: "invalid_user_id" });
  if (!dryRun && (body.allow_send !== true || cleanString(body.confirm) !== CONFIRM_SEND)) {
    return json(400, {
      ok: false,
      dry_run: false,
      mode,
      user_id: userId,
      eligible_to_send: false,
      reason: "real_send_not_confirmed",
      resend_called: false,
      notification_log_written: false,
      diagnostics: {
        required_confirm: CONFIRM_SEND,
        allow_send_required: true,
      },
    });
  }

  const supabaseUrl = cleanSecret(Deno.env.get("SUPABASE_URL"));
  const serviceRoleKey = cleanSecret(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"));
  if (!supabaseUrl || !serviceRoleKey) {
    return json(500, { ok: false, error: "server_misconfigured" });
  }

  const resendKey = cleanSecret(Deno.env.get("RESEND_API_KEY"));
  const resendFrom = expediteurJobRadar(Deno.env.get("RESEND_FROM"));
  const resendReplyTo = cleanSecret(Deno.env.get("RESEND_REPLY_TO"));
  if (!dryRun && (!resendKey || !resendFrom)) {
    return json(500, { ok: false, error: "missing_resend_config" });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });
  const { limit, minJobsPreview, minJobsToSend, minScorePreview, minScoreToSend, maxBlocks } = normalizeOptions(body);
  const diagnostics = baseDiagnostics();
  diagnostics.notes.push("send_job_alert_digest_v2 handles one user per invocation; scheduled batching is orchestrated by private.cron_send_job_alert_digest.");
  diagnostics.notes.push("job_alert_sent_jobs is not used in V1; per-job deduplication remains for V1.1.");

  const recentExclusionCutoff = recentExclusionCutoffFrom(digestDate, RECENT_DIGEST_EXCLUSION_DAYS);

  try {
    const userResult = await supabase.auth.admin.getUserById(userId);
    if (userResult.error) {
      return json(404, { ok: false, error: "user_lookup_failed", message: userResult.error.message });
    }
    const email = normalizeEmail(cleanString(userResult.data.user?.email));
    // Compte ouvert avec un numéro (28/12/2026) : pas d'adresse, donc jamais d'envoi, mais l'essai à blanc sert à choisir
    // ses offres pour WhatsApp (jobradar_whatsapp).
    if (!email && !dryRun) return json(400, { ok: false, error: "user_email_unavailable" });

    const [
      profileRes,
      prefsRes,
      alertsRes,
      applicationsRes,
      feedbackRes,
      recentDigestRes,
      suppressionRes,
      duplicateLog,
      jobsRes,
    ] = await Promise.all([
      fetchProfile(supabase, userId),
      supabase
        .from("notification_prefs")
        .select("digest_enabled, unsubscribed_at")
        .eq("user_id", userId)
        .maybeSingle<NotificationPrefsRow>(),
      supabase
        .from("alerts")
        .select("id, name, keywords, country, countries, search_query, employment_types, work_modes, skills_keywords, excluded_keywords, frequency, channels, is_active")
        .eq("user_id", userId)
        .eq("is_active", true)
        .returns<AlertRow[]>(),
      supabase
        .from("applications")
        .select("job_id")
        .eq("user_id", userId)
        .limit(5000)
        .returns<ApplicationRow[]>(),
      supabase
        .from("job_feedback")
        .select("job_id, reason")
        .eq("user_id", userId)
        .in("action", ["dismissed", "down"])
        .limit(5000)
        .returns<FeedbackRow[]>(),
      dryRun && (body as { ignore_history?: boolean }).ignore_history
        ? Promise.resolve({ data: [] as RecentDigestItemRow[], error: null })
        : fetchRecentlySentJobIds(supabase, userId, recentExclusionCutoff),
      supabase
        .from("email_suppressions")
        .select("reason, source")
        .eq("email_normalized", email)
        .maybeSingle(),
      findDuplicateLog(supabase, email, digestDate),
      supabase
        .from("jobs")
        .select(JOB_SELECT_COLUMNS)
        .eq("is_active", true)
        .or("is_expired.eq.false,is_expired.is.null")
        .in("job_status", ["active", "stale"])
        .order("published_at", { ascending: false, nullsFirst: false })
        .order("posted_at", { ascending: false, nullsFirst: false })
        .order("scraped_at", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false, nullsFirst: false })
        .limit(Math.max(limit * 8, 120))
        .returns<JobRow[]>(),
    ]);

    if (profileRes.error) return json(500, { ok: false, error: "profile_lookup_failed", message: profileRes.error.message });
    if (prefsRes.error) diagnostics.notes.push(`notification_prefs lookup failed: ${prefsRes.error.message}`);
    if (alertsRes.error) return json(500, { ok: false, error: "alerts_lookup_failed", message: alertsRes.error.message });
    if (applicationsRes.error) return json(500, { ok: false, error: "applications_lookup_failed", message: applicationsRes.error.message });
    if (feedbackRes.error) return json(500, { ok: false, error: "feedback_lookup_failed", message: feedbackRes.error.message });
    if (recentDigestRes.error) diagnostics.notes.push(`recent_digest_items_lookup_failed: ${recentDigestRes.error.message}`);
    if (suppressionRes.error) diagnostics.notes.push(`email_suppressions lookup failed: ${suppressionRes.error.message}`);
    if (jobsRes.error) return json(500, { ok: false, error: "jobs_lookup_failed", message: jobsRes.error.message });

    diagnostics.notification_prefs_checked = !prefsRes.error;
    diagnostics.notification_prefs_digest_enabled = prefsRes.data?.digest_enabled ?? null;
    diagnostics.notification_prefs_unsubscribed_at = prefsRes.data?.unsubscribed_at ?? null;
    diagnostics.suppression_checked = !suppressionRes.error;
    diagnostics.suppression_found = suppressionRes.data ? true : false;

    const profile = profileRes.data ?? null;
    const alerts = alertsRes.data ?? [];
    const criteria = buildCriteria(profile, alerts);
    let subject = "";
    let preheader = "";
    let selectedJobs: SelectedJob[] = [];
    let blocks: DigestBlock[] = [];
    let reason = "preview_only";
    // Postes proches (26/12/2026) : seulement si aucune offre exacte.
    let proches: Array<OffreProche & { country: string | null; location: string | null; company_name: string | null }> | null = null;
    let prochesMetier = "";
    let prochesAlerte = "";
    // Question d'Ama (formation) : seulement si aucune offre exacte ni proche, profil
    // vide, et page « Mon parcours » en ligne (page publiée le 26 déc. ; JOBRADAR_QUESTION_AMA=0 la coupe).
    let questionAma = false;
    let relanceEligible = false;

    if (isIncompleteProfile(criteria)) {
      diagnostics.excluded_incomplete_profile = true;
      diagnostics.notes.push("No desired role, keyword, country/zone or exploitable active alert was found.");
      reason = "incomplete_profile";
    } else {
      const savedOrAppliedIds = new Set(
        (applicationsRes.data ?? []).map((row) => cleanString(row.job_id)).filter(Boolean),
      );
      const recentlySentIds = new Set(
        (recentDigestRes.data ?? []).map((row) => cleanString(row.job_id)).filter(Boolean),
      );
      const dismissedIds = new Set([
        ...(feedbackRes.data ?? []).map((row) => cleanString(row.job_id)).filter(Boolean),
        ...recentlySentIds,
      ]);
      diagnostics.notes.push(
        `recent_digest_exclusion: ${recentlySentIds.size} job(s) already sent since ${recentExclusionCutoff} excluded from re-selection (JR-0052, window=${RECENT_DIGEST_EXCLUSION_DAYS}d).`,
      );
      // 19/12/2026 : rapprochement v2. Les offres déjà refusées ou déjà
      // envoyées sont aussi écartées sous leurs copies (même titre, même employeur).
      const intents = buildIntents(profile, alerts);
      // Référentiel des métiers (ESCO, français et anglais) : autres intitulés du même métier.
      const textesMetier = Array.from(new Set(intents.map((i) => i.texteMetier ?? "").filter(Boolean)));
      if (textesMetier.length) {
        const { data: variantes, error: variantesError } = await supabase
          .rpc("jobradar_variantes_metier", { p_metiers: textesMetier });
        if (variantesError) {
          diagnostics.notes.push(`referentiel_metiers_indisponible: ${variantesError.message}`);
        } else {
          const rows = (variantes ?? []) as Array<{ metier: string; libelle: string; source: string }>;
          for (const intent of intents) {
            ajouterVariantes(intent, rows.filter((r) => r.metier === intent.texteMetier));
          }
        }
      }
      const dislikedKeys = new Set<string>(
        (recentDigestRes.data ?? []).filter((row) => row.title).map((row) => duplicateKey(row)),
      );
      const dismissedJobIds = (feedbackRes.data ?? []).map((row) => cleanString(row.job_id)).filter(Boolean);
      if (dismissedJobIds.length) {
        const reasonById = new Map<string, string | null>(
          (feedbackRes.data ?? []).map((row) => [cleanString(row.job_id), cleanString(row.reason) || null]),
        );
        const { data: refused } = await supabase
          .from("jobs")
          .select("id, title, company_name, country, location")
          .in("id", dismissedJobIds.slice(0, 300));
        for (const row of refused ?? []) dislikedKeys.add(duplicateKey(row));
        // « Pas pour moi » : le tri apprend ce que la personne ne veut pas.
        apprendreDesRefus(intents, (refused ?? []).map((row) => ({ ...row, reason: reasonById.get(String(row.id)) ?? null })));
      }
      diagnostics.notes.push(`intentions: ${JSON.stringify(intents.map((i) => ({ metier: i.label, variantes: i.heads.length, domaine: i.qualifiers, pays: i.countries ? Array.from(i.countries) : "tous", contrats: i.contracts ? Array.from(i.contracts) : "tous", niveau: i.level })))}`);
      const patterns = titleSearchPatterns(intents);
      const relevanceFilter = intents.length
        ? (patterns.length ? patterns.map((p) => `title.ilike.*${p.replace(/e/g, "_")}*`).join(",") : null)
        : buildRelevanceOrFilter(criteria);
      const anyWorld = intents.some((i) => !i.countries && !i.remoteOnly);
      const countryValues = anyWorld ? null : Array.from(new Set(intents.flatMap((i) => [
        ...(countryColumnValues(i.countries) ?? []),
        ...(i.allowRemote ? ["REMOTE"] : []),
      ])));
      const candidateJobs: JobRow[] = [...(jobsRes.data ?? [])];
      if (relevanceFilter) {
        const runTargeted = () => {
          let targetedQuery = supabase
            .from("jobs")
            .select(JOB_SELECT_COLUMNS)
            .eq("is_active", true)
            .or("is_expired.eq.false,is_expired.is.null")
            .in("job_status", ["active", "stale"])
            .or(relevanceFilter);
          if (countryValues && countryValues.length) targetedQuery = targetedQuery.in("country", countryValues);
          return targetedQuery
            .order("published_at", { ascending: false, nullsFirst: false })
            .limit(400)
            .returns<JobRow[]>();
        };
        let targetedRes = await runTargeted();
        // Base occupée (plusieurs alertes en même temps) : une seconde tentative, pour
        // qu'une personne ne reçoive jamais une alerte vide par manque de temps.
        if (targetedRes.error && /timeout/i.test(targetedRes.error.message)) {
          await new Promise((r) => setTimeout(r, 1500));
          targetedRes = await runTargeted();
          diagnostics.notes.push("targeted_jobs_retry_after_timeout");
        }

        if (targetedRes.error) {
          diagnostics.notes.push(`targeted_jobs_lookup_failed: ${targetedRes.error.message}`);
        } else {
          const seen = new Set(candidateJobs.map((job) => job.id));
          let added = 0;
          for (const job of targetedRes.data ?? []) {
            if (seen.has(job.id)) continue;
            seen.add(job.id);
            candidateJobs.push(job);
            added += 1;
          }
          diagnostics.notes.push(
            `targeted_pool: +${added} offres pertinentes ajoutees au vivier (${candidateJobs.length} au total)`,
          );
        }
      }

      // 27/12/2026 : métier tapé avec une faute que la liste METIERS ne connaît pas
      // (« Rayonist »). Si aucune offre du vivier ne correspond, on corrige le mot
      // avec les intitulés des offres réelles des mêmes pays, puis on cherche à nouveau.
      // Essai à blanc du 27/12 : 2 corrections justes sur 59 inscrits, aucune fausse. JOBRADAR_FAUTES_TITRES=0 la coupe.
      const sansOffre = intents.filter((i) => !i.ouvert && !candidateJobs.some((j) => matchJobIntent(j, i).ok));
      const fautesActives = Deno.env.get("JOBRADAR_FAUTES_TITRES") !== "0";
      if (sansOffre.length && fautesActives) {
        const monde = sansOffre.some((i) => !i.countries && !i.remoteOnly);
        const pays = monde ? null : Array.from(new Set(sansOffre.flatMap((i) => [
          ...(countryColumnValues(i.countries) ?? []),
          ...(i.allowRemote ? ["REMOTE"] : []),
        ])));
        let qt = supabase.from("jobs").select("title, location")
          .eq("is_active", true).or("is_expired.eq.false,is_expired.is.null").in("job_status", ["active", "stale"]);
        if (pays && pays.length) qt = qt.in("country", pays);
        const { data: titres, error: titresError } = await qt
          .order("published_at", { ascending: false, nullsFirst: false })
          .limit(4000)
          .returns<Array<{ title: string | null; location: string | null }>>();
        if (titresError) {
          diagnostics.notes.push(`fautes_titres_indisponible: ${titresError.message}`);
        } else {
          const rowsT = titres ?? [];
          const lieux = compterMots(rowsT.map((t) => t.location));
          // Un lieu tapé à la place du métier (petite ville) : recherche ouverte dans le pays.
          const lieuxOuverts = ouvrirSiLieu(sansOffre, compterMots(rowsT.map((t) => t.title)), lieux);
          if (lieuxOuverts.length) diagnostics.notes.push(`lieu_pris_pour_metier: ${JSON.stringify(lieuxOuverts)}`);
          const aCorriger = sansOffre.filter((i) => !i.ouvert);
          const corrections = corrigerAvecTitres(aCorriger, vocabulaireDesTitres(rowsT.map((t) => t.title)), 24, lieux);
          diagnostics.notes.push(`fautes_titres: ${JSON.stringify(corrections)}`);
          const motifs = corrections.length ? titleSearchPatterns(aCorriger) : [];
          if (motifs.length) {
            let q2 = supabase.from("jobs").select(JOB_SELECT_COLUMNS)
              .eq("is_active", true).or("is_expired.eq.false,is_expired.is.null").in("job_status", ["active", "stale"])
              .or(motifs.map((m) => `title.ilike.*${m.replace(/e/g, "_")}*`).join(","));
            if (pays && pays.length) q2 = q2.in("country", pays);
            const { data: plus, error: plusError } = await q2
              .order("published_at", { ascending: false, nullsFirst: false })
              .limit(200)
              .returns<JobRow[]>();
            if (plusError) {
              diagnostics.notes.push(`fautes_titres_recherche_echec: ${plusError.message}`);
            } else {
              const seen = new Set(candidateJobs.map((job) => job.id));
              let added = 0;
              for (const job of plus ?? []) {
                if (seen.has(job.id)) continue;
                seen.add(job.id);
                candidateJobs.push(job);
                added += 1;
              }
              diagnostics.notes.push(`fautes_titres_pool: +${added}`);
            }
          }
        }
      }

      // Saisie ouverte (« Tout types ») : les offres récentes des pays choisis,
      // sans filtre de métier, pour que la personne reçoive quand même des offres.
      const ouverts = intents.filter((i) => i.ouvert);
      if (ouverts.length) {
        const ouvertMonde = ouverts.some((i) => !i.countries && !i.remoteOnly);
        const paysOuverts = ouvertMonde ? null : Array.from(new Set(ouverts.flatMap((i) => [
          ...(countryColumnValues(i.countries) ?? []),
          ...(i.allowRemote ? ["REMOTE"] : []),
        ])));
        const runOuvert = () => {
          let q = supabase
            .from("jobs")
            .select(JOB_SELECT_COLUMNS)
            .eq("is_active", true)
            .or("is_expired.eq.false,is_expired.is.null")
            .in("job_status", ["active", "stale"]);
          if (paysOuverts && paysOuverts.length) q = q.in("country", paysOuverts);
          return q
            .order("published_at", { ascending: false, nullsFirst: false })
            .limit(200)
            .returns<JobRow[]>();
        };
        let ouvertRes = await runOuvert();
        if (ouvertRes.error && /timeout/i.test(ouvertRes.error.message)) {
          await new Promise((r) => setTimeout(r, 1500));
          ouvertRes = await runOuvert();
        }
        if (ouvertRes.error) {
          diagnostics.notes.push(`open_pool_lookup_failed: ${ouvertRes.error.message}`);
        } else {
          const seen = new Set(candidateJobs.map((job) => job.id));
          let added = 0;
          for (const job of ouvertRes.data ?? []) {
            if (seen.has(job.id)) continue;
            seen.add(job.id);
            candidateJobs.push(job);
            added += 1;
          }
          diagnostics.notes.push(`open_pool: +${added} offres du pays (saisie ouverte)`);
        }
      }

      selectedJobs = selectRelevantJobs({
        jobs: candidateJobs,
        criteria,
        savedOrAppliedIds,
        dismissedIds,
        limit,
        minScorePreview,
        diagnostics,
        intents,
        dislikedKeys,
      });
      const realSendEligibleJobs = selectedJobs.filter((job) => job.score >= minScoreToSend);
      reason = reasonForCount({
        previewCount: selectedJobs.length,
        sendEligibleCount: realSendEligibleJobs.length,
        minPreview: minJobsPreview,
        minSend: minJobsToSend,
      });
      if (intents.length === 0) {
        selectedJobs = [];
        reason = "metier_non_defini";
      }

      // Aucune offre exacte depuis trois matins : postes proches du métier, au plus
      // une fois tous les 14 jours (accord de Dieudonné du 26/12/2026, tous pays).
      if (selectedJobs.length === 0 && intents.some((i) => !i.ouvert) && Deno.env.get("JOBRADAR_POSTES_PROCHES") !== "0") {
        try {
          const jour = (n: number) => new Date(Date.parse(`${digestDate}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
          const [envoisRecents, prochesRecents, alertesAnciennes] = await Promise.all([
            supabase.from("notification_logs").select("id", { count: "exact", head: true })
              .eq("user_id", userId).eq("channel", NOTIFICATION_CHANNEL).eq("status", "sent").gte("digest_date", jour(2)),
            supabase.from("jobradar_digest_runs").select("id", { count: "exact", head: true })
              .eq("user_id", userId).gte("digest_date", jour(13)).or("subject.ilike.*proche*,subject.ilike.*une question*"),
            supabase.from("alerts").select("id", { count: "exact", head: true })
              .eq("user_id", userId).eq("is_active", true).lte("created_at", `${jour(2)}T23:59:59Z`),
          ]);
          const troisMatins = (envoisRecents.count ?? 1) === 0 && (alertesAnciennes.count ?? 0) > 0;
          const pasRecemment = (prochesRecents.count ?? 1) === 0;
          diagnostics.notes.push(`postes_proches: trois_matins=${troisMatins} pas_depuis_14j=${pasRecemment}`);
          relanceEligible = (troisMatins && pasRecemment) || Boolean(dryRun && (body as { force_proches?: boolean }).force_proches);
          if (relanceEligible) {
            const prochesIntents = intentsProches(intents);
            const motifs = titleSearchPatterns(prochesIntents, 16);
            if (prochesIntents.length && motifs.length) {
              const monde = prochesIntents.some((i) => !i.countries && !i.remoteOnly);
              const pays = monde ? null : Array.from(new Set(prochesIntents.flatMap((i) => [
                ...(countryColumnValues(i.countries) ?? []),
                ...(i.allowRemote ? ["REMOTE"] : []),
              ])));
              let q = supabase.from("jobs").select(JOB_SELECT_COLUMNS)
                .eq("is_active", true).or("is_expired.eq.false,is_expired.is.null").in("job_status", ["active", "stale"])
                .or(motifs.map((m) => `title.ilike.*${m.replace(/e/g, "_")}*`).join(","));
              if (pays && pays.length) q = q.in("country", pays);
              const { data: vivier } = await q.order("published_at", { ascending: false, nullsFirst: false }).limit(300).returns<JobRow[]>();
              const annees = typeof profile?.experience_years === "number" ? profile.experience_years : null;
              const vus = new Set<string>();
              const choisis: NonNullable<typeof proches> = [];
              for (const job of vivier ?? []) {
                if (choisis.length >= 3) break;
                if (dismissedIds.has(job.id) || savedOrAppliedIds.has(job.id)) continue;
                const cle = duplicateKey(job);
                if (dislikedKeys.has(cle) || vus.has(cle)) continue;
                const m = matchJob(job, prochesIntents);
                if (!m.ok || m.score < minScoreToSend) continue;
                const intent = prochesIntents.find((i) => i.label === m.intent);
                if (!intent) continue;
                const ex = exigencesOffre(job);
                if (!procheAcceptable(job, intent, ex, annees)) continue;
                // Même offre publiée par deux sources (employeur dans le titre ou en colonne).
                const employeur = cleanString(job.company_name).toLowerCase();
                const titreBas = cleanString(job.title).toLowerCase();
                if (choisis.some((c) => {
                  const e2 = cleanString(c.company_name).toLowerCase();
                  const t2 = c.title.toLowerCase();
                  return (employeur.length > 3 && t2.includes(employeur)) || (e2.length > 3 && titreBas.includes(e2)) ||
                    (employeur.length > 3 && employeur === e2 && titleKey(c.title) === titleKey(job.title));
                })) continue;
                vus.add(cle);
                choisis.push({
                  id: job.id,
                  title: cleanString(job.title) || "Offre JobRadar",
                  ou: [job.company_name, job.location || job.country, job.contract_type].map((v) => cleanString(v)).filter(Boolean).join(" · "),
                  url: jobUrl(appUrlFromEnv(), job.id),
                  metierAlerte: intent.proche.de,
                  raison: intent.proche.raison,
                  diplome: ex.diplome,
                  experience: ex.experience,
                  limite: ex.limite,
                  country: job.country,
                  location: job.location,
                  company_name: job.company_name,
                });
              }
              if (choisis.length) {
                proches = choisis;
                prochesMetier = choisis[0].metierAlerte;
                prochesAlerte = (prochesIntents.find((i) => i.proche.de === prochesMetier)?.proche.alerte ?? prochesMetier)
                  .split(/[·•|]/)[0].replace(/^alerte\s+/i, "").trim();
                selectedJobs = choisis.map((o) => ({
                  id: o.id, title: o.title, company_name: o.company_name, country: o.country, location: o.location,
                  remote_type: null, contract_type: null, job_family: null, score: minScoreToSend, score_reasons: ["metier_proche"],
                  url_available: true, freshness_ms: 0, relevant_at: null,
                }));
                reason = "preview_only";
              }
              diagnostics.notes.push(`postes_proches: ${choisis.length} offre(s) retenue(s) sur ${vivier?.length ?? 0}`);
            }
          }
        } catch (e) {
          diagnostics.notes.push(`postes_proches_erreur: ${e instanceof Error ? e.message : String(e)}`);
        }
      }

      if (!proches && relanceEligible && selectedJobs.length === 0 && Deno.env.get("JOBRADAR_QUESTION_AMA") !== "0") {
        const parcours = (profile?.jobradar_onboarding && typeof profile.jobradar_onboarding === "object"
          ? (profile.jobradar_onboarding as Record<string, unknown>).parcours
          : null) as Record<string, unknown> | null;
        const profilVide = !(parcours?.formation) && !(Array.isArray(profile?.skills) && profile.skills.length);
        if (profilVide) {
          questionAma = true;
          prochesMetier = String(intents.find((i) => !i.ouvert)?.label ?? "").split(/[·•|]/)[0].replace(/^alerte\s+/i, "").trim();
          const prenom = prenomDepuis(profile?.full_name) || null;
          subject = sujetQuestion(prenom);
          preheader = preheaderQuestion(prochesMetier);
          reason = "preview_only";
          diagnostics.notes.push("question_ama: formation demandée");
        }
      }

      if (questionAma) {
        // rien à sélectionner : l'e-mail pose une question
      } else if (selectedJobs.length < minJobsPreview) {
        recordBelowPreviewThresholdJobs(diagnostics, selectedJobs);
      } else if (proches) {
        const prenom = prenomDepuis(profile?.full_name) || null;
        subject = sujetProches(prenom, prochesMetier, proches.length);
        preheader = preheaderProches(prochesMetier);
      } else {
        const heroJob = pickHeroJob(selectedJobs);
        subject = buildSubject(heroJob, selectedJobs.length);
        preheader = buildPreheader(selectedJobs.length, minJobsToSend);
        // Un lieu tapé à la place du métier (« Abidjan ») : dire ce que contient l'e-mail.
        const lieuSeul = intents.length > 0 && intents.every((i) => i.ouvert)
          ? intents.map((i) => String(i.label ?? "").split(/[·•|]/)[0].trim()).find((l) => l && analyserLieu(l).seul)
          : undefined;
        if (lieuSeul) {
          const n = selectedJobs.length;
          preheader = `${n} nouvelle${n > 1 ? "s" : ""} offre${n > 1 ? "s" : ""} à ${lieuSeul}, tous métiers. Indique ton métier dans ton profil pour un tri plus juste.`;
        }
        blocks = buildBlocks(selectedJobs, criteria, maxBlocks);
      }
    }

    const finalizedDiagnostics = finalizeDiagnostics(
      diagnostics,
      selectedJobs.length >= minJobsPreview ? selectedJobs.length : 0,
    );
    const guardReason =
      prefsRes.data?.digest_enabled === false ? "notification_prefs_disabled" :
      prefsRes.data?.unsubscribed_at ? "notification_prefs_unsubscribed" :
      suppressionRes.data ? "email_suppressed" :
      duplicateLog ? "already_sent_today" :
      reason !== "preview_only" ? reason :
      selectedJobs.length < minJobsPreview && !questionAma ? "not_enough_relevant_jobs" :
      !subject || !preheader ? "missing_subject_or_preheader" :
      null;

    const eligibleToSend = guardReason === null;
    const appUrl = appUrlFromEnv();
    const functionsBase = supabaseUrl.replace(/\/$/, "") + "/functions/v1";
    const unsubToken = await sign(cleanSecret(Deno.env.get("CRON_SECRET")), `unsubscribe:${userId}`);
    const unsubscribeUrl = `${functionsBase}/unsubscribe?uid=${encodeURIComponent(userId)}&t=${encodeURIComponent(unsubToken)}`;
    const responseBase = {
      dry_run: dryRun,
      mode,
      user_id: userId,
      eligible_to_send: eligibleToSend,
      reason: guardReason ?? (dryRun ? "preview_only" : "ready_to_send"),
      subject,
      preheader,
      total_selected_jobs: selectedJobs.length >= minJobsPreview ? selectedJobs.length : 0,
      min_jobs_preview: minJobsPreview,
      min_jobs_to_send: minJobsToSend,
      min_score_preview: minScorePreview,
      min_score_to_send: minScoreToSend,
      resend_called: false,
      notification_log_written: false,
      digest_run_recorded: false,
      digest_run_id: null,
      diagnostics: {
        ...finalizedDiagnostics,
        digest_date: digestDate,
        notification_channel: NOTIFICATION_CHANNEL,
        duplicate_log_checked: true,
        duplicate_log_found: Boolean(duplicateLog),
        job_alert_sent_jobs_status: "not_used_in_v1",
        recent_digest_exclusion_days: RECENT_DIGEST_EXCLUSION_DAYS,
        recent_digest_exclusion_cutoff: recentExclusionCutoff,
      },
    };

    if (dryRun || !eligibleToSend) {
      return json(200, {
        ok: true,
        ...responseBase,
        selected_jobs: dryRun
          ? selectedJobs.map((job) => ({
            id: job.id, title: job.title, company_name: job.company_name, country: job.country,
            location: job.location, contract_type: job.contract_type, score: job.score, reasons: job.score_reasons,
          }))
          : undefined,
        postes_proches: dryRun && proches ? proches : undefined,
        question_ama: dryRun ? questionAma : undefined,
      });
    }

    // Dates limites du calendrier CapCarriere, dans le meme e-mail (aucun envoi en plus).
    // En service depuis l'accord de Dieudonne du 12/12/2026. Pour couper : JOBRADAR_DIGEST_CALENDRIER=0.
    let calendrierHtml = "";
    let calendrierTexte: string[] = [];
    if (Deno.env.get("JOBRADAR_DIGEST_CALENDRIER") !== "0") {
      try {
        const { data: cal } = await supabase
          .from("capcarriere_calendrier")
          .select("intitule, organisme, date_limite, date_habituelle, lien")
          .not("date_limite", "is", null);
        const rappels = rappelsAVenir(cal ?? [], new Date().toISOString().slice(0, 10));
        calendrierHtml = rappelsHtml(rappels);
        calendrierTexte = rappelsTexte(rappels);
      } catch {
        // Le calendrier ne doit jamais bloquer l'alerte.
        calendrierHtml = "";
        calendrierTexte = [];
      }
    }
    // Lien « Pas pour moi » sous chaque offre : il ouvre une page de JobRadar qui demande
    // de confirmer (un robot qui ouvre les liens d'un e-mail ne peut donc rien refuser).
    const pasPourMoi: Record<string, string> = {};
    for (const job of selectedJobs.slice(0, 5)) {
      const t = await sign(cleanSecret(Deno.env.get("CRON_SECRET")), `pas_pour_moi:${userId}:${job.id}`);
      pasPourMoi[job.id] = `${appUrl}/jobradar/pas-pour-moi?u=${encodeURIComponent(userId)}&j=${encodeURIComponent(job.id)}&t=${encodeURIComponent(t)}`;
    }
    const prenomProches = prenomDepuis(profile?.full_name) || null;
    const offresProches = proches ? proches.map((o) => ({ ...o, pasPourMoiUrl: pasPourMoi[o.id] ?? null })) : null;
    const jetonParcours = await sign(cleanSecret(Deno.env.get("CRON_SECRET")), `mon_parcours:${userId}`);
    const lienParcours = `${appUrl}/jobradar/mon-parcours?u=${encodeURIComponent(userId)}&t=${encodeURIComponent(jetonParcours)}`;
    const html = questionAma
      ? htmlQuestion({ prenom: prenomProches, metier: prochesMetier, lienParcours, appUrl, unsubscribeUrl, subject, preheader })
      : offresProches
      ? htmlProches({ prenom: prenomProches, metier: prochesMetier, nomAlerte: prochesAlerte, offres: offresProches, appUrl, unsubscribeUrl, subject, preheader })
      : buildHtml({ subject, preheader, jobs: selectedJobs, blocks, appUrl, unsubscribeUrl, calendrierHtml, pasPourMoi });
    const text = questionAma
      ? texteQuestion({ prenom: prenomProches, metier: prochesMetier, lienParcours, unsubscribeUrl })
      : offresProches
      ? texteProches({ prenom: prenomProches, metier: prochesMetier, nomAlerte: prochesAlerte, offres: offresProches, appUrl, unsubscribeUrl })
      : buildText({ subject, preheader, jobs: selectedJobs, appUrl, unsubscribeUrl, calendrierTexte });
    const resend = await sendWithResend({
      from: resendFrom,
      to: email,
      reply_to: resendReplyTo || undefined,
      subject,
      html,
      text,
      headers: {
        "List-Unsubscribe": `<${unsubscribeUrl}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    }, resendKey);

    if (!resend.ok) {
      await logStatus(supabase, {
        user_id: userId,
        to_email: email,
        digest_date: digestDate,
        status: "failed",
        error: resend.message,
      });
      return json(502, {
        ok: false,
        ...responseBase,
        reason: "resend_failed",
        resend_called: true,
        notification_log_written: true,
        diagnostics: {
          ...responseBase.diagnostics,
          resend_status: resend.status,
          resend_message: resend.message,
        },
      });
    }

    await logStatus(supabase, {
      user_id: userId,
      to_email: email,
      digest_date: digestDate,
      status: "sent",
      provider_id: resend.id,
    });

    let digestRunId: string | null = null;
    let digestRunError: string | null = null;
    try {
      digestRunId = await recordDigestRun(supabase, {
        user_id: userId,
        digest_date: digestDate,
        channel: NOTIFICATION_CHANNEL,
        subject,
        preheader,
        jobs: selectedJobs,
      });
    } catch (error) {
      digestRunError = error instanceof Error ? error.message : "digest_run_record_failed";
    }

    return json(200, {
      ok: true,
      ...responseBase,
      reason: "sent",
      resend_called: true,
      notification_log_written: true,
      digest_run_recorded: digestRunId !== null,
      digest_run_id: digestRunId,
      diagnostics: {
        ...responseBase.diagnostics,
        resend_status: resend.status,
        resend_message_id: resend.id,
        digest_run_error: digestRunError,
      },
    });
  } catch (error) {
    return json(500, {
      ok: false,
      dry_run: dryRun,
      mode,
      user_id: userId,
      eligible_to_send: false,
      reason: "send_job_alert_digest_v2_failed",
      resend_called: false,
      notification_log_written: false,
      message: error instanceof Error ? error.message : "unknown_error",
    });
  }
});
