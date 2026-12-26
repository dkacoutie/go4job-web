// Rappel de paiement JobRadar : UN seul e-mail, envoyé quand Paystack a répondu que le
// paiement n'est pas arrivé (réécrit le 26/12/2026).
//
// Pourquoi un seul, et à ce moment-là :
// - Stripe envoie un seul e-mail, à la fermeture de la page de paiement, seulement pour la
//   dernière tentative, et rien si la personne a payé entre-temps. Même principe ici.
// - Pendant que le paiement est « en attente », on ne sait pas s'il est passé. On attend donc
//   la réponse, 45 minutes au moins, et on la redemande à Paystack juste avant d'écrire.
//
// Qui le reçoit : un Pass JobRadar (codes pass_) resté « abandoned » ou « failed » depuis moins
// de 24 h, sans autre paiement ensuite, sans Pass ouvert, sans désinscription. Les packs
// CapCarrière (codes cc_) n'en reçoivent jamais : autre produit, autre message.
// Au plus un rappel par personne en 30 jours, jamais aux comptes de l'équipe ni d'essai. Rien entre 20 h et 8 h (heure d'Abidjan).
//
// ALLUME_DEPUIS (ci-dessous) : null = éteint; une date = allumé, pour les seuls paiements commencés après.
// app_settings « jobradar_rappel_paiement » passe avant : approved false éteint, approved true allume.
// dry_run par défaut ; protégé par CRON_SECRET.

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { brevoPret, envoyerParBrevo } from "../_shared/envoiBrevo.ts";
import { renderEmail } from "../_shared/parcoursAma/messages.ts";
import { confirmerPaiement, lirePaystack } from "../_shared/paiementPaystack.ts";
import { choisirRappels, contextePaiement, type PaiementLu } from "./choix.ts";

const CLE = "ama_paiement_1";
const SEGMENT = "payment_attempt_no_success";
const REGLAGE = "jobradar_rappel_paiement";
const ALLUME_DEPUIS: string | null = "2026-12-26T22:34:00Z"; // oui de Dieudonné, 26/12/2026
const CONFIRMATION = "SEND_JOBRADAR_PAYMENT_REMINDER_V1";
const APP_URL = "https://jobradar.go4jobapp.com";
const AVATAR_URL = `${APP_URL}/ama/ama-avatar.png`;
const DESINSCRIPTION = "https://fygsoucyzmfainnbdpvw.supabase.co/functions/v1/email_unsubscribe";

const net = (v: string | null | undefined) => (v ?? "").trim().replace(/^['"]|['"]$/g, "");

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });
}

function autorise(req: Request) {
  const secret = net(Deno.env.get("CRON_SECRET"));
  if (!secret) return false;
  const auth = req.headers.get("authorization") ?? "";
  const bearer = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  return bearer === secret || (req.headers.get("x-cron-secret") ?? "").trim() === secret;
}

async function aRelancer(sb: SupabaseClient, limite: number, essai: boolean, debut: string | null) {
  const depuis = new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString();
  const { data, error } = await sb
    .from("billing_payments")
    .select("id,user_id,plan_id,amount_minor,currency,status,failure_reason,created_at,provider_payment_id,billing_plans!inner(code,duration_days)")
    .eq("provider_code", "paystack")
    .gte("created_at", depuis)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw new Error(`paiements:${error.message}`);
  const lignes = (data ?? []).map((l) => {
    const plan = (Array.isArray(l.billing_plans) ? l.billing_plans[0] : l.billing_plans) as { code: string; duration_days: number };
    return { ...l, code: plan.code, jours: plan.duration_days } as unknown as PaiementLu;
  });

  const secret = net(Deno.env.get("PAYSTACK_SECRET_KEY"));
  const retenus: { p: PaiementLu; email: string; prenom: string | null }[] = [];
  const ecartes: Record<string, number> = {};
  const ecarter = (raison: string) => (ecartes[raison] = (ecartes[raison] ?? 0) + 1);
  for (const p of choisirRappels(lignes, Date.now())) {
    if (debut && Date.parse(p.created_at) < Date.parse(debut)) { ecarter("avant_allumage"); continue; }
    if (retenus.length >= limite) break;
    const { data: compte, error: e1 } = await sb.auth.admin.getUserById(p.user_id);
    const email = net(compte?.user?.email);
    if (e1 || !email) { ecarter("sans_email"); continue; }
    const normal = email.toLowerCase();
    if (/@(example\.com|go4jobapp\.com)$|\+[^@]*test/.test(normal)) { ecarter("compte_interne"); continue; }
    const maintenant = new Date().toISOString();
    const [pass, prefs, stop, deja, profil, equipe] = await Promise.all([
      sb.from("billing_subscriptions").select("id", { count: "exact", head: true }).eq("user_id", p.user_id).eq("status", "active").gt("ends_at", maintenant),
      sb.from("notification_prefs").select("unsubscribed_at").eq("user_id", p.user_id).maybeSingle(),
      sb.from("email_suppressions").select("*", { count: "exact", head: true }).eq("email_normalized", normal),
      sb.from("email_logs").select("id", { count: "exact", head: true }).eq("email_normalized", normal).like("email_key", `${CLE}:%`)
        .gte("created_at", new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString()),
      sb.from("profiles").select("full_name").eq("user_id", p.user_id).maybeSingle(),
      sb.from("admin_users").select("user_id", { count: "exact", head: true }).eq("user_id", p.user_id),
    ]);
    // Une lecture qui échoue : on se tait plutôt que d'écrire à tort.
    if (pass.error || prefs.error || stop.error || deja.error || equipe.error) { ecarter("lecture_refusee"); continue; }
    if ((equipe.count ?? 0) > 0) { ecarter("compte_interne"); continue; }
    if ((pass.count ?? 0) > 0) { ecarter("pass_ouvert"); continue; }
    if (prefs.data?.unsubscribed_at || (stop.count ?? 0) > 0) { ecarter("desinscrit"); continue; }
    if ((deja.count ?? 0) > 0) { ecarter("deja_rappele"); continue; }
    // Dernière question à Paystack, juste avant d'écrire : payé entre-temps, l'accès s'ouvre et rien ne part.
    const lecture = secret && p.provider_payment_id ? await lirePaystack(p.provider_payment_id, secret) : { lu: false as const };
    if (!lecture.lu) { ecarter("paystack_muet"); continue; }
    if (lecture.statut === "success") {
      if (!essai) await confirmerPaiement(sb, { ...p, currency: p.currency ?? "" }, lecture.tx, { chemin: "rappel_paiement", test: secret.startsWith("sk_test_") });
      ecarter("paye_entre_temps");
      continue;
    }
    if (!["abandoned", "failed"].includes(lecture.statut)) { ecarter("paiement_en_cours"); continue; }
    const prenom = net(profil.data?.full_name as string | null).split(/\s+/)[0] || null;
    retenus.push({ p, email, prenom });
  }
  return { retenus, ecartes };
}

async function envoyer(to: string, r: ReturnType<typeof renderEmail>, stopUrl: string) {
  const replyTo = net(Deno.env.get("RESEND_REPLY_TO"));
  const headers = { "List-Unsubscribe": `<${stopUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
  // Le message demande de répondre : sans adresse de réponse, il ne part pas.
  if (!replyTo) throw new Error("adresse_de_reponse_absente");
  if (!brevoPret()) throw new Error("brevo_non_configure");
  return await envoyerParBrevo({
    fromName: "Ama de JobRadar", to, subject: r.subject, html: r.html, text: r.text, replyTo, headers, tags: ["jobradar_rappel_paiement"],
  });
}

serve(async (req) => {
  if (req.method !== "POST") return json(405, { ok: false, error: "method_not_allowed" });
  if (!autorise(req)) return json(401, { ok: false, error: "unauthorized" });
  const body = (await req.json().catch(() => ({}))) as { dry_run?: boolean; confirm?: string; limit?: number };
  const essai = body.dry_run !== false;
  const limite = Math.max(1, Math.min(20, Number(body.limit) || 5));
  if (!essai && body.confirm !== CONFIRMATION) return json(400, { ok: false, error: "confirmation_missing" });

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Réglage illisible : on se tait.
  const { data: ligneReglage, error: eReglage } = await sb.from("app_settings").select("value").eq("key", REGLAGE).maybeSingle();
  const reglage = (ligneReglage?.value ?? null) as { approved?: boolean; depuis?: string } | null;
  const debut = reglage?.depuis ?? ALLUME_DEPUIS;
  if (!essai) {
    if (eReglage || !(reglage?.approved ?? ALLUME_DEPUIS !== null)) {
      return json(200, { ok: true, dry_run: false, sent_count: 0, raison: "éteint" });
    }
    const heure = new Date().getUTCHours();
    if (heure < 8 || heure >= 20) return json(200, { ok: true, dry_run: false, sent_count: 0, raison: "nuit : envoi au matin" });
  }

  try {
    const { retenus, ecartes } = await aRelancer(sb, limite, essai, debut);
    if (essai) return json(200, { ok: true, dry_run: true, would_send_count: retenus.length, ecartes });
    let envoyes = 0;
    const erreurs: string[] = [];
    for (const { p, email, prenom } of retenus) {
      const cle = `${CLE}:${p.id}`;
      const normal = email.toLowerCase();
      const { data: jeton, error: e1 } = await sb.from("email_unsubscribe_tokens")
        .insert({ user_id: p.user_id, email, email_normalized: normal, email_key: cle, segment: SEGMENT }).select("token").single();
      if (e1 || !jeton?.token) { erreurs.push(`jeton:${e1?.message ?? "absent"}`); continue; }
      const stopUrl = `${DESINSCRIPTION}?token=${encodeURIComponent(jeton.token)}`;
      const r = renderEmail(CLE, { prenom, appUrl: APP_URL, avatarUrl: AVATAR_URL, unsubscribeUrl: stopUrl, ...contextePaiement(p) });
      // La ligne du journal passe d'abord : sa clé unique empêche un deuxième envoi.
      const { data: ligne, error: e2 } = await sb.from("email_logs")
        .insert({ user_id: p.user_id, email, email_normalized: normal, segment: SEGMENT, email_key: cle, subject: r.subject, dry_run: false, status: "queued", metadata: { source: "jobradar_payment_reminder_send", payment_id: p.id } })
        .select("id").single();
      if (e2 || !ligne) { erreurs.push(`journal:${e2?.message ?? "absent"}`); continue; }
      let ok = false, id: string | null = null, detail = "";
      try {
        const res = await envoyer(email, r, stopUrl);
        ok = res.ok; id = res.id; detail = ok ? "" : `refus_${res.status}`;
      } catch (e) { detail = e instanceof Error ? e.message : String(e); }
      await sb.from("email_logs").update(ok
        ? { status: "sent", sent_at: new Date().toISOString(), metadata: { source: "jobradar_payment_reminder_send", payment_id: p.id, fournisseur: "brevo", message_id: id } }
        : { status: "failed", metadata: { source: "jobradar_payment_reminder_send", payment_id: p.id, error: detail } }).eq("id", ligne.id);
      if (ok) envoyes += 1; else erreurs.push(detail);
    }
    return json(200, { ok: erreurs.length === 0, dry_run: false, sent_count: envoyes, failed_count: erreurs.length, ecartes, errors: erreurs });
  } catch (e) {
    return json(500, { ok: false, error: e instanceof Error ? e.message : String(e) });
  }
});
