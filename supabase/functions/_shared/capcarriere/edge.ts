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
 * Verifie la session, le droit d acces et les limites de la formule.
 * Rend l'IA a utiliser, ou une Response d'erreur. Avec adminSeulement
 * (collecte du calendrier), seul un administrateur passe, meme site ouvert.
 */
export async function guard(
  req: Request,
  kind: CcKind,
  opts: { adminSeulement?: boolean } = {},
): Promise<{ llm: CcLlm; userId: string; essai: boolean; rendre: () => Promise<void> } | Response> {
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) return json(503, { error: "AI_NOT_CONFIGURED" });
  const model = Deno.env.get("CAPCARRIERE_AI_MODEL") ?? "gemini-flash-latest";
  const secours = Deno.env.get("CAPCARRIERE_AI_MODEL_SECOURS") ?? "gemini-flash-lite-latest";
  // Supabase arrete une fonction au bout de 150 secondes (offre gratuite) : l'IA doit
  // avoir repondu ou echoue avant, pour que le candidat recoive un message clair.
  const deadline = Date.now() + Number(Deno.env.get("CAPCARRIERE_AI_BUDGET_MS") ?? "125000");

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
  let essai = false;
  let pris: string | null = null;
  if (!ouvert || opts.adminSeulement) {
    const { data: isAdmin } = await userClient.rpc("is_admin_user");
    if (isAdmin !== true) return json(403, { error: "NOT_OPEN_YET" });
  } else {
    // Formule active et limites (par periode de la formule pour dossier et entretien, 10 la semaine, 40 par 30 jours), verifiees en base
    // (docs/capcarriere/migration-quotas-brouillon.sql, pas encore appliquee).
    const { data, error } = await userClient.rpc("capcarriere_take_quota", { p_kind: kind });
    if (error) return json(500, { error: "QUOTA_CHECK_FAILED" });
    if (data === "no_plan") return json(402, { error: "NO_PLAN" });
    if (data === "limit") return json(429, { error: "LIMIT_REACHED" });
    if (data === "refund") return json(409, { error: "REFUND_ASKED" });
    if (data === "essai_fini") return json(402, { error: "TRIAL_USED" });
    // Essai gratuit (sans formule) : une seance d'entretien de 5 questions.
    essai = data === "essai";
    pris = essai ? `essai_${kind}` : kind;
  }
  // Rend la preparation comptee quand l'IA n'a rien produit : un echec ne coute
  // ni l'essai gratuit ni une seance du pack. Seule la fonction peut le faire.
  const rendre = async () => {
    if (!pris) return;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!service) return;
    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await admin.rpc("capcarriere_give_back_quota", { p_user: userId, p_kind: pris });
    if (error) console.error("capcarriere_give_back_quota", error.message);
    pris = null;
  };
  return { llm: geminiLlm(apiKey, model, fetch, [3000, 8000], undefined, { deadline, secours }), userId, essai, rendre };
}

/**
 * Garantie de 7 jours. La base verifie la regle et enregistre la demande ;
 * l'equipe est prevenue par e-mail et rend l'argent elle-meme depuis Paystack.
 */
export async function demanderRemboursement(req: Request): Promise<Response> {
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.toLowerCase().startsWith("bearer ")) return json(401, { error: "AUTH_REQUIRED" });
  const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authHeader } },
  });
  const { data: u } = await client.auth.getUser();
  if (!u?.user) return json(401, { error: "AUTH_REQUIRED" });
  const { data, error } = await client.rpc("capcarriere_demander_remboursement");
  if (error) {
    console.error("capcarriere_demander_remboursement", error.message);
    return json(500, { error: "INTERNAL" });
  }
  const r = (data ?? {}) as { etat?: string; reference?: string; montant?: number; devise?: string };
  if (r.etat === "refuse") return json(409, { error: "REFUND_NOT_POSSIBLE" });
  const cle = Deno.env.get("RESEND_API_KEY")?.trim();
  const from = Deno.env.get("RESEND_FROM")?.trim();
  if (r.etat === "demande" && cle && from) {
    // La demande est deja en base : un e-mail perdu ne la perd pas.
    const texte = `Demande de remboursement du pack Étudier à l'étranger.\nCompte : ${u.user.email ?? u.user.id}\nPaiement : ${r.reference ?? ""}\nMontant : ${r.montant ?? ""} ${r.devise ?? ""}\nLa règle des 7 jours est vérifiée par la base. Le remboursement se fait depuis Paystack.`;
    try {
      const rep = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${cle}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: Deno.env.get("CONTACT_EMAIL")?.trim() || "contact@go4jobapp.com", subject: "CapCarrière · Remboursement demandé", text: texte }),
      });
      if (!rep.ok) console.error("remboursement_email", rep.status);
    } catch (e) {
      console.error("remboursement_email", e);
    }
  }
  return json(200, { etat: "demande" });
}

/** Code d'erreur et statut HTTP pour une erreur levee pendant le travail de l'IA. */
export function errorBody(e: unknown): { status: number; body: { error: string; message?: string } } {
  if (e instanceof CcInputError) return { status: 400, body: { error: "BAD_INPUT", message: e.message } };
  if (e instanceof CcAiError) {
    console.error("capcarriere_ai", e.message);
    return { status: e.code === "AI_RATE_LIMITED" ? 429 : e.code === "AI_BUSY" ? 503 : 502, body: { error: e.code } };
  }
  console.error("capcarriere_unexpected", e);
  return { status: 500, body: { error: "INTERNAL" } };
}

export function handleError(e: unknown): Response {
  const { status, body } = errorBody(e);
  return json(status, body);
}

/**
 * Reponse envoyee tout de suite, puis tenue ouverte pendant que l'IA travaille.
 * Un espace part toutes les 10 secondes : sans cela, Supabase coupe la requete
 * au bout de 150 secondes sans octet envoye, et la preparation du dossier
 * (redaction puis relecture) peut durer plus longtemps.
 * Le JSON final arrive a la fin. Les espaces en tete ne genent pas JSON.parse.
 * Une erreur arrive dans le corps, { error, status }, avec le statut HTTP 200.
 */
export function keepAlive(work: () => Promise<unknown>, onError?: () => Promise<void>): Response {
  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const tick = setInterval(() => {
        try {
          controller.enqueue(enc.encode(" "));
        } catch {
          // flux deja ferme
        }
      }, 10_000);
      let out: unknown;
      try {
        out = await work();
      } catch (e) {
        const { status, body } = errorBody(e);
        out = { ...body, status };
        try {
          await onError?.();
        } catch (err) {
          console.error("capcarriere_on_error", err);
        }
      } finally {
        clearInterval(tick);
      }
      try {
        controller.enqueue(enc.encode(JSON.stringify(out)));
        controller.close();
      } catch {
        // le client est parti
      }
    },
  });
  return new Response(stream, { status: 200, headers: { ...cors, "Content-Type": "application/json" } });
}
