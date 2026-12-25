// Mise a jour de nuit du calendrier des concours et des bourses de CapCarriere.
//
// Appelee par pg_cron (capcarriere-calendrier-nuit), protegee par CRON_SECRET.
// A chaque appel : une source est relue (un seul appel IA), ses entrees sont
// ajoutees ou mises a jour, son rapport est note. Rien n'est efface et aucun
// e-mail ne part.
//
// Ordre : les sources jamais lues, puis celles qui ont echoue une nuit
// precedente (relues pour confirmer), puis la plus ancienne. Une source qui
// echoue deux lectures de suite est marquee a_reparer dans
// capcarriere_calendrier_sources. Une source mise de cote (aVerifier) n'est
// pas lue : elle est seulement notee « a_verifier ».
//
// POST {}                    -> relit la source la plus ancienne
// POST { sourceId: "..." }   -> relit cette source
// POST { sourceId: "...", verifier: true } -> lit seulement la page, sans IA
//                               ni ecriture en base, pour voir si elle se lit
import { createClient } from "npm:@supabase/supabase-js@2";
import { geminiLlm } from "../_shared/capcarriere/gemini.ts";
import { collecterSource, lireSource, type CcCalEntree } from "../_shared/capcarriere/calendrier.ts";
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

  const aujourdhui = new Date().toISOString().slice(0, 10);
  const { data: etats, error: eLecture } = await db.from("capcarriere_calendrier_sources").select("source_id, etat, lu_le, echecs");
  if (eLecture) return json(500, { error: "DB_READ_FAILED" });
  const etat = new Map((etats ?? []).map((r) => [r.source_id as string, r as { etat: string; lu_le: string; echecs: number | null }]));

  // Sources mises de cote : notees une fois, jamais lues.
  const aNoter = CC_CAL_SOURCES.filter((s) => s.aVerifier && etat.get(s.id)?.etat !== "a_verifier");
  if (aNoter.length) {
    await db.from("capcarriere_calendrier_sources").upsert(
      aNoter.map((s) => ({ source_id: s.id, etat: "a_verifier", entrees: 0, message: (s.aVerifier ?? "").slice(0, 300), lu_le: new Date().toISOString(), echecs: 0, a_reparer: false })),
      { onConflict: "source_id" },
    );
  }

  let sourceId = String(body?.sourceId ?? "");
  if (sourceId && !CC_CAL_SOURCES.some((s) => s.id === sourceId)) return json(400, { error: "BAD_REQUEST", message: "source inconnue" });
  if (!sourceId) {
    const rang = (id: string): [number, number] => {
      const e = etat.get(id);
      if (!e) return [0, 0];
      const t = Date.parse(e.lu_le);
      // Echec une nuit precedente : relue en priorite pour confirmer.
      if ((e.echecs ?? 0) >= 1 && e.lu_le.slice(0, 10) < aujourdhui) return [1, t];
      // Jamais lue avec succes a cause d'une panne de l'IA : relue en priorite.
      if ((e.echecs ?? 0) === 0 && e.etat !== "lu") return [1, t];
      return [2, t];
    };
    const lisibles = CC_CAL_SOURCES.filter((s) => !s.aVerifier);
    sourceId = [...lisibles].sort((a, b) => {
      const [ra, ta] = rang(a.id);
      const [rb, tb] = rang(b.id);
      return ra !== rb ? ra - rb : ta - tb;
    })[0].id;
  }

  const lire = (url: string, delaiMs = 20_000) =>
    fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; CapCarriere-Calendrier/1.0)", Accept: "text/html,application/xhtml+xml,application/rss+xml" },
      redirect: "follow",
      signal: AbortSignal.timeout(delaiMs),
    });

  if (body?.verifier === true && body?.sourceId) {
    const src = CC_CAL_SOURCES.find((s) => s.id === sourceId)!;
    const lu = await lireSource(lire, src);
    return json(200, lu.ok
      ? { sourceId, lisible: true, urlLue: lu.urlLue, caracteres: lu.page.texte.length, liens: lu.page.liens.length }
      : { sourceId, lisible: false, etat: lu.etat, message: lu.message });
  }

  let resultat;
  // Une panne de l'IA (quota, surcharge) ne dit rien de la source : elle ne
  // compte pas comme un echec de lecture.
  let iaIndisponible = false;
  try {
    resultat = await collecterSource(llm, lire, sourceId, aujourdhui);
  } catch (e) {
    iaIndisponible = true;
    resultat = { entrees: [], rapport: { sourceId, etat: "erreur" as const, entrees: 0, retraits: [], message: `IA indisponible (${String(e).slice(0, 80)})` } };
  }
  const { entrees, rapport } = resultat;

  if (entrees.length) {
    const { error } = await db.from("capcarriere_calendrier").upsert(entrees.map(versLigne), { onConflict: "id" });
    if (error) return json(500, { error: "DB_WRITE_FAILED", message: error.message });
  }
  const echoue = rapport.etat === "erreur" || rapport.etat === "illisible";
  const avant = etat.get(sourceId)?.echecs ?? 0;
  const echecs = iaIndisponible ? avant : echoue ? avant + 1 : 0;
  const { error: e2 } = await db.from("capcarriere_calendrier_sources").upsert(
    {
      source_id: sourceId,
      etat: rapport.etat,
      entrees: rapport.entrees,
      message: (rapport.message ?? (rapport.retraits.length ? `${rapport.retraits.length} élément(s) retiré(s)` : "")).slice(0, 300),
      lu_le: new Date().toISOString(),
      echecs,
      // Deux lectures ratees de suite : la source est a reparer.
      a_reparer: echecs >= 2,
      url_lue: rapport.urlLue ?? null,
    },
    { onConflict: "source_id" },
  );
  if (e2) return json(500, { error: "DB_WRITE_FAILED", message: e2.message });

  console.log("capcarriere_calendrier_nuit", sourceId, rapport.etat, rapport.entrees, echecs);
  return json(200, { sourceId, etat: rapport.etat, entrees: rapport.entrees, echecs, aReparer: echecs >= 2 });
});
