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
  return data as ReadyApplication;
}

export async function closeApplication(id: string): Promise<ReadyApplication> {
  const { data, error } = await supabase.rpc("jobradar_ready_application_close", { p_id: id });
  if (error) throw error;
  return data as ReadyApplication;
}

/** Lien de téléchargement du CV du candidat, valable 5 minutes. */
export async function getMyCvLink(userId: string): Promise<{ url: string; filename: string | null } | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("cv_file_path, cv_filename")
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data?.cv_file_path) return null;
  const signed = await supabase.storage.from("cvs").createSignedUrl(data.cv_file_path, 300, {
    download: data.cv_filename ?? true,
  });
  if (signed.error || !signed.data?.signedUrl) return null;
  return { url: signed.data.signedUrl, filename: data.cv_filename ?? null };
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
export async function improveApplicationText(id: string): Promise<ReadyApplication | null> {
  try {
    const { data, error } = await supabase.functions.invoke<{ status: string; application?: ReadyApplication }>(
      "jobradar_application_message",
      { body: { id } },
    );
    if (error || !data || data.status !== "ok" || !data.application) return null;
    return data.application;
  } catch {
    return null;
  }
}
