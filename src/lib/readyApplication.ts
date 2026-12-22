import { supabase } from "./supabaseClient";

// Candidature prête : JobRadar prépare l'e-mail, le candidat le relit puis
// l'envoie depuis sa propre boîte. JobRadar n'envoie jamais de mail à sa place.

export type ReadyApplication = {
  id: string;
  job_id: string;
  job_title: string | null;
  company_name: string | null;
  recipient_email: string | null;
  recipient_source: "apply_intel" | "description" | null;
  reference: string | null;
  subject: string;
  body: string;
  followup_body: string;
  generation_model: string;
  used_pass: boolean;
  status: "ready" | "sent" | "closed";
  sent_at: string | null;
  followup_due_at: string | null;
  created_at: string;
  match_notes?: MatchNotes | null;
  updated_at?: string;
};

/** Ce que demande l'offre et ce que montre le CV, rempli par l'IA. */
export type MatchNotes = {
  version: number;
  langue: string | null;
  exigences: Array<{ exigence: string; preuve: string | null }>;
  cv_utilise: boolean;
  texte_offre: "base" | "page_origine";
};

export type ReadyQuota = {
  has_pass: boolean;
  free_per_week: number;
  free_left: number;
  next_free_at: string;
  pass_cap: number;
  used_30d: number;
};

export type PrepareResult = {
  status: "existing" | "created" | "quota_reached" | "pass_cap_reached" | "job_not_found";
  application?: ReadyApplication;
  quota?: ReadyQuota;
};

export async function getReadyQuota(): Promise<ReadyQuota> {
  const { data, error } = await supabase.rpc("jobradar_ready_applications_quota");
  if (error) throw error;
  return data as ReadyQuota;
}

export async function getReadyApplicationForJob(jobId: string): Promise<ReadyApplication | null> {
  const { data, error } = await supabase
    .from("jobradar_ready_applications")
    .select("*")
    .eq("job_id", jobId)
    .maybeSingle();
  if (error) throw error;
  return (data as ReadyApplication | null) ?? null;
}

export async function listReadyApplications(): Promise<ReadyApplication[]> {
  const { data, error } = await supabase
    .from("jobradar_ready_applications")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data as ReadyApplication[]) ?? [];
}

export async function prepareApplication(jobId: string): Promise<PrepareResult> {
  const { data, error } = await supabase.rpc("jobradar_prepare_application", { p_job_id: jobId });
  if (error) throw error;
  return data as PrepareResult;
}

export async function markApplicationSent(id: string): Promise<ReadyApplication> {
  const { data, error } = await supabase.rpc("jobradar_ready_application_mark_sent", { p_id: id });
  if (error) throw error;
  const sent = data as ReadyApplication;
  // La candidature passe aussi dans « Envoyées » de Mes candidatures, comme
  // avec « Confirmer que j'ai postulé ».
  try {
    const { data: auth } = await supabase.auth.getUser();
    const uid = auth?.user?.id;
    if (uid && sent?.job_id) {
      await supabase
        .from("applications")
        .upsert(
          { user_id: uid, job_id: sent.job_id, status: "submitted", submitted_at: sent.sent_at ?? new Date().toISOString() },
          { onConflict: "user_id,job_id" },
        );
    }
  } catch {
    /* la candidature prête reste marquée envoyée */
  }
  return sent;
}

export async function closeApplication(id: string): Promise<ReadyApplication> {
  const { data, error } = await supabase.rpc("jobradar_ready_application_close", { p_id: id });
  if (error) throw error;
  return data as ReadyApplication;
}

/** Lien de téléchargement du CV du candidat, valable 5 minutes. */
export type MyCvState = {
  /** Fichier PDF ou Word déposé, que le candidat peut joindre à son e-mail. */
  hasFile: boolean;
  filename: string | null;
  /** CV saisi ou importé comme texte sur JobRadar, sans fichier à joindre. */
  hasTextOnly: boolean;
  /** Nom et téléphone présents : Ama s'en sert pour signer le message. */
  hasSignature: boolean;
};

export async function getMyCvState(userId: string): Promise<MyCvState> {
  const [{ data: prof }, { data: cvRow }] = await Promise.all([
    supabase.from("profiles").select("cv_file_path, cv_filename, full_name, phone").eq("user_id", userId).maybeSingle(),
    supabase.from("user_cvs").select("file_path, file_name").eq("user_id", userId).eq("is_active", true).maybeSingle(),
  ]);
  const profFile = (prof?.cv_file_path as string | null) ?? null;
  const rowFile = (cvRow?.file_path as string | null) ?? null;
  return {
    hasFile: Boolean(profFile || rowFile),
    filename: (prof?.cv_filename as string | null) ?? (cvRow?.file_name as string | null) ?? null,
    hasTextOnly: !profFile && !rowFile && Boolean(cvRow),
    hasSignature: Boolean(String(prof?.full_name ?? "").trim() && String(prof?.phone ?? "").trim()),
  };
}

export async function getMyCvLink(userId: string): Promise<{ url: string; filename: string | null } | null> {
  const { data } = await supabase
    .from("profiles")
    .select("cv_file_path, cv_filename")
    .eq("user_id", userId)
    .maybeSingle();
  let path = (data?.cv_file_path as string | null) ?? null;
  let filename = (data?.cv_filename as string | null) ?? null;
  if (!path) {
    const { data: row } = await supabase
      .from("user_cvs")
      .select("file_path, file_name")
      .eq("user_id", userId)
      .eq("is_active", true)
      .maybeSingle();
    path = (row?.file_path as string | null) ?? null;
    filename = (row?.file_name as string | null) ?? filename;
  }
  if (!path) return null;
  const signed = await supabase.storage.from("cvs").createSignedUrl(path, 300, {
    download: filename ?? true,
  });
  if (signed.error || !signed.data?.signedUrl) return null;
  return { url: signed.data.signedUrl, filename };
}

export const CV_MAX_MB = 8;
export const CV_ALLOWED_EXT = ["pdf", "docx"];

/**
 * Dépose le CV (PDF ou Word) au même endroit que la page Mon CV : le dossier
 * « cvs » du candidat, puis son profil. Renvoie un message d'erreur clair, ou null.
 */
export async function uploadMyCvFile(userId: string, file: File): Promise<string | null> {
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  if (!CV_ALLOWED_EXT.includes(ext)) return "Ce format n'est pas accepté. Choisis un fichier PDF ou Word (.docx).";
  if (file.size > CV_MAX_MB * 1024 * 1024) return `Ce fichier est trop lourd. ${CV_MAX_MB} Mo au plus.`;

  const { data: prof } = await supabase.from("profiles").select("cv_file_path").eq("user_id", userId).maybeSingle();
  const previousPath = (prof?.cv_file_path as string | null) ?? null;
  const path = `${userId}/cv-${Date.now()}.${ext}`;

  const { error: upErr } = await supabase.storage
    .from("cvs")
    .upload(path, file, { upsert: true, contentType: file.type || "application/octet-stream" });
  if (upErr) return "Je n'arrive pas à envoyer ce fichier. Vérifie ta connexion et réessaie.";

  const { error: updErr } = await supabase
    .from("profiles")
    .update({ cv_file_path: path, cv_filename: file.name, cv_updated_at: new Date().toISOString() })
    .eq("user_id", userId);
  if (updErr) {
    await supabase.storage.from("cvs").remove([path]);
    return "Le fichier est parti, mais je n'arrive pas à l'enregistrer sur ton profil. Réessaie dans un instant.";
  }
  if (previousPath && previousPath !== path) await supabase.storage.from("cvs").remove([previousPath]);
  return null;
}

export function mailtoLink(to: string | null, subject: string, body: string): string {
  const params = new URLSearchParams();
  params.set("subject", subject);
  params.set("body", body);
  // URLSearchParams code les espaces en "+", ce que certaines messageries affichent tel quel.
  return `mailto:${to ?? ""}?${params.toString().replace(/\+/g, "%20")}`;
}

export function gmailComposeLink(to: string | null, subject: string, body: string): string {
  const params = new URLSearchParams({ view: "cm", fs: "1", su: subject, body });
  if (to) params.set("to", to);
  return `https://mail.google.com/mail/?${params.toString()}`;
}

/** Offre vérifiée : publiée il y a 45 jours au plus, source connue et canal de candidature trouvé. */
export function isVerifiedOffer(input: {
  publishedAt?: string | null;
  sourceName?: string | null;
  hasApplyChannel: boolean;
}): boolean {
  if (!input.publishedAt || !input.sourceName || !input.hasApplyChannel) return false;
  const t = new Date(input.publishedAt).getTime();
  if (Number.isNaN(t)) return false;
  return Date.now() - t <= 45 * 24 * 3600 * 1000;
}

export function formatDateFr(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
}

/**
 * Demande à l'IA de réécrire le message (Gemini, côté serveur).
 * Renvoie null si l'IA n'est pas branchée ou ne répond pas : le message
 * rédigé par la base reste alors en place.
 */
export async function improveApplicationText(id: string, regenerate = false): Promise<ReadyApplication | null> {
  const startedAt = Date.now();
  const { data: before } = await supabase.from("jobradar_ready_applications").select("updated_at").eq("id", id).maybeSingle();
  const previous = (before?.updated_at as string | undefined) ?? null;
  try {
    const { data, error } = await supabase.functions.invoke<{ status: string; application?: ReadyApplication }>(
      "jobradar_application_message",
      { body: { id, regenerate } },
    );
    if (error || !data) return null;
    if (data.status === "ok" && data.application) return data.application;
    if (data.status !== "pending") return null;
  } catch {
    return null;
  }
  // L'IA travaille en arrière-plan : on relit la candidature jusqu'au nouveau texte (2 minutes au plus).
  while (Date.now() - startedAt < 125000) {
    await new Promise((r) => setTimeout(r, 3000));
    const { data: row } = await supabase.from("jobradar_ready_applications").select("*").eq("id", id).maybeSingle();
    const app = row as (ReadyApplication & { match_notes?: (MatchNotes & { en_cours?: string | null; echec?: string | null }) | null }) | null;
    if (!app) return null;
    const notes = app.match_notes;
    if (notes?.en_cours) continue;
    if (notes?.echec) return null;
    if (app.generation_model !== "modele-redige-v1" && app.updated_at !== previous) return app;
  }
  return null;
}
