// Message de candidature réécrit par l'IA (Google Gemini, formule gratuite)
// pour une candidature prête.
//
// Sans secret GEMINI_API_KEY, la fonction répond 503 AI_NOT_CONFIGURED et le
// site garde le message rédigé par la base (modele-redige-v1).
//
// Règles :
// - JobRadar n'envoie jamais de mail. Cette fonction réécrit seulement le texte
//   que le candidat relira et enverra lui-même.
// - Sur la formule gratuite, Google peut lire les textes reçus. On n'envoie donc
//   ni nom, ni téléphone, ni e-mail du candidat : la signature est ajoutée ici,
//   après la réponse de l'IA.

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const MODEL = Deno.env.get("JOBRADAR_AI_MODEL") ?? "gemini-flash-latest";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

const SYSTEM = `Tu rédiges le corps d'un e-mail de candidature pour une personne qui répond à l'offre fournie, où qu'elle vive.
Écris dans la langue de l'offre : en français si l'offre est en français, en anglais si elle est en anglais. Dans le doute, écris en français.
Règles :
- 120 mots au plus, ton poli et simple, vouvoiement du recruteur.
- Commence par "Madame, Monsieur," (en anglais : "Dear Hiring Manager,") et finis par une formule de politesse courte. N'écris ni nom ni signature : elle sera ajoutée après.
- N'invente rien : seulement les faits du profil et de l'offre fournis. Si une information manque, n'en parle pas.
- Dis que le CV est joint.
- Tu ne connais pas le genre du candidat : n'accorde aucun adjectif ni participe au masculin ou au féminin quand il parle de lui (évite "Forte de", "motivé", "diplômée"; écris par exemple "J'ai une expérience en...", "J'ai envie de...").
- Pas de tiret cadratin, pas de liste, pas de mise en forme.
Réponds uniquement avec le texte de l'e-mail.`;

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "METHOD_NOT_ALLOWED" });

  const apiKey = Deno.env.get("GEMINI_API_KEY");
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
    .select("id, user_id, job_id, reference, generation_model")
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
    .replace(/\s+/g, " ")
    .slice(0, 6000);
  const signature = [prof?.full_name, prof?.phone, prof?.email]
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .filter(Boolean)
    .join("\n");
  const profile = {
    titre: prof?.headline ?? null,
    annees_experience: prof?.experience_years ?? prof?.years_experience ?? null,
    competences: (prof?.cv_skills?.length ? prof.cv_skills : prof?.skills ?? []).slice(0, 15),
  };

  const prompt =
    `Offre : ${job.title ?? ""} chez ${job.company_name ?? "entreprise non précisée"}` +
    (app.reference ? ` (référence ${app.reference})` : "") +
    `\nTexte de l'offre :\n${description}\n\nProfil du candidat : ${JSON.stringify(profile)}`;

  let res: Response;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.6, maxOutputTokens: 2048 },
      }),
    });
  } catch {
    return json(502, { error: "AI_UNREACHABLE" });
  }
  if (res.status === 429) return json(429, { error: "AI_RATE_LIMITED" });
  if (!res.ok) {
    console.error("gemini_error", res.status, (await res.text()).slice(0, 500));
    return json(502, { error: "AI_ERROR" });
  }

  // deno-lint-ignore no-explicit-any
  const data: any = await res.json();
  const cand = data?.candidates?.[0];
  if (!cand || cand.finishReason === "SAFETY" || cand.finishReason === "PROHIBITED_CONTENT") {
    return json(422, { error: "AI_REFUSED" });
  }
  const text = (cand.content?.parts ?? [])
    // deno-lint-ignore no-explicit-any
    .filter((p: any) => typeof p.text === "string" && !p.thought)
    // deno-lint-ignore no-explicit-any
    .map((p: any) => p.text)
    .join("")
    .replace(/—/g, ",")
    .trim();
  if (text.length < 40) return json(502, { error: "AI_EMPTY" });

  const finalBody = signature ? `${text}\n\n${signature}` : text;

  const { data: updated, error } = await admin
    .from("jobradar_ready_applications")
    .update({ body: finalBody, generation_model: `gemini:${MODEL}`, updated_at: new Date().toISOString() })
    .eq("id", app.id)
    .eq("user_id", userId)
    .select("*")
    .single();
  if (error) return json(500, { error: "SAVE_FAILED" });
  return json(200, { status: "ok", application: updated });
});
