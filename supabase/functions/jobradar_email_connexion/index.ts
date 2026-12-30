// E-mails de connexion JobRadar (mot de passe oublié, adresse à confirmer), envoyés par Brevo, par Resend si Brevo refuse.
//
// Appelée seulement par public.jobradar_email_connexion (crochet « Send Email » de Supabase Auth), avec CRON_SECRET.
// Ni l'adresse, ni le lien, ni le code ne sont écrits dans les journaux ou dans la base : seulement le type et le résultat.

import { createClient } from "npm:@supabase/supabase-js@2";
import { brevoPret, envoyerParBrevo } from "../_shared/envoiBrevo.ts";
import { expediteurJobRadar } from "../_shared/expediteur.ts";
import { type Demande, type Message, messages } from "./modele.ts";

const net = (v: string | undefined | null) => (v ?? "").trim().replace(/^['"]|['"]$/g, "");
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8" } });

async function parBrevo(m: Message): Promise<boolean> {
  if (!brevoPret()) return false;
  try {
    return (await envoyerParBrevo({ fromName: "JobRadar", to: m.a, subject: m.objet, html: m.html, text: m.texte, tags: [`connexion_${m.type}`] })).ok;
  } catch {
    return false;
  }
}

async function parResend(m: Message): Promise<boolean> {
  const cle = net(Deno.env.get("RESEND_API_KEY"));
  const de = expediteurJobRadar(Deno.env.get("RESEND_FROM"));
  if (!cle || !de) return false;
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${cle}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: de, to: [m.a], subject: m.objet, html: m.html, text: m.texte }),
    });
    return r.ok;
  } catch {
    return false;
  }
}

export async function traiter(req: Request): Promise<Response> {
  if (req.method !== "POST") return json(405, { ok: false });
  const secret = net(Deno.env.get("CRON_SECRET"));
  if (!secret || net(req.headers.get("x-cron-secret")) !== secret) return json(401, { ok: false });

  const corps = (await req.json().catch(() => null)) as { id?: number; event?: Demande } | null;
  if (!corps?.event) return json(400, { ok: false });

  const base = net(Deno.env.get("SUPABASE_URL"));
  const liste = messages(corps.event, base);
  let resultat = liste.length ? "envoye_brevo" : "rien_a_envoyer";
  for (const m of liste) {
    if (await parBrevo(m)) continue;
    if (await parResend(m)) {
      if (resultat !== "echec") resultat = "envoye_resend";
    } else resultat = "echec";
  }

  if (corps.id) {
    const sb = createClient(base, net(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")), { auth: { persistSession: false } });
    await sb.rpc("jobradar_email_connexion_resultat", { p_id: corps.id, p_resultat: resultat });
  }
  return json(resultat === "echec" ? 502 : 200, { ok: resultat !== "echec", resultat });
}

if (import.meta.main) Deno.serve(traiter);
