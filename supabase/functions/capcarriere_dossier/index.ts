// Outil CapCarriere : prepare un dossier de candidature (CV, lettre, note ATS,
// liste a verifier) pour une offre, selon les normes du pays vise.
//
// POST { etape: "analyser", cible, offre, parcours, identite? }
//   -> { analyse }  (mots-cles, exigences, 0 a 5 questions)
// POST { etape: "preparer", cible, offre, parcours, identite?, analyse, reponses? }
//   -> { dossier }
//
// Le candidat relit et envoie lui-meme. Rien n'est envoye a un recruteur.
// Voir docs/capcarriere/cahier-ia.md.
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { cors, guard, handleError, json } from "../_shared/capcarriere/edge.ts";
import { analyser, preparer } from "../_shared/capcarriere/pipeline.ts";

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "METHOD_NOT_ALLOWED" });

  // deno-lint-ignore no-explicit-any
  let body: any;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: "BAD_REQUEST" });
  }
  const etape = body?.etape;
  if (etape !== "analyser" && etape !== "preparer") return json(400, { error: "BAD_REQUEST" });

  // Limites du jour : 15 analyses, 5 preparations (voir le brouillon de migration).
  const g = await guard(req, etape === "preparer" ? "dossier" : "analyse");
  if (g instanceof Response) return g;

  try {
    const input = { cible: String(body.cible ?? ""), offre: String(body.offre ?? ""), parcours: String(body.parcours ?? ""), identite: body.identite ?? {} };
    if (etape === "analyser") return json(200, { analyse: await analyser(g.llm, input) });
    if (!body.analyse || !Array.isArray(body.analyse.motsCles)) return json(400, { error: "BAD_REQUEST", message: "analyse manquante" });
    const dossier = await preparer(g.llm, { ...input, analyse: body.analyse, reponses: Array.isArray(body.reponses) ? body.reponses : [] });
    return json(200, { dossier });
  } catch (e) {
    return handleError(e);
  }
});
