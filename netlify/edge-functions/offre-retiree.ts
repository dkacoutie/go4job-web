// Offre retirée : vraie réponse 410 aux moteurs de recherche (26/12/2026).
//
// Constat du 26/12/2026 : Google a lu 816 fiches en 24 h, dont 505 qui n'existaient
// plus. Le site répondait 200 et Google devait ouvrir toute la page pour
// lire « noindex ». Un 410 lui fait oublier l'adresse sans perdre son temps, et évite
// à l'hébergeur de préparer une page pour rien.
//
// Règle qui compte : on ne dit « retirée » que si la base l'a confirmé. Base éteinte :
// 503, donc Google garde ses fiches et repasse. Base lente ou doute : la page normale.
//
// Ne tourne que pour les robots (filtre « netlify-agent-category » dans netlify.toml) :
// aucun visiteur ne passe par ici.

declare const Netlify: { env: { get(name: string): string | undefined } };

const OFFRE = /^\/offres\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i;
const ATTENTE_MS = 4000;

function page(titre: string, texte: string, status: number, entetes: Record<string, string> = {}): Response {
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${titre} | JobRadar</title></head><body><h1>${titre}</h1><p>${texte}</p><p><a href="/offres">Voir toutes les offres</a></p></body></html>`;
  return new Response(html, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", ...entetes } });
}

export default async function offreRetiree(request: Request): Promise<Response | undefined> {
  const id = new URL(request.url).pathname.match(OFFRE)?.[1];
  const base = Netlify.env.get("VITE_SUPABASE_URL")?.trim();
  const cle = Netlify.env.get("VITE_SUPABASE_ANON_KEY")?.trim();
  if (new URL(request.url).searchParams.has("essai")) return page("Essai", `id ${Boolean(id)}, base ${Boolean(base)}, cle ${Boolean(cle)}, categorie ${request.headers.get("netlify-agent-category")}`, 200);
  if (!id || !base || !cle) return undefined;

  try {
    // « select=id » : la réponse pèse quelques octets, pas le texte de l'offre.
    const reponse = await fetch(`${base}/rest/v1/rpc/jobradar_public_job_full?select=id`, {
      method: "POST",
      headers: { apikey: cle, authorization: `Bearer ${cle}`, "content-type": "application/json" },
      body: JSON.stringify({ p_id: id }),
      signal: AbortSignal.timeout(ATTENTE_MS),
    });
    if (reponse.status >= 500) {
      return page("Offre momentanément indisponible", "Le problème vient de chez nous. Reviens un peu plus tard.", 503, { "retry-after": "3600" });
    }
    if (!reponse.ok) return undefined;
    const lignes: unknown = await reponse.json();
    if (Array.isArray(lignes) && lignes.length === 0) {
      return page("Cette offre n'est plus en ligne", "Elle a été pourvue ou retirée.", 410);
    }
  } catch (erreur) {
    console.error("offre-retiree:", erreur);
  }
  return undefined;
}
