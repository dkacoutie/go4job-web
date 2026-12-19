// src/lib/taxonomy.ts
// Taxonomie v1 FR+EN (petite mais efficace). On enrichira au fur et à mesure.

export type Taxonomy = {
  skills: Record<string, string[]>; // canonical -> synonyms (FR+EN + variantes)
  roles: Record<string, string[]>; // canonical -> synonyms
};

export const taxonomyV1: Taxonomy = {
  skills: {
    // DATA / BI
    sql: ["sql", "postgres", "postgresql", "mysql", "mssql", "sql server", "t-sql"],
    "power bi": ["power bi", "powerbi", "pbi", "dax", "power query"],
    excel: ["excel", "ms excel", "microsoft excel", "tableur", "vba"],
    tableau: ["tableau", "tableau software"],
    python: ["python", "py", "pandas", "numpy"],
    "data analysis": ["data analysis", "analyse de données", "analyse des données", "analytics", "reporting"],

    // DEV
    javascript: ["javascript", "js", "ecmascript"],
    typescript: ["typescript", "ts"],
    react: ["react", "reactjs", "react.js"],
    "node.js": ["node", "nodejs", "node.js"],
    api: ["api", "rest", "rest api", "graphql"],

    // PM / AGILE
    "project management": ["project management", "gestion de projet", "gestion de projets", "pm"],
    scrum: ["scrum", "scrum master", "scrum mastering"],
    agile: ["agile", "agilité", "agile methodology", "méthode agile", "kanban"],

    // FINANCE / SALES (exemples)
    accounting: ["accounting", "comptabilité", "compta"],
    sales: ["sales", "vente", "ventes", "business development", "bd", "commercial"],
  },

  roles: {
    // DATA
    "data analyst": [
      "data analyst",
      "analyste data",
      "analyste de données",
      "analyste données",
      "bi analyst",
      "analyste bi",
    ],
    "data engineer": ["data engineer", "ingénieur data", "ingenieur data", "data pipeline engineer"],

    // DEV
    "frontend developer": [
      "frontend developer",
      "front-end developer",
      "développeur front-end",
      "developpeur front end",
      "développeur frontend",
    ],
    "full stack developer": [
      "full stack developer",
      "fullstack developer",
      "développeur fullstack",
      "developpeur full stack",
    ],

    // PM
    "project manager": [
      "project manager",
      "chef de projet",
      "cheffe de projet",
      "pm",
      "gestionnaire de projet",
      "programme manager",
      "program manager",
    ],
    "product manager": ["product manager", "chef de produit", "product owner", "po"],

    // FINANCE / SALES
    accountant: ["accountant", "comptable", "responsable comptable"],
    "sales representative": ["sales representative", "commercial", "chargé commercial", "charge commercial", "sales exec"],
  },
};

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Remplace les synonymes FR/EN par leurs formes "canoniques".
 * Ex: "chef de projet" -> "project manager", "powerbi" -> "power bi"
 */
type CompiledVariant = { v: string; canonical: string; re: RegExp };
const compiledByTaxonomy = new WeakMap<Taxonomy, CompiledVariant[]>();
const canonicalCache = new Map<string, string>();
const CANONICAL_CACHE_MAX = 3000;

// Les expressions sont préparées une seule fois par taxonomie, au lieu d'être
// recréées pour chaque offre (c'est ce qui figeait la page des offres).
function compiledVariants(tax: Taxonomy): CompiledVariant[] {
  const hit = compiledByTaxonomy.get(tax);
  if (hit) return hit;
  const list: CompiledVariant[] = [];
  const add = (dict: Record<string, string[]>) => {
    for (const [canonical, syns] of Object.entries(dict)) {
      const variants = [canonical, ...(syns ?? [])]
        .map((x) => x.toLowerCase().trim())
        .filter(Boolean);
      for (const v of variants) {
        // Remplace uniquement sur frontières de mots (évite les collisions)
        list.push({ v, canonical, re: new RegExp(`\\b${escapeRegExp(v)}\\b`, "g") });
      }
    }
  };
  // Ordre important : rôles puis skills
  add(tax.roles);
  add(tax.skills);
  compiledByTaxonomy.set(tax, list);
  return list;
}

export function canonicalizeText(input: string, tax: Taxonomy = taxonomyV1): string {
  const source = (input ?? "").toLowerCase();
  const useCache = tax === taxonomyV1;
  if (useCache) {
    const cached = canonicalCache.get(source);
    if (cached !== undefined) return cached;
  }

  let text = source;
  for (const { v, canonical, re } of compiledVariants(tax)) {
    // Sans le mot dans le texte, l'expression ne peut rien trouver : on passe.
    if (!text.includes(v)) continue;
    re.lastIndex = 0;
    text = text.replace(re, canonical);
  }

  if (useCache) {
    if (canonicalCache.size >= CANONICAL_CACHE_MAX) {
      const first = canonicalCache.keys().next().value;
      if (first !== undefined) canonicalCache.delete(first);
    }
    canonicalCache.set(source, text);
  }
  return text;
}
