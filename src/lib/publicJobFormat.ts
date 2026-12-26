import { sourceLabel } from "./sourceLabel";

// JR-0131 : formatage partagé entre PublicOffersPreviewPage (liste) et
// PublicJobDetailPage (fiche publique par offre) — évite de dupliquer ces
// deux fonctions, qui existaient jusqu'ici uniquement dans
// PublicOffersPreviewPage.tsx.

export type SalaryFields = {
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string | null;
  salary_period: string | null;
};

export function formatSalary(job: SalaryFields): string | null {
  if (!job.salary_min && !job.salary_max) return null;
  const currency = job.salary_currency ?? "";
  const period = job.salary_period ? ` / ${job.salary_period}` : "";
  if (job.salary_min && job.salary_max && job.salary_min !== job.salary_max) {
    return `${job.salary_min.toLocaleString("fr-FR")} – ${job.salary_max.toLocaleString("fr-FR")} ${currency}${period}`.trim();
  }
  const value = job.salary_min ?? job.salary_max;
  return `${value?.toLocaleString("fr-FR")} ${currency}${period}`.trim();
}

export function formatRelativeDate(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const diffMs = Date.now() - date.getTime();
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  if (diffHours < 1) return "à l'instant";
  if (diffHours < 24) return `il y a ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `il y a ${diffDays} j`;
  return date.toLocaleDateString("fr-FR");
}

/**
 * Nettoie le type de contrat tel que les sites sources le donnent
 * ("CDD,Emploi", "STAGE DE QUALIFICATION", "Emploi"...). "Emploi" seul ne
 * dit rien au lecteur : on le retire.
 */
export function formatContract(raw: string | null): string | null {
  if (!raw) return null;
  const parts = raw
    .split(/[,;/]/)
    .map((p) => p.trim())
    .filter((p) => p && p.toLowerCase() !== "emploi");
  if (parts.length === 0) return null;
  const first = parts[0];
  const isShout = first === first.toUpperCase() && first.length > 4;
  const label = isShout ? first.charAt(0) + first.slice(1).toLowerCase() : first;
  return translateContract(label.replace(/^Interim$/i, "Intérim"));
}

/** Date lisible : "posté le 9 décembre". */
export function formatLongDate(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

// ---------------------------------------------------------------------------
// Refonte 19/12/2026 : lisibilité des titres reçus des sites sources.
// Affichage seulement : rien n'est modifié dans la base.
// ---------------------------------------------------------------------------

const CONTRACT_EN: Record<string, string> = {
  permanent: "CDI",
  contract: "CDD",
  "fixed-term": "CDD",
  temporary: "Intérim",
  internship: "Stage",
  "full-time": "Temps plein",
  full_time: "Temps plein",
  "part-time": "Temps partiel",
  part_time: "Temps partiel",
  freelance: "Freelance",
  volunteer: "Bénévolat",
};

/** Traduit les types de contrat anglais (« permanent », « contract »…). */
export function translateContract(label: string | null): string | null {
  if (!label) return null;
  return CONTRACT_EN[label.trim().toLowerCase()] ?? label;
}

function isMostlyUppercase(text: string) {
  const letters = text.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, "");
  if (letters.length < 8) return false;
  const upper = letters.replace(/[^A-ZÀ-ÖØ-Þ]/g, "").length;
  return upper / letters.length > 0.8;
}

const SMALL_WORDS = new Set(["de", "du", "des", "la", "le", "les", "et", "en", "au", "aux", "un", "une", "sur", "par", "pour", "à", "a", "d", "l"]);

function softenUppercase(text: string) {
  // Garde les sigles courts (H/F, RH, CDI, BTP…) et met le reste en minuscules.
  const lowered = text
    .split(/(\s+)/)
    .map((word) => {
      const bare = word.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, "");
      if (/\//.test(word)) return word;
      if (bare.length <= 3 && !SMALL_WORDS.has(bare.toLowerCase())) return word;
      return word.toLowerCase();
    })
    .join("");
  return lowered.charAt(0).toUpperCase() + lowered.slice(1);
}

/**
 * Titre lisible : retire une date collée au début (« 18/12/2026 – … »), sépare
 * « Poste — Entreprise — Ville » quand la source met tout dans le titre, et
 * adoucit les titres écrits tout en majuscules.
 */
export function cleanJobTitle(
  rawTitle: string | null | undefined,
  rawCompany?: string | null
): { title: string; company: string | null } {
  let title = (rawTitle ?? "").trim();
  let company = rawCompany?.trim() || null;
  // Certaines sources mettent leur nom de travail à la place de l'employeur
  // (« SPIE (Talentsoft) », « AGL — Sénégal (RSS) »).
  if (company && /\((?:rss|api|xml|feed|talentsoft|join|externe)\)$/i.test(company)) company = sourceLabel(company);
  title = title.replace(/^\d{1,2}\/\d{1,2}\/\d{2,4}\s*[–—-]\s*/, "");
  const parts = title.split(/\s+—\s+/).map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    title = parts[0];
    if (!company) company = parts[1];
  }
  if (isMostlyUppercase(title)) title = softenUppercase(title);
  return { title: title || "Offre d'emploi", company };
}
