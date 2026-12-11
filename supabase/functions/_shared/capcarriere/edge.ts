// Partie commune aux fonctions Supabase CapCarriere (Deno seulement).
//
// Tant que CAPCARRIERE_OUVERT ne vaut pas "1", seuls les comptes admin peuvent
// appeler l'outil : c'est le mode d'essai, avant le lancement.
// Rien n'est enregistre en base pendant les essais : le dossier revient au
// site et n'est garde nulle part.
import { createClient } from "npm:@supabase/supabase-js@2";
import { geminiLlm, CcAiError, type CcLlm } from "./gemini.ts";
import { CcInputError } from "./pipeline.ts";

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

export type CcKind = "analyse" | "dossier" | "entretien" | "retour";

/**
 * Verifie la session, le droit d'acces et le quota du jour.
 * Rend l'IA a utiliser, ou une Response d'erreur.
 */
export async function guard(req: Request, kind: CcKind): Promise<{ llm: CcLlm; userId: string } | Response> {
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) return json(503, { error: "AI_NOT_CONFIGURED" });
  const model = Deno.env.get("CAPCARRIERE_AI_MODEL") ?? "gemini-flash-latest";

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.toLowerCase().startsWith("bearer ")) return json(401, { error: "AUTH_REQUIRED" });

  const userClient = createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData } = await userClient.auth.getUser();
  const userId = userData?.user?.id;
  if (!userId) return json(401, { error: "AUTH_REQUIRED" });

  const ouvert = Deno.env.get("CAPCARRIERE_OUVERT") === "1";
  if (!ouvert) {
    const { data: isAdmin } = await userClient.rpc("is_admin_user");
    if (isAdmin !== true) return json(403, { error: "NOT_OPEN_YET" });
  } else {
    // Formule active et limite du jour, verifiees en base
    // (docs/capcarriere/migration-quotas-brouillon.sql, pas encore appliquee).
    const { data, error } = await userClient.rpc("capcarriere_take_quota", { p_kind: kind });
    if (error) return json(500, { error: "QUOTA_CHECK_FAILED" });
    if (data === "no_plan") return json(402, { error: "NO_PLAN" });
    if (data === "limit") return json(429, { error: "DAILY_LIMIT" });
  }
  return { llm: geminiLlm(apiKey, model), userId };
}

export function handleError(e: unknown): Response {
  if (e instanceof CcInputError) return json(400, { error: "BAD_INPUT", message: e.message });
  if (e instanceof CcAiError) {
    console.error("capcarriere_ai", e.message);
    return json(e.code === "AI_RATE_LIMITED" ? 429 : 502, { error: e.code });
  }
  console.error("capcarriere_unexpected", e);
  return json(500, { error: "INTERNAL" });
}
