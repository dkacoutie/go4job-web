// Messages de JobRadar aux recruteurs, un par un (25/12/2026).
//
// Expéditeur fixé : L'équipe JobRadar <recrutement@go4jobapp.com>, par Brevo (offre gratuite).
//
// action = "essai" : envoie le message UNIQUEMENT à l'adresse du porteur du projet, objet précédé de « Essai : ».
//                    Note l'empreinte du texte exact qui a été montré.
// action = "envoi" : envoie au vrai destinataire, une seule fois, et seulement si la ligne est au statut
//                    « autorise » avec la même empreinte que le texte actuel. Un mot changé après
//                    l'accord bloque l'envoi : il faut refaire un essai et redemander l'accord.
// action = "etat"  : lit chez Brevo ce qu'est devenu l'e-mail envoyé (remis, ouvert, cliqué, refusé). N'envoie rien.
//
// Appel protégé par CRON_SECRET (en-tête x-cron-secret). Le corps ne peut porter ni adresse ni texte :
// tout vient de la table recruteur_messages.

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { type Contenu, contenuValide, rendre } from "./modele.ts";

const EXPEDITEUR = { name: "L'équipe JobRadar", email: "recrutement@go4jobapp.com" };
const ESSAI = "d.kacoutie@gmail.com";

const net = (v: string | undefined | null) => (v ?? "").trim().replace(/^['"]|['"]$/g, "");
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8" } });

async function empreinte(parts: string[]): Promise<string> {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(parts.join("\u0000")));
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
}

async function brevo(to: string, objet: string, html: string, texte: string, etiquette: string) {
  const cle = net(Deno.env.get("BREVO_API_KEY"));
  if (!cle) return { ok: false, statut: 0, id: null as string | null, erreur: "brevo_non_configure" };
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": cle, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      sender: EXPEDITEUR,
      replyTo: EXPEDITEUR,
      to: [{ email: to }],
      subject: objet,
      htmlContent: html,
      textContent: texte,
      headers: { "List-Unsubscribe": `<mailto:${EXPEDITEUR.email}?subject=STOP>` },
      tags: [etiquette],
    }),
  });
  const d = await r.json().catch(() => ({})) as { messageId?: string; code?: string; message?: string };
  return { ok: r.ok, statut: r.status, id: d.messageId ?? null, erreur: r.ok ? null : `${d.code ?? ""} ${d.message ?? ""}`.trim() };
}

serve(async (req) => {
  if (req.method !== "POST") return json(405, { ok: false, erreur: "methode" });
  const secret = net(Deno.env.get("CRON_SECRET"));
  if (!secret || (req.headers.get("x-cron-secret") ?? "").trim() !== secret) return json(401, { ok: false, erreur: "interdit" });

  const { action, id } = await req.json().catch(() => ({})) as { action?: string; id?: string };
  if ((action !== "essai" && action !== "envoi" && action !== "etat") || !id) return json(400, { ok: false, erreur: "demande_invalide" });

  const db = createClient(net(Deno.env.get("SUPABASE_URL")), net(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")), {
    auth: { persistSession: false },
  });
  const { data: m, error } = await db.from("recruteur_messages").select("*").eq("id", id).maybeSingle();
  if (error || !m) return json(404, { ok: false, erreur: "introuvable" });

  if (action === "etat") {
    if (!m.message_id) return json(409, { ok: false, erreur: "pas_encore_envoye" });
    const q = new URLSearchParams({ messageId: m.message_id, limit: "50" });
    const r = await fetch(`https://api.brevo.com/v3/smtp/statistics/events?${q}`, {
      headers: { "api-key": net(Deno.env.get("BREVO_API_KEY")), Accept: "application/json" },
    });
    const d = await r.json().catch(() => ({})) as { events?: { event?: string; date?: string; reason?: string; link?: string }[] };
    const suivi = (d.events ?? []).map((x) => ({ quoi: x.event, quand: x.date, raison: x.reason, lien: x.link }));
    return json(r.ok ? 200 : 502, { ok: r.ok, action, code: m.code, statut: r.status, suivi });
  }

  const contenu = m.contenu as Contenu;
  if (!contenuValide(contenu)) return json(422, { ok: false, erreur: "contenu_ou_lien_invalide" });
  const r = rendre(contenu);
  const marque = await empreinte([m.destinataire, r.objet, r.html]);

  if (action === "essai") {
    const e = await brevo(ESSAI, `Essai : ${r.objet}`, r.html, r.texte, "recruteur_essai");
    if (e.ok) {
      await db.from("recruteur_messages").update({
        essai_le: new Date().toISOString(),
        essai_empreinte: marque,
        essai_message_id: e.id,
      }).eq("id", id);
    }
    return json(e.ok ? 200 : 502, { ok: e.ok, action, statut: e.statut, message_id: e.id, erreur: e.erreur, empreinte: marque });
  }

  // Envoi réel : accord donné sur CE texte, date atteinte, jamais deux fois.
  if (m.statut !== "autorise" || !m.autorise_le) return json(403, { ok: false, erreur: "non_autorise" });
  if (m.autorise_empreinte !== marque) return json(409, { ok: false, erreur: "texte_change_depuis_l_accord" });
  if (m.envoyer_apres && new Date(m.envoyer_apres).getTime() > Date.now()) return json(425, { ok: false, erreur: "trop_tot" });

  const { data: pris } = await db.from("recruteur_messages")
    .update({ statut: "envoi_en_cours" }).eq("id", id).eq("statut", "autorise").select("id").maybeSingle();
  if (!pris) return json(409, { ok: false, erreur: "deja_pris" });

  const e = await brevo(m.destinataire, r.objet, r.html, r.texte, "recruteur_message");
  await db.from("recruteur_messages").update(
    e.ok
      ? { statut: "envoye", envoye_le: new Date().toISOString(), message_id: e.id, erreur: null }
      : { statut: "echec", erreur: `${e.statut} ${e.erreur ?? ""}`.trim() },
  ).eq("id", id);
  return json(e.ok ? 200 : 502, { ok: e.ok, action, statut: e.statut, message_id: e.id, erreur: e.erreur });
});
