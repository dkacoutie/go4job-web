// Annonces reçues des sources : HTML nettoyé et annonces d'essai écartées (30/12/2026).
//
// Constat : une source a publié une annonce d'essai dont la description contenait un
// cadre invisible (iframe) vers une page extérieure. La collecte gardait le HTML tel
// quel. Le site le nettoie déjà à l'affichage (src/lib/jobDescriptionFormat.ts) ; ici on
// ne garde plus rien d'actif en base, pour toutes les sources et tous les pays.
//
// Méthode : une liste de balises permises, la même que celle du site. Chaque balise gardée
// est réécrite avec ses seuls attributs permis, et tout autre « < » devient « &lt; ».
// Le résultat ne dépend donc pas d'une liste d'attaques connues.

const PERMISES = new Set([
  "p", "br", "strong", "b", "em", "i", "u", "ul", "ol", "li", "a", "span", "div",
  "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "table", "thead", "tbody", "tr", "td", "th",
  "hr", "sub", "sup", "code", "pre",
]);

// Retirées avec tout ce qu'elles contiennent.
const AVEC_CONTENU = new Set([
  "script", "style", "iframe", "noscript", "object", "template", "svg", "math", "title", "textarea",
  "xmp", "noembed", "noframes", "applet", "audio", "video",
]);

// Balises connues, retirées en gardant leur texte. Un nom inconnu (« <BAC+2> ») est du texte.
const RETIREES = new Set([
  "a", "abbr", "acronym", "address", "area", "article", "aside", "base", "bdi", "bdo", "big", "body", "button",
  "canvas", "caption", "center", "cite", "col", "colgroup", "data", "datalist", "dd", "del", "details", "dfn",
  "dialog", "dir", "dl", "dt", "embed", "fieldset", "figcaption", "figure", "font", "footer", "form", "frame",
  "frameset", "head", "header", "hgroup", "html", "img", "input", "ins", "kbd", "label", "legend", "link",
  "main", "map", "mark", "marquee", "menu", "meta", "meter", "nav", "nobr", "optgroup", "option", "output",
  "param", "picture", "progress", "q", "rp", "rt", "ruby", "s", "samp", "search", "section", "select", "slot",
  "small", "source", "strike", "summary", "tfoot", "time", "track", "tt", "var", "wbr",
]);

// Ce qui peut agir chez un visiteur, au contraire d'une image ou d'une mise en forme.
const ACTIVES = new Set(["script", "iframe", "object", "embed", "applet", "svg", "math", "form", "base", "meta", "link", "frame", "frameset"]);

export type HtmlNettoye = { html: string; actif: boolean };

function decoder(valeur: string): string {
  return valeur
    .replace(/&#x([0-9a-f]+);?/gi, (_m, c) => lettre(Number.parseInt(c, 16)))
    .replace(/&#(\d+);?/g, (_m, c) => lettre(Number.parseInt(c, 10)))
    .replace(/&colon;/gi, ":")
    .replace(/&(tab|newline);/gi, "")
    .replace(/&amp;/gi, "&");
}

function lettre(code: number): string {
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
}

function lienPermis(valeur: string): boolean {
  // Les navigateurs ignorent les espaces et caractères de contrôle dans « java script: ».
  // deno-lint-ignore no-control-regex
  const lien = decoder(valeur).replace(/[\u0000-\u0020\u007f-\u00a0\u200b-\u200f\u2028\u2029\ufeff]/g, "");
  const protocole = /^([^/?#]*?):/.exec(lien)?.[1];
  return protocole === undefined || /^(https?|mailto|tel)$/i.test(protocole);
}

const ATTRIBUT = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

/** Fin de la balise ouverte en `debut`, guillemets compris ; -1 si elle ne se ferme pas. */
function finDeBalise(html: string, debut: number): number {
  let guillemet = "";
  if (html.lastIndexOf(">") < debut) return -1;
  for (let i = debut; i < html.length; i += 1) {
    const c = html[i];
    if (guillemet) {
      if (c === guillemet) guillemet = "";
    } else if ((c === '"' || c === "'") && /=\s*$/.test(html.slice(Math.max(debut, i - 8), i))) {
      guillemet = c;
    } else if (c === ">") {
      return i;
    }
  }
  return -1;
}

/** HTML d'une source réduit aux balises permises. Un HTML déjà propre ressort à l'identique. */
export function nettoyerHtml(html: string): HtmlNettoye {
  let sortie = "";
  let actif = false;
  let i = 0;
  while (i < html.length) {
    const ouvrant = html.indexOf("<", i);
    if (ouvrant < 0) {
      sortie += html.slice(i);
      break;
    }
    sortie += html.slice(i, ouvrant);

    if (html.startsWith("<!--", ouvrant)) {
      const fin = html.indexOf("-->", ouvrant + 4);
      i = fin < 0 ? html.length : fin + 3;
      continue;
    }
    if (/^<[!?]/.test(html.slice(ouvrant, ouvrant + 2))) {
      const fin = html.indexOf(">", ouvrant);
      i = fin < 0 ? html.length : fin + 1;
      continue;
    }

    const nom = /^<(\/?)([a-zA-Z][^\s/>]*)/.exec(html.slice(ouvrant, ouvrant + 80));
    const balise = nom?.[2].toLowerCase() ?? "";
    const connue = PERMISES.has(balise) || RETIREES.has(balise) || AVEC_CONTENU.has(balise);
    const fin = connue ? finDeBalise(html, ouvrant + nom![0].length) : -1;
    if (!nom || !connue || fin < 0) {
      // « < 5 ans », « <BAC+2> » ou balise jamais fermée : du texte.
      if (connue && ACTIVES.has(balise)) actif = true;
      sortie += "&lt;";
      i = ouvrant + 1;
      continue;
    }

    const fermante = nom[1] === "/";
    const attributs = html.slice(ouvrant + nom[0].length, fin);
    i = fin + 1;
    if (ACTIVES.has(balise)) actif = true;

    if (AVEC_CONTENU.has(balise)) {
      if (!fermante && !/\/\s*$/.test(attributs)) {
        const cloture = new RegExp(`</${balise}\\b[^>]*>`, "i").exec(html.slice(i));
        if (cloture) i += cloture.index + cloture[0].length;
      }
      continue;
    }
    if (!fermante && /(?:^|[\s/"'])on[a-z]{3,}\s*=/i.test(attributs)) actif = true;
    if (!PERMISES.has(balise)) continue;
    if (fermante) {
      sortie += `</${nom[2]}>`;
      continue;
    }

    let gardes = "";
    for (const m of attributs.matchAll(ATTRIBUT)) {
      const attribut = m[1].toLowerCase();
      const valeur = m[2] ?? m[3] ?? m[4] ?? "";
      if (attribut === "href" && balise === "a") {
        if (lienPermis(valeur)) gardes += ` href="${echapper(valeur)}"`;
        else actif = true;
      } else if (attribut === "class" && valeur) {
        gardes += ` class="${echapper(valeur)}"`;
      }
    }
    sortie += `<${nom[2]}${gardes}${/\/\s*$/.test(attributs) ? " /" : ""}>`;
  }
  return { html: sortie, actif };
}

function echapper(valeur: string): string {
  return valeur.replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// --- Annonces d'essai ---------------------------------------------------------------
//
// Règle prudente : un vrai poste ne doit jamais disparaître. Il faut toujours un texte
// presque vide ET un titre qui se présente lui-même comme un essai :
//  - le titre n'a que des mots d'essai (« Test », « Offre test 2 ») ;
//  - ou il dit « offre test » et parle d'attaque, ou son texte contenait du code actif.
// « Testeur », « Test Engineer », « Technicien essais » gardent toujours un mot de métier.
// Une vraie offre courte avec du code actif est nettoyée, jamais écartée.

const TEXTE_COURT = 200;
const MOT_ESSAI = /^(?:tests?|essais?|dummy|lorem|asdf|qwerty)$/;
const MOT_NEUTRE = /^(?:offres?|annonces?|emplois?|postes?|jobs?|demo|lorem|ipsum|de|d|du|des|le|la|les|l|un|une|a|the|for|pour|ne|pas|postuler|repondre|ci|xss|\d+)$/;
const OFFRE_ESSAI = /\b(?:(?:offres?|annonces?) (?:de |d )?(?:tests?|essais?)|(?:tests?|essais?) (?:d )?(?:offres?|annonces?))\b/;
const ATTAQUE = /\b(?:xss|sqli|csrf|ssrf|injection|payload|alert 1)\b/;

export function estAnnonceEssai(titre: string | null | undefined, texte: string | null | undefined, actif: boolean): boolean {
  const mots = (titre ?? "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim();
  if (!mots || (texte ?? "").replace(/\s+/g, " ").trim().length >= TEXTE_COURT) return false;
  const liste = mots.split(" ");
  if (!liste.some((m) => MOT_ESSAI.test(m))) return false;
  if (liste.every((m) => MOT_ESSAI.test(m) || MOT_NEUTRE.test(m))) return true;
  return OFFRE_ESSAI.test(mots) && (actif || ATTAQUE.test(mots));
}

// --- Passage commun à toutes les sources ----------------------------------------------

type Ligne = {
  external_id?: string;
  title?: string | null;
  description_html?: string | null;
  description_text?: string | null;
  job_json?: unknown;
};

const BALISE_ACTIVE = /<\s*\/?\s*(?:script|iframe|object|embed|applet|svg|math|form|base|meta|link|frame|frameset|style|img|video|audio)\b|<[^>]*\son[a-z]{3,}\s*=|javascript\s*:/i;

function nettoyerCopie(valeur: unknown): unknown {
  if (typeof valeur === "string") return BALISE_ACTIVE.test(valeur) ? nettoyerHtml(valeur).html : valeur;
  if (Array.isArray(valeur)) return valeur.map(nettoyerCopie);
  if (valeur && typeof valeur === "object") {
    return Object.fromEntries(Object.entries(valeur).map(([cle, v]) => [cle, nettoyerCopie(v)]));
  }
  return valeur;
}

function enTexte(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/\s+/g, " ").trim();
}

/** À appeler juste avant d'écrire des offres : lignes nettoyées, essais retirés. */
export function preparerAnnonces<T extends Ligne>(lignes: T[]): { lignes: T[]; essais: string[]; nettoyees: string[] } {
  const gardees: T[] = [];
  const essais: string[] = [];
  const nettoyees: string[] = [];
  for (const ligne of lignes) {
    const propre = { ...ligne };
    let actif = false;
    if (typeof ligne.description_html === "string") {
      const net = nettoyerHtml(ligne.description_html);
      propre.description_html = net.html;
      actif = net.actif;
    }
    if (typeof ligne.description_text === "string" && BALISE_ACTIVE.test(ligne.description_text)) {
      const net = nettoyerHtml(ligne.description_text);
      propre.description_text = net.html;
      actif ||= net.actif;
    }
    if (ligne.job_json) propre.job_json = nettoyerCopie(ligne.job_json);

    const texte = [propre.description_text ?? "", enTexte(propre.description_html ?? "")]
      .reduce((a, b) => (b.length > a.length ? b : a));
    if (estAnnonceEssai(ligne.title, texte, actif)) {
      essais.push(ligne.external_id ?? "");
      continue;
    }
    if (actif) nettoyees.push(ligne.external_id ?? "");
    gardees.push(propre);
  }
  if (essais.length || nettoyees.length) {
    console.warn("annonces_suspectes", JSON.stringify({ essais, code_actif_retire: nettoyees }));
  }
  return { lignes: gardees, essais, nettoyees };
}
