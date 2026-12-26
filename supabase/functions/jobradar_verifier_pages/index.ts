// jobradar_verifier_pages : ouvre la page d'origine des offres que leur source ne montre plus,
// et note si elle existe encore. Ne ferme rien : c'est jobradar_nettoyage_quotidien() qui ferme,
// après deux absences espacées et avec ses garde-fous (migration 20261226213000).
//
// Rythme doux : 30 pages au plus par passage, 3 par site, l'une après l'autre.
// Une redirection n'est pas suivie : seule une réponse 404 ou 410 compte comme « retirée ».
// Appel protégé par CRON_SECRET (en-tête x-cron-secret), comme jobradar_parcours.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const AGENT = "Mozilla/5.0 (compatible; JobRadarBot/1.0; +https://jobradar.go4jobapp.com)";
const DELAI_MS = 10_000;
const PAUSE_MS = 1_500;

type Offre = { id: string; url: string };

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

/** Code de réponse de la page, 0 si le site ne répond pas. */
async function lireStatut(url: string): Promise<number> {
  try {
    const r = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(DELAI_MS),
      headers: { "User-Agent": AGENT, "Accept": "text/html,*/*;q=0.8" },
    });
    await r.body?.cancel();
    return r.status;
  } catch {
    return 0;
  }
}

Deno.serve(async (req: Request) => {
  const secret = (Deno.env.get("CRON_SECRET") ?? "").trim();
  if (!secret || (req.headers.get("x-cron-secret") ?? "").trim() !== secret) {
    return json(401, { ok: false, error: "unauthorized" });
  }
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  const { data, error } = await db.rpc("jobradar_offres_a_verifier", { p_limite: 30 });
  if (error) return json(500, { ok: false, error: error.message });

  const parSite = new Map<string, Offre[]>();
  for (const o of (data ?? []) as Offre[]) {
    try {
      const hote = new URL(o.url).hostname;
      parSite.set(hote, [...(parSite.get(hote) ?? []), o]);
    } catch { /* adresse illisible : on n'en dit rien */ }
  }

  const resultats: { id: string; hote: string; statut: number }[] = [];
  await Promise.all([...parSite].map(async ([hote, offres]) => {
    for (const [i, o] of offres.entries()) {
      if (i > 0) await new Promise((r) => setTimeout(r, PAUSE_MS));
      resultats.push({ id: o.id, hote, statut: await lireStatut(o.url) });
    }
  }));

  if (resultats.length > 0) {
    const { error: e2 } = await db.rpc("jobradar_noter_verifications", { p_resultats: resultats });
    if (e2) return json(500, { ok: false, error: e2.message });
  }
  const absentes = resultats.filter((r) => r.statut === 404 || r.statut === 410).length;
  return json(200, { ok: true, lues: resultats.length, absentes, sites: parSite.size });
});
