// Nom d'un site d'emploi tel qu'un visiteur peut le lire (26/12/2026).
// La base garde des noms de travail (« Projobivoire RSS », « Adzuna
// (API/Partner) », « RemoteYeah (RSS) — All ») : ils ne s'affichent jamais
// tels quels.

const TECHNIQUE = /\b(rss|api|xml|json|feed|flux|partner|talentsoft|join|externe|scraper|scraping|import|portal)\b/i;

// Noms écrits sans accent ou peu clairs dans la base.
const REMPLACE: Record<string, string> = {
  "ministere interieur": "Ministère de l'Intérieur",
  "ministere de l'economie et des finances": "Ministère de l'Économie et des Finances",
  "educarriere emploi": "Educarrière",
  "region pays de la loire": "Région Pays de la Loire",
  "departement des yvelines": "Département des Yvelines",
  "societe des grands projets": "Société des grands projets",
  "sorbonne universite": "Sorbonne Université",
  "aeroports de la cote d'azur": "Aéroports de la Côte d'Azur",
  "ars provence-alpes-cote d'azur": "ARS Provence-Alpes-Côte d'Azur",
  "fed africa cote d'ivoire": "Fed Africa",
};

function cle(nom: string): string {
  return nom
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’']/g, "'")
    .toLowerCase()
    .trim();
}

export function sourceLabel(nom: string | null | undefined): string | null {
  let t = (nom ?? "").replace(/\s+/g, " ").trim();
  if (!t || /\btest\b/i.test(t)) return null;
  // Précisions entre parenthèses : sigle technique ou code pays.
  t = t.replace(/\s*\(([^)]*)\)/g, (tout, dedans: string) => (TECHNIQUE.test(dedans) || /^[A-Z]{2}$/.test(dedans.trim()) ? "" : tout));
  // « Jobicy — RSS », « Empllo — Remote Jobs », « AGL — Sénégal » : le site d'abord.
  t = t.split(/\s+[—–]\s+/)[0];
  t = t.replace(/\s+careers?\s*-\s.*$/i, "");
  t = t
    .split(" ")
    .filter((mot) => !TECHNIQUE.test(mot))
    .join(" ")
    .replace(/\s+jobs$/i, (fin) => (/^reliefweb/i.test(t) ? "" : fin))
    .replace(/[\s—–-]+$/, "")
    .trim();
  if (!t) return null;
  return REMPLACE[cle(t)] ?? t;
}

// Fiche d'une personne connectée : seul le lien d'origine est connu.
const SITES: Array<[RegExp, string]> = [
  [/(^|\.)projobivoire\.com$/, "Projobivoire"],
  [/(^|\.)adzuna\./, "Adzuna"],
  [/(^|\.)himalayas\.app$/, "Himalayas"],
  [/(^|\.)nofluffjobs\.com$/, "NoFluffJobs"],
  [/(^|\.)(francetravail|pole-emploi)\.fr$/, "France Travail"],
  [/(^|\.)jobicy\.com$/, "Jobicy"],
  [/(^|\.)educarriere\.ci$/, "Educarrière"],
  [/(^|\.)agenceemploijeunes\.ci$/, "Agence Emploi Jeunes"],
  [/(^|\.)goafricaonline\.com$/, "Go Africa Online"],
  [/(^|\.)reliefweb\.int$/, "ReliefWeb"],
  [/(^|\.)myjobmag\.com$/, "MyJobMag"],
  [/(^|\.)remoteyeah\.com$/, "RemoteYeah"],
  [/(^|\.)vuejobs\.com$/, "VueJobs"],
  [/(^|\.)weworkremotely\.com$/, "We Work Remotely"],
  [/(^|\.)emploi-territorial\.fr$/, "Emploi Territorial"],
  [/(^|\.)novojob\.com$/, "Novojob"],
];

/** « https://projobivoire.com/jobs/… » -> « Projobivoire » ; site inconnu : son nom de domaine. */
export function siteLabel(url: string | null | undefined): string | null {
  try {
    const u = new URL((url ?? "").trim());
    if (!/^https?:$/.test(u.protocol)) return null;
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    return SITES.find(([re]) => re.test(host))?.[1] ?? (host || null);
  } catch {
    return null;
  }
}
