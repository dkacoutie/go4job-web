// Mise a jour de nuit du calendrier des concours et des bourses de CapCarriere.
//
// Appelee par pg_cron (capcarriere-calendrier-nuit), protegee par CRON_SECRET.
// A chaque appel : la source lue il y a le plus longtemps est relue (un seul
// appel IA), ses entrees sont ajoutees ou mises a jour, son rapport est note.
// Rien n'est efface et aucun e-mail ne part.
//
// POST {}                    -> relit la source la plus ancienne
// POST { sourceId: "..." }   -> relit cette source
import { createClient } from "npm:@supabase/supabase-js@2";
import { geminiLlm } from "../_shared/capcarriere/gemini.ts";
import { collecterSource, type CcCalEntree } from "../_shared/capcarriere/calendrier.ts";
import { CC_CAL_SOURCES } from "../_shared/capcarriere/calendrierSources.ts";

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function nettoyer(v: string | undefined | null): string {
  let s = (v ?? "").trim().replace(/^['"]|['"]$/g, "");
  if (s.toLowerCase().startsWith("bearer ")) s = s.slice(7).trim();
  return s;
}

function versLigne(e: CcCalEntree) {
  return {
    id: e.id,
    source_id: e.sourceId,
    type: e.type,
    intitule: e.intitule,
    organisme: e.organisme,
    destination: e.destination,
    date_limite: e.dateLimite || null,
    date_habituelle: e.dateHabituelle,
    date_texte: e.dateTexte,
    age_max: e.ageMax,
    diplome: e.diplome,
    pays_eligibles: e.paysEligibles,
    financement: e.financement,
    lien: e.lien,
    vu_le: e.vuLe,
  };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "METHOD_NOT_ALLOWED" });
  const attendu = nettoyer(Deno.env.get("CRON_SECRET"));
  if (!attendu) return json(500, { error: "SERVER_MISCONFIGURED" });
  if (nettoyer(req.headers.get("x-cron-secret")) !== attendu) return json(401, { error: "UNAUTHORIZED" });

  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) return json(503, { error: "AI_NOT_CONFIGURED" });
  const llm = geminiLlm(apiKey, Deno.env.get("CAPCARRIERE_AI_MODEL") ?? "gemini-flash-latest");
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // deno-lint-ignore no-explicit-any
  let body: any = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  let sourceId = String(body?.sourceId ?? "");
  if (sourceId && !CC_CAL_SOURCES.some((s) => s.id === sourceId)) return json(400, { error: "BAD_REQUEST", message: "source inconnue" });
  if (!sourceId) {
    const { data, error } = await db.from("capcarriere_calendrier_sources").select("source_id, lu_le");
    if (error) return json(500, { error: "DB_READ_FAILED" });
    const lu = new Map((data ?? []).map((r) => [r.source_id as string, Date.parse(r.lu_le as string)]));
    // Jamais lue d'abord, puis la plus ancienne.
    sourceId = [...CC_CAL_SOURCES].sort((a, b) => (lu.get(a.id) ?? 0) - (lu.get(b.id) ?? 0))[0].id;
  }

  const aujourdhui = new Date().toISOString().slice(0, 10);
  const lire = (url: string) =>
    fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; CapCarriere-Calendrier/1.0)", Accept: "text/html,application/xhtml+xml" },
      redirect: "follow",
      signal: AbortSignal.timeout(20_000),
    });

  let resultat;
  try {
    resultat = await collecterSource(llm, lire, sourceId, aujourdhui);
  } catch (e) {
    resultat = { entrees: [], rapport: { sourceId, etat: "erreur" as const, entrees: 0, retraits: [], message: `IA indisponible (${String(e).slice(0, 80)})` } };
  }
  const { entrees, rapport } = resultat;

  if (entrees.length) {
    const { error } = await db.from("capcarriere_calendrier").upsert(entrees.map(versLigne), { onConflict: "id" });
    if (error) return json(500, { error: "DB_WRITE_FAILED", message: error.message });
  }
  const { error: e2 } = await db.from("capcarriere_calendrier_sources").upsert(
    {
      source_id: sourceId,
      etat: rapport.etat,
      entrees: rapport.entrees,
      message: (rapport.message ?? (rapport.retraits.length ? `${rapport.retraits.length} élément(s) retiré(s)` : "")).slice(0, 300),
      lu_le: new Date().toISOString(),
    },
    { onConflict: "source_id" },
  );
  if (e2) return json(500, { error: "DB_WRITE_FAILED", message: e2.message });

  console.log("capcarriere_calendrier_nuit", sourceId, rapport.etat, rapport.entrees);
  return json(200, { sourceId, etat: rapport.etat, entrees: rapport.entrees });
});
