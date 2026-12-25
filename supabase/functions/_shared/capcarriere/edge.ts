// Partie commune aux fonctions Supabase CapCarriere (Deno seulement).
//
// Tant que CAPCARRIERE_OUVERT ne vaut pas "1", seuls les comptes admin peuvent
// appeler l'outil : c'est le mode d'essai, avant le lancement.
// Rien n'est enregistre en base pendant les essais : le dossier revient au
// site et n'est garde nulle part.
import { createClient } from "npm:@supabase/supabase-js@2";
import { geminiLlm, CcAiError, type CcLlm } from "./gemini.ts";
import { openaiLlm, type CcMesure } from "./openai.ts";
import { CcInputError } from "./pipeline.ts";
import { etatCredit, type Usage } from "./credit.ts";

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
 * Avec essaiInterne (page /essai-ia), de meme, et rien n'est decompte.
 */
export async function guard(
  req: Request,
  kind: CcKind,
  opts: { adminSeulement?: boolean; essaiInterne?: boolean } = {},
): Promise<{ llm: CcLlm; userId: string; essai: boolean; rendre: () => Promise<void>; mesures: CcMesure[]; admin: boolean } | Response> {
  const ouvert = Deno.env.get("CAPCARRIERE_OUVERT") === "1";
  // Les dossiers passent par OpenAI. La collecte du calendrier (pages publiques,
  // administrateur) reste sur Gemini gratuit pour ne pas user le credit paye.
  const cleOpenai = opts.adminSeulement ? "" : (Deno.env.get("CAPCARRIERE_OPENAI_API_KEY") ?? "").trim();
  const apiKey = Deno.env.get("GEMINI_API_KEY") ?? "";
  // Jamais de dossier de client sur la cle Google gratuite : sans OpenAI, le site ouvert s'arrete proprement.
  if (!cleOpenai && (!apiKey || (ouvert && !opts.adminSeulement))) return json(503, { error: "AI_NOT_CONFIGURED" });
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

  let essai = false;
  let pris: string | null = null;
  const reserve = !ouvert || opts.adminSeulement === true || opts.essaiInterne === true;
  if (reserve) {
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
  const mesures: CcMesure[] = [];
  const llm = cleOpenai
    ? openaiLlm(cleOpenai, Deno.env.get("CAPCARRIERE_OPENAI_MODEL") ?? "gpt-6-luna", {
        deadline,
        effort: Deno.env.get("CAPCARRIERE_OPENAI_EFFORT") ?? "low",
        effortPar: Deno.env.get("CAPCARRIERE_OPENAI_EFFORT") ? undefined : { preparer: "medium", relire: "medium", projet: "medium" },
        mesurer: (m) => {
          mesures.push(m);
          // Quantites et cout seulement : ni texte, ni compte.
          console.log("capcarriere_cout", JSON.stringify(m));
        },
      })
    : geminiLlm(apiKey, model, fetch, [3000, 8000], undefined, { deadline, secours });
  return { llm, userId, essai, rendre, mesures, admin: reserve };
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

/** Laisse finir un travail apres la reponse (Supabase arrete sinon la fonction). */
function apres(p: Promise<unknown>) {
  const rt = (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime;
  if (rt) rt.waitUntil(p);
  else void p;
}
const jour = () => new Date().toISOString().slice(0, 10);

/**
 * E-mail a l'equipe, un seul par sujet et par jour : Resend ignore un second
 * envoi qui porte la meme cle (Idempotency-Key, 24 heures).
 */
async function prevenir(sujet: "credit-fini" | "credit-bas" | "ia-muette", titre: string, texte: string): Promise<void> {
  const cle = Deno.env.get("RESEND_API_KEY")?.trim();
  const from = Deno.env.get("RESEND_FROM")?.trim();
  if (!cle || !from) return;
  try {
    const rep = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${cle}`, "Content-Type": "application/json", "Idempotency-Key": `capcarriere-${sujet}-${jour()}` },
      body: JSON.stringify({ from, to: Deno.env.get("CONTACT_EMAIL")?.trim() || "contact@go4jobapp.com", subject: `CapCarrière · ${titre}`, text: texte }),
      signal: AbortSignal.timeout(10_000),
    });
    // 409 : le meme avis est deja parti aujourd'hui.
    if (!rep.ok && rep.status !== 409) console.error("capcarriere_avis", sujet, rep.status);
  } catch (e) {
    console.error("capcarriere_avis", sujet, e instanceof Error ? e.name : "erreur");
  }
}
const prevenirCredit = () =>
  prevenir(
    "credit-fini",
    "Le crédit OpenAI est fini",
    "Les textes et l'entretien de CapCarrière sont en pause : le crédit OpenAI est épuisé ou son plafond est atteint.\nLa vente du pack s'arrête toute seule. Les préparations refusées ne sont pas décomptées aux clients.\nPour reprendre : ajouter du crédit sur le compte OpenAI, page Billing.",
  );

/** Credit restant estime d'apres la base. null : lecture impossible. */
async function lireCredit() {
  const cle = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!cle) return null;
  const db = createClient(Deno.env.get("SUPABASE_URL")!, cle, { auth: { persistSession: false, autoRefreshToken: false } });
  const usages: Usage[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await db.from("capcarriere_usage").select("user_id, day, kind, n").order("day").order("user_id").order("kind").range(de, de + 999);
    if (error) return null;
    usages.push(...((data ?? []) as Usage[]));
    if ((data ?? []).length < 1000) break;
  }
  const { data: acces, error } = await db.from("capcarriere_access").select("user_id").gt("ends_at", new Date().toISOString()).limit(1000);
  if (error) return null;
  return etatCredit(usages, (acces ?? []).map((a) => String(a.user_id)));
}

/** Apres une preparation, et avant une vente : previent l'equipe quand le credit baisse. */
export async function surveillerCredit() {
  const e = await lireCredit();
  if (e?.alerte)
    await prevenir(
      "credit-bas",
      "Le crédit OpenAI baisse",
      `Il reste environ ${e.reste.toFixed(2)} $ de crédit OpenAI, dont ${e.du.toFixed(2)} $ dus aux packs déjà vendus (estimation haute, d'après les préparations comptées).\n${e.vente ? "La vente du pack continue pour l'instant." : "La vente du pack est en pause. Les clients qui ont déjà un pack continuent."}\nPour recharger : compte OpenAI, page Billing. Puis donner le nouveau solde à Claude, qui remet le compteur à jour.`,
    );
  return e;
}

let sante: { le: number; ok: boolean } | null = null;
/** L'IA repond-elle ? Un appel minuscule, garde dix minutes (une minute apres un echec). */
async function iaRepond(): Promise<boolean> {
  if (sante && Date.now() - sante.le < (sante.ok ? 600_000 : 60_000)) return sante.ok;
  const cle = (Deno.env.get("CAPCARRIERE_OPENAI_API_KEY") ?? "").trim();
  let ok = false;
  if (cle)
    try {
      const llm = openaiLlm(cle, Deno.env.get("CAPCARRIERE_OPENAI_MODEL") ?? "gpt-6-luna", { deadline: Date.now() + 25_000, backoffMs: [1500], effort: "none" });
      const r = (await llm({ step: "sante", system: "Réponds au format demandé.", user: "Mets ok à true.", schema: { type: "OBJECT", properties: { ok: { type: "BOOLEAN" } } }, temperature: 0 })) as { ok?: unknown };
      ok = r.ok === true;
    } catch (e) {
      console.error("capcarriere_sante", e instanceof CcAiError ? e.message : "erreur");
      if (e instanceof CcAiError && e.code === "AI_CREDIT") await prevenirCredit();
      else await prevenir("ia-muette", "L'IA ne répond pas", "L'IA de CapCarrière n'a pas répondu à un contrôle avant achat. La vente du pack est en pause et reprendra toute seule dès qu'elle répondra.");
    }
  sante = { le: Date.now(), ok };
  return ok;
}

/** Le site demande avant de vendre : rien n'est vendu si le pack ne peut pas etre servi. */
export async function etatVente(req: Request): Promise<Response> {
  const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: u } = await client.auth.getUser();
  if (!u?.user) return json(401, { error: "AUTH_REQUIRED" });
  if (Deno.env.get("CAPCARRIERE_OUVERT") !== "1") return json(200, { vente: false });
  const [credit, ia] = await Promise.all([surveillerCredit(), iaRepond()]);
  return json(200, { vente: ia && credit?.vente === true });
}

/** Code d'erreur et statut HTTP pour une erreur levee pendant le travail de l'IA. */
export function errorBody(e: unknown): { status: number; body: { error: string; message?: string } } {
  if (e instanceof CcInputError) return { status: 400, body: { error: "BAD_INPUT", message: e.message } };
  if (e instanceof CcAiError) {
    console.error("capcarriere_ai", e.message);
    return { status: e.code === "AI_RATE_LIMITED" ? 429 : e.code === "AI_BUSY" || e.code === "AI_CREDIT" ? 503 : 502, body: { error: e.code } };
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
        // La reponse part tout de suite, le controle finit apres. Une preparation sur dix suffit.
        if (Math.random() < 0.1) apres(surveillerCredit().catch(() => undefined));
      } catch (e) {
        const { status, body } = errorBody(e);
        out = { ...body, status };
        if (body.error === "AI_CREDIT") await prevenirCredit();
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
