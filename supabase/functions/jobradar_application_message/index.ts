// Message de candidature rédigé par l'IA pour une candidature prête.
//
// NON DÉPLOYÉE. Elle attend l'accord du porteur du projet pour ouvrir un
// compte API Anthropic avec du crédit prépayé. Sans clé ANTHROPIC_API_KEY,
// elle répond 503 AI_NOT_CONFIGURED et le site garde le message rédigé
// par la base (modele-redige-v1).
//
// Règle : JobRadar n'envoie jamais de mail. Cette fonction réécrit seulement
// le texte que le candidat relira et enverra lui-même.

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import Anthropic from "npm:@anthropic-ai/sdk";

const MODEL = Deno.env.get("JOBRADAR_AI_MODEL") ?? "claude-opus-5-5";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

const SYSTEM = `Tu rédiges le corps d'un e-mail de candidature en français, pour un candidat en Côte d'Ivoire.
Règles :
- 120 mots au plus, ton poli et simple, vouvoiement du recruteur.
- Commence par "Madame, Monsieur," et finis par une formule de politesse courte, puis la signature fournie.
- N'invente rien : seulement les faits du profil et de l'offre fournis. Si une information manque, n'en parle pas.
- Dis que le CV est joint.
- Pas de tiret cadratin, pas de liste.
Réponds uniquement avec le texte de l'e-mail.`;

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "METHOD_NOT_ALLOWED" });

  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return json(503, { error: "AI_NOT_CONFIGURED" });

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const authHeader = req.headers.get("Authorization") ?? "";

  const userClient = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
  const { data: userData } = await userClient.auth.getUser();
  const userId = userData?.user?.id;
  if (!userId) return json(401, { error: "AUTH_REQUIRED" });

  let id: string | undefined;
  try {
    ({ id } = await req.json());
  } catch {
    return json(400, { error: "BAD_REQUEST" });
  }
  if (!id) return json(400, { error: "BAD_REQUEST" });

  const admin = createClient(url, service);
  const { data: app } = await admin
    .from("jobradar_ready_applications")
    .select("id, user_id, job_id, job_title, company_name, reference, generation_model")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (!app) return json(404, { error: "NOT_FOUND" });
  if (app.generation_model !== "modele-redige-v1") return json(200, { status: "already_done" });

  const [{ data: job }, { data: prof }] = await Promise.all([
    admin.from("jobs").select("title, company_name, location, description_text, official_desc").eq("id", app.job_id).maybeSingle(),
    admin
      .from("profiles")
      .select("full_name, headline, phone, email, experience_years, years_experience, cv_skills, skills")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);
  if (!job) return json(404, { error: "JOB_NOT_FOUND" });

  const description = String(job.description_text ?? job.official_desc ?? "")
    .replace(/<[^>]+>/g, " ")
    .slice(0, 6000);
  const signature = [prof?.full_name, prof?.phone, prof?.email].filter(Boolean).join("\n");
  const profile = {
    titre: prof?.headline ?? null,
    annees_experience: prof?.experience_years ?? prof?.years_experience ?? null,
    competences: (prof?.cv_skills?.length ? prof.cv_skills : prof?.skills ?? []).slice(0, 15),
  };

  const client = new Anthropic({ apiKey });
  // Repli automatique sur un autre modèle si le premier refuse la demande.
  const msg = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 1200,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low" },
    system: SYSTEM,
    messages: [
      {
        role: "user",
        content:
          `Offre : ${job.title ?? ""} chez ${job.company_name ?? "entreprise non précisée"}` +
          (app.reference ? ` (référence ${app.reference})` : "") +
          `\nTexte de l'offre :\n${description}\n\nProfil du candidat : ${JSON.stringify(profile)}\n\nSignature :\n${signature}`,
      },
    ],
  } as never);

  // deno-lint-ignore no-explicit-any
  const m = msg as any;
  if (m.stop_reason === "refusal") return json(422, { error: "AI_REFUSED" });
  const text = (m.content ?? [])
    .filter((b: { type: string }) => b.type === "text")
    .map((b: { text: string }) => b.text)
    .join("")
    .trim();
  if (!text) return json(502, { error: "AI_EMPTY" });

  const { data: updated, error } = await admin
    .from("jobradar_ready_applications")
    .update({ body: text, generation_model: m.model ?? MODEL, updated_at: new Date().toISOString() })
    .eq("id", app.id)
    .eq("user_id", userId)
    .select("*")
    .single();
  if (error) return json(500, { error: "SAVE_FAILED" });
  return json(200, { status: "ok", application: updated });
});
