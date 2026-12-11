// Outil CapCarriere : entrainement a l'entretien.
//
// POST { etape: "questions", cible, offre, parcours }
//   -> { deroulement, questions }  (8 a 12 questions de ce recruteur)
// POST { etape: "retour", cible, offre, parcours, question, reponse }
//   -> { note, pointsForts, aAmeliorer, star, reponseRetravaillee, dureeConseillee }
//
// La reponse orale est transcrite dans le navigateur : seul le texte arrive ici.
// Voir docs/capcarriere/cahier-ia.md.
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { cors, guard, handleError, json } from "../_shared/capcarriere/edge.ts";
import { questionsEntretien, retourEntretien } from "../_shared/capcarriere/pipeline.ts";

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
  if (etape !== "questions" && etape !== "retour") return json(400, { error: "BAD_REQUEST" });

  // Limites du jour : 2 seances (tirage des questions), 30 retours.
  const g = await guard(req, etape === "questions" ? "entretien" : "retour");
  if (g instanceof Response) return g;

  try {
    const base = { cible: String(body.cible ?? ""), offre: String(body.offre ?? ""), parcours: String(body.parcours ?? ""), identite: body.identite ?? {} };
    if (etape === "questions") return json(200, await questionsEntretien(g.llm, base));
    return json(200, await retourEntretien(g.llm, { ...base, question: String(body.question ?? ""), reponse: String(body.reponse ?? "") }));
  } catch (e) {
    return handleError(e);
  }
});
