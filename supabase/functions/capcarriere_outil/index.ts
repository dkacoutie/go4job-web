// Outil IA CapCarriere : prepare le dossier de candidature et l'entrainement
// a l'entretien, selon les normes du pays ou de l'organisation vises.
//
// POST { etape: "analyser", cible, offre, parcours, identite? }  -> { analyse }
// POST { etape: "preparer", ..., analyse, reponses? }             -> { dossier }
// POST { etape: "questions", cible, offre, parcours }              -> { deroulement, questions }
// POST { etape: "retour", ..., question, reponse }                 -> { note, ... }
// POST { etape: "projet", cible: "etudes_france", voeux, parcours, projet? } -> { projet }
//   (projet d'etudes commun a tous les voeux, procedure Etudes en France)
// POST { etape: "calendrier", sourceId }                           -> { entrees, rapport }
// POST { etape: "etat" }                                           -> { vente }
//   (avant un achat : l'IA repond et le credit couvre un pack de plus)
// POST { etape: "remboursement" }                                  -> { etat }
//   (garantie de 7 jours : la base decide, puis un e-mail previent l'equipe ; l'argent est rendu a la main)
//   (calendrier : administrateur seulement : collecte d'une source du calendrier des concours et des bourses)
//
// Le candidat relit et envoie lui-meme : rien ne part chez un recruteur.
// Voir docs/capcarriere/cahier-ia.md.
import { cors, demanderRemboursement, etatVente, guard, json, keepAlive, type CcKind } from "../_shared/capcarriere/edge.ts";
import { sansIa } from "../_shared/capcarriere/guidageSeul.ts";
import { analyser, preparer, projetEtudes, questionsEntretien, retourEntretien } from "../_shared/capcarriere/pipeline.ts";
import { collecterSource } from "../_shared/capcarriere/calendrier.ts";
import { CC_CAL_SOURCES } from "../_shared/capcarriere/calendrierSources.ts";

const KIND: Record<string, CcKind> = {
  analyser: "analyse",
  preparer: "dossier",
  projet: "dossier",
  questions: "entretien",
  retour: "retour",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "METHOD_NOT_ALLOWED" });

  // deno-lint-ignore no-explicit-any
  let body: any;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: "BAD_REQUEST" });
  }
  const etape = String(body?.etape ?? "");

  if (etape === "calendrier") {
    const sourceId = String(body?.sourceId ?? "");
    if (!CC_CAL_SOURCES.some((s) => s.id === sourceId)) return json(400, { error: "BAD_REQUEST", message: "source inconnue" });
    const ga = await guard(req, "analyse", { adminSeulement: true });
    if (ga instanceof Response) return ga;
    const aujourdhui = new Date().toISOString().slice(0, 10);
    const lire = (url: string) =>
      fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; CapCarriere-Calendrier/1.0)", Accept: "text/html,application/xhtml+xml" },
        redirect: "follow",
        signal: AbortSignal.timeout(20_000),
      });
    return keepAlive(async () => await collecterSource(ga.llm, lire, sourceId, aujourdhui));
  }

  if (etape === "etat") return await etatVente(req);
  if (etape === "remboursement") return await demanderRemboursement(req);

  // Ecole ou bourse qui interdit l'IA : aucun texte, meme en appel direct, et
  // avant de compter quoi que ce soit.
  if ((etape === "analyser" || etape === "preparer") && sansIa([body?.fiche], String(body?.offre ?? ""))) return json(409, { error: "ECOLE_SANS_IA" });
  if (etape === "projet" && sansIa(Array.isArray(body?.fiches) ? body.fiches : [], String(body?.voeux ?? ""))) return json(409, { error: "ECOLE_SANS_IA" });

  const kind = KIND[etape];
  if (!kind) return json(400, { error: "BAD_REQUEST" });

  const g = await guard(req, kind, { essaiInterne: body?.essaiInterne === true });
  if (g instanceof Response) return g;

  const base = {
    cible: String(body.cible ?? ""),
    offre: String(body.offre ?? ""),
    parcours: String(body.parcours ?? ""),
    identite: body.identite && typeof body.identite === "object" ? body.identite : {},
  };
  if (etape === "preparer" && (!body.analyse || !Array.isArray(body.analyse.motsCles))) {
    return json(400, { error: "BAD_REQUEST", message: "analyse manquante" });
  }

  // La reponse part tout de suite et reste ouverte : voir keepAlive.
  const travail = async (): Promise<object> => {
    if (etape === "analyser") return { analyse: await analyser(g.llm, base) };
    if (etape === "projet") {
      const projet = await projetEtudes(g.llm, {
        cible: base.cible,
        voeux: String(body.voeux ?? ""),
        parcours: base.parcours,
        projet: String(body.projet ?? ""),
        identite: base.identite,
      });
      return { projet };
    }
    if (etape === "preparer") {
      const dossier = await preparer(g.llm, { ...base, analyse: body.analyse, reponses: Array.isArray(body.reponses) ? body.reponses : [] });
      return { dossier };
    }
    if (etape === "questions") {
      const r = await questionsEntretien(g.llm, base);
      return g.essai ? { ...r, questions: r.questions.slice(0, 5), essai: true } : r;
    }
    return await retourEntretien(g.llm, { ...base, question: String(body.question ?? ""), reponse: String(body.reponse ?? "") });
  };
  // Pendant les essais (administrateur), la reponse porte aussi son cout reel.
  return keepAlive(async () => {
    const r = await travail();
    return g.admin && g.mesures.length ? { ...r, cout: g.mesures } : r;
  }, g.rendre);
});
