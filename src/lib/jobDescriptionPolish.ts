// 20/12/2026 : descriptions d'offres lisibles, pour toutes les sources.
//
// Constat (base go4job, offres actives) : plusieurs sources mettent en tête de
// la description leur propre bandeau (nom du site, titre répété, entreprise ·
// ville, « Postuler par mail »), utilisent des emojis comme puces ou comme
// intitulés (✅, 🎯, 📋…), mettent leurs intitulés dans des tableaux de mise
// en page, ou ne donnent qu'un extrait coupé au milieu d'une phrase. Ce module
// range tout cela à l'affichage, sans rien écrire dans la base et sans jamais
// inventer de contenu : il retire seulement ce qui répète l'en-tête de la page,
// et met en forme ce qui est déjà là.

import { FACT_LINE, MD_HEADING, formatPlainDescriptionToHtml, formatSourceHtml } from "./jobDescriptionFormat";

export type DescriptionContext = {
  title?: string | null;
  company?: string | null;
  location?: string | null;
  contract?: string | null;
  sourceName?: string | null;
};

export type FormattedDescription = {
  html: string;
  /** La source n'a donné qu'un extrait : la page propose l'annonce complète. */
  truncated: boolean;
};

// Intitulés reconnus derrière un emoji (« 🎯 Votre mission … »). Liste fermée :
// un groupe de mots absent de cette liste ne devient jamais un intitulé.
const EMOJI_HEADINGS = [
  "description du poste",
  "description de l'offre",
  "description",
  "votre mission",
  "vos missions",
  "missions principales",
  "missions du poste",
  "mission principale",
  "missions",
  "mission",
  "responsabilités",
  "vos responsabilités",
  "activités principales",
  "tâches",
  "profil recherché",
  "profil du candidat",
  "votre profil",
  "profil",
  "compétences requises",
  "compétences",
  "qualifications requises",
  "qualifications",
  "savoir-être",
  "savoir-faire",
  "formation",
  "expérience",
  "conditions",
  "conditions de travail",
  "avantages",
  "ce que nous offrons",
  "ce que nous proposons",
  "rémunération",
  "dossier de candidature",
  "dossiers de candidature",
  "pièces à fournir",
  "composition du dossier",
  "comment postuler",
  "modalités de candidature",
  "informations complémentaires",
  "à propos de l'entreprise",
  "à propos",
  "l'entreprise",
  "le poste",
  "about the role",
  "responsibilities",
  "requirements",
  "benefits",
  "how to apply",
].sort((a, b) => b.length - a.length);

const CHECK_BULLET = /[✅✔☑✓🔹🔸🔷🔶▪▫►▶➡👉➤➜]\uFE0F?/gu;
const PICTO = /(?:\p{Extended_Pictographic}\uFE0F?(?:\u200D\p{Extended_Pictographic}\uFE0F?)*)+/gu;
const NOT_PICTO = /[©®™]/u;

const DEADLINE_RE = /^((?:date\s+)?limite(?:\s+de\s+(?:candidature|dépôt))?|deadline|closing date)\s*:?\s*(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})/i;

function norm(text: string | null | undefined): string {
  return (text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** « Projobivoire RSS » -> « projobivoire » ; « Adzuna (API/Partner) » -> « adzuna ». */
function brandOf(sourceName: string | null | undefined): string {
  return norm(sourceName)
    .replace(/^www\./, "")
    .replace(/\.(com|org|net|fr|ci|sn|io|co|app|info|africa)\b/g, " ")
    .replace(/\(.*?\)/g, " ")
    .replace(/\b(rss|api|xml|feed|portal|partner|flux|ci|ng)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const FILLER_WORDS = /\b(recrutement|recruitment|recrute|offre d'emploi|offres d'emploi|job offer|emploi|jobs?|h\/f|f\/h|m\/f)\b/g;

/**
 * Ce qui reste d'un texte quand on retire le titre, l'entreprise, la ville,
 * la marque de la source et la ponctuation de bandeau. Presque rien : c'est
 * une ligne d'en-tête qui répète la page.
 */
function remainderAfterHeader(text: string, ctx: DescriptionContext): string {
  let t = ` ${norm(text)} `;
  const pieces = [ctx.title, ctx.company, ctx.location, brandOf(ctx.sourceName)]
    .map((p) => norm(p))
    .filter((p) => p.length >= 2)
    .sort((a, b) => b.length - a.length);
  for (const piece of pieces) t = t.split(piece).join(" ");
  // La ville seule (« Abidjan » dans « Abidjan (Koumassi) ») et ses parenthèses.
  const city = norm(ctx.location).split(/[,(]/)[0]?.trim();
  if (city && city.length >= 3) t = t.split(city).join(" ");
  return t
    .replace(FILLER_WORDS, " ")
    .replace(/\(\s*[^)]{0,30}\)/g, " ")
    .replace(/[·•|—–\-,:;()/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isHeaderLine(text: string, ctx: DescriptionContext): boolean {
  const t = text.trim();
  if (!t) return true;
  if (t.length > 220) return false;
  if (/^(postuler|postulez|apply)\b[^.]{0,30}$/i.test(t)) return true;
  // Une vraie phrase (« X recrute un … pour … ») n'est jamais un bandeau.
  if (/\b(recrute|recherche|is hiring|is looking|is searching)\b/i.test(t) && t.length > 60) return false;
  const rest = remainderAfterHeader(t, ctx);
  // Presque tout le texte répétait l'en-tête : « CDI » seul n'en est pas un.
  return rest.length < 12 && rest.length <= norm(t).length * 0.35;
}

// ---------------------------------------------------------------------------
// Texte brut
// ---------------------------------------------------------------------------

function stripLeadingHeader(text: string, ctx: DescriptionContext): string {
  const LIMIT = 450;
  let head = text.slice(0, LIMIT);
  const tail = text.slice(LIMIT);

  // « ProJobIvoire · Recrutement »
  head = head.replace(/(^|\n|:\s)\s*[\p{L}\d.&' -]{2,40}\s·\s(?:recrutement|recruitment|offre d'emploi)\s*/iu, "$1");

  const title = (ctx.title ?? "").trim();
  if (title.length >= 4) {
    const company0 = (ctx.company ?? "").trim();
    const companyPart = company0.length >= 2 ? `(?:\\s*[—–|]\\s*${escapeRegExp(company0)})?` : "";
    const cityPart = `(?:\\s*[—–|]\\s*[^\\s—–|·]+(?:\\s\\([^)]{0,30}\\))?)?`;
    const re = new RegExp(`${escapeRegExp(title)}${companyPart}${cityPart}`, "i");
    // Le titre répété en tête, éventuellement suivi de « — Entreprise — Ville ».
    // Seulement s'il n'est pas pris dans une phrase (« X recrute un <titre> »).
    const m = re.exec(head);
    if (m && m.index < 160) {
      const before = head.slice(Math.max(0, m.index - 12), m.index);
      if (!/\b(recrute|un|une|d'un|d'une|a|an)\s*$/i.test(before)) {
        head = head.slice(0, m.index) + " " + head.slice(m.index + m[0].length);
      }
    }
  }

  const company = (ctx.company ?? "").trim();
  if (company.length >= 2) {
    const re = new RegExp(`(^|\\s)${escapeRegExp(company)}\\s·\\s[^\\n\\p{Extended_Pictographic}]{1,60}?(?=\\s*(?:\\p{Extended_Pictographic}|\\n|$))`, "iu");
    head = head.replace(re, "$1");
  }

  head = head.replace(/\p{Extended_Pictographic}?\uFE0F?\s*Postuler\s+(?:par\s+(?:mail|e-mail|email)|en\s+ligne|ici)\b\s*/giu, " ");
  return (head + tail)
    .replace(/^[\s:·—–-]+/, "")
    .replace(/^description\s+(?:du\s+poste|de\s+l'offre)\s*:\s*/i, "")
    .trim();
}

function headingAtStart(segment: string): { heading: string; rest: string } | null {
  const lowered = norm(segment);
  for (const label of EMOJI_HEADINGS) {
    const nl = norm(label);
    if (lowered.startsWith(nl)) {
      const after = lowered.slice(nl.length);
      if (after && !/^[\s:.—–-]/.test(after)) continue; // « Missionnaire »
      // Longueur d'origine : la normalisation garde le même nombre de lettres.
      const heading = segment.slice(0, nl.length).trim();
      const rest = segment.slice(nl.length).replace(/^[\s:.—–-]+/, "").trim();
      return { heading, rest };
    }
  }
  return null;
}

/**
 * Les emojis deviennent de la structure : ✅ et ses cousins sont des puces,
 * les autres annoncent soit un intitulé connu (« 🎯 Votre mission »), soit une
 * information courte de la fiche (« 📍 Abidjan », « ⏳ Limite : 31/12/2026 »).
 */
function structureEmojis(text: string, ctx: DescriptionContext): string {
  if (!PICTO.test(text)) return text;
  PICTO.lastIndex = 0;

  const withBullets = text.replace(CHECK_BULLET, "\n- ");
  const segments = withBullets.split(PICTO);
  const markers = withBullets.match(PICTO) ?? [];
  const out: string[] = [segments[0] ?? ""];

  for (let i = 1; i < segments.length; i += 1) {
    const marker = markers[i - 1] ?? "";
    const raw = segments[i] ?? "";
    if (NOT_PICTO.test(marker)) {
      out.push(marker + raw);
      continue;
    }
    // Ce qui suit l'emoji jusqu'au prochain retour à la ligne ; le reste suit.
    const nl = raw.indexOf("\n");
    const first = (nl === -1 ? raw : raw.slice(0, nl)).trim();
    const after = nl === -1 ? "" : raw.slice(nl);
    if (!first) {
      out.push(after);
      continue;
    }

    const deadline = DEADLINE_RE.exec(first);
    if (deadline) {
      const label = /deadline|closing/i.test(deadline[1]) ? "Date limite" : "Date limite";
      const rest = first.slice(deadline[0].length).trim();
      out.push(`\n${FACT_LINE}${label} : ${deadline[2]}\n${rest}${after}`);
      continue;
    }

    const head = headingAtStart(first);
    if (head) {
      out.push(`\n${MD_HEADING}${head.heading}\n${head.rest}${after}`);
      continue;
    }

    // « 📄 CDD Ayimio International recrute … » : la pastille, puis la phrase.
    const company = (ctx.company ?? "").trim();
    const at = company.length >= 2 ? norm(first).indexOf(norm(company)) : -1;
    if (first.length > 70 && at > 0 && at <= 50) {
      const fact = first.slice(0, at).trim();
      out.push(`\n${FACT_LINE}${fact}\n${first.slice(at).trim()}${after}`);
      continue;
    }

    if (first.length <= 70 && !/[.!?]$/.test(first)) {
      out.push(`\n${FACT_LINE}${first}${after}`);
      continue;
    }
    out.push(`\n${first}${after}`);
  }
  return out.join("");
}

// « … boîte mail générique Rédiger, mettre en forme … Organiser les … » :
// une liste de missions dont les retours à la ligne ont disparu. On ne coupe
// que devant un verbe à l'infinitif en majuscule collé à un mot en minuscule,
// et seulement si le motif revient au moins trois fois.
const INFINITIVE_SPLIT = /(?<=[a-zàâäçéèêëîïôöûùüÿœ)])\s+(?=(?:[A-ZÀÂÉÈÊÎÔÛ][a-zàâäçéèêëîïôöûùüÿœ]+(?:er|ir|re))\b)/g;

function splitRunOnMissions(text: string): string {
  return text
    .split("\n")
    .map((line) => {
      if (line.length < 180 || line.startsWith("-") || line.startsWith(MD_HEADING) || line.startsWith(FACT_LINE)) return line;
      const parts = line.split(INFINITIVE_SPLIT);
      if (parts.length < 4) return line;
      return parts.map((p) => `- ${p.trim()}`).join("\n");
    })
    .join("\n");
}

// Mots qui ne terminent jamais une annonce : le texte a été coupé juste après.
const CUT_WORDS = new Set([
  "le", "la", "les", "l", "du", "de", "des", "d", "un", "une", "et", "ou", "à", "a", "au", "aux", "en", "pour",
  "avec", "sur", "par", "dans", "son", "sa", "ses", "votre", "vos", "notre", "nos", "the", "of", "and", "to",
  "for", "with", "in", "an", "our", "your",
]);

/** Retire la fin coupée d'un extrait (« … Planifier les », « Description du »). */
function trimCutTail(text: string): { text: string; truncated: boolean } {
  let t = text.trim();
  const ellipsis = /(\u2026|\.\.\.|\[…\])$/.test(t);
  const lastWord = norm(t.split(/\s+/).pop() ?? "").replace(/[^a-zàâäçéèêëîïôöûùüÿœ']/g, "");
  if (!ellipsis && !CUT_WORDS.has(lastWord)) return { text: t, truncated: false };
  t = t.replace(/(\u2026|\.\.\.|\[…\])$/, "").trim();
  // Coupe au dernier vrai bout de phrase ou de ligne.
  const lastStop = Math.max(t.lastIndexOf(". "), t.lastIndexOf(".\n"), t.lastIndexOf("! "), t.lastIndexOf("? "));
  const lastLine = t.lastIndexOf("\n");
  const cut = Math.max(lastStop + 1, lastLine);
  const tailText = t.slice(cut);
  // Une puce (✅) coupée : on garde l'élément, sans ses derniers mots vides.
  const inBullet = /[✅✔☑✓]\uFE0F?\s*[^✅✔☑✓]*$/u.test(t) && t.length - Math.max(t.lastIndexOf("✅"), t.lastIndexOf("✔")) < 120;
  if (!inBullet && cut > t.length * 0.5 && tailText.length < 200) {
    t = t.slice(0, cut).trim();
  } else {
    const lastCheck = Math.max(t.lastIndexOf("✅"), t.lastIndexOf("✔"), t.lastIndexOf("☑"));
    if (inBullet && lastCheck > 0) {
      const item = t.slice(lastCheck + 1).trim().split(/\s+/).filter((w) => !CUT_WORDS.has(norm(w)));
      // Un élément réduit à un ou deux mots n'apprend rien : on le laisse à la source.
      if (item.length < 3) return { text: t.slice(0, lastCheck).trim(), truncated: true };
    }
    let words = t.split(/\s+/);
    while (words.length > 1 && CUT_WORDS.has(norm(words[words.length - 1]))) words = words.slice(0, -1);
    t = `${words.join(" ")}…`;
  }
  return { text: t, truncated: true };
}


// « ## Position Overview The Project Manager leads… » : intitulé Markdown dont
// le retour à la ligne a disparu. L'intitulé s'arrête avant le premier mot qui
// commence la phrase (mot en majuscule suivi d'un mot en minuscule).
const SMALL_TITLE_WORDS = new Set(["of", "and", "the", "for", "to", "de", "du", "des", "la", "le", "les", "et", "à", "en", "d'", "l'"]);

const SENTENCE_STARTERS = new Set(["The", "A", "An", "We", "Our", "You", "Your", "This", "As", "In", "Le", "La", "Les", "L'", "Nous", "Vous", "Notre", "Votre", "Un", "Une", "En", "Dans"]);

function reflowInlineMarkdownHeadings(text: string): string {
  if (!/(^|\s)#{2,4}\s+\S/.test(text)) return text;
  return text.replace(/(?<=^|\s)#{2,4}\s+([^#\n]+)/g, (_m, rest: string) => {
    const lead = "";
    const words = rest.trim().split(/\s+/);
    let k = 0;
    while (
      k < words.length &&
      k < 8 &&
      !(k > 0 && SENTENCE_STARTERS.has(words[k])) &&
      (/^[A-ZÀ-Ý0-9]/.test(words[k]) || (k > 0 && SMALL_TITLE_WORDS.has(words[k].toLowerCase())))
    )
      k += 1;
    if (k === 0) return `${lead}${rest}`;
    const nextIsLower = k < words.length && /^[a-zà-ÿ]/.test(words[k]) && !SENTENCE_STARTERS.has(words[k - 1]);
    const headCount = nextIsLower && k >= 2 ? k - 1 : k;
    const heading = words.slice(0, headCount).join(" ").replace(/[:\s]+$/, "");
    const body = words.slice(headCount).join(" ").replace(/^[–:]\s*/, "");
    return `\n${MD_HEADING}${heading}\n${body}${/\s$/.test(rest) ? " " : ""}`;
  });
}

// « • Contribute … • Explore … » : puces gardées dans une ligne.
function reflowInlineBullets(text: string): string {
  const n = text.match(/\s•\s/g)?.length ?? 0;
  return n >= 2 ? text.replace(/\s•\s+/g, "\n- ") : text;
}

// « Employeur : X Métier(s) : Y Grade(s) : Z … » : une fiche à champs mise
// à plat. Un libellé = un mot en majuscule et jusqu'à quatre mots en minuscule.
const FIELD_LABEL = /(?<=^|\s)([A-ZÀ-Ý][\p{L}'’]*(?:\(s\))?(?:\s(?:[a-zà-ÿ'’][\p{L}'’]*(?:\(s\))?)){0,4})\s:\s/gu;

function reflowFieldRuns(text: string): string {
  return text
    .split("\n")
    .map((line) => {
      const hits = line.match(FIELD_LABEL);
      if (!hits || hits.length < 3) return line;
      return line.replace(FIELD_LABEL, (m) => `\n- ${m}`).replace(/^\n/, "");
    })
    .join("\n");
}

// Plusieurs phrases complètes, une par ligne, sans puce : c'était une liste.
function bulletSentenceLines(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((block) => {
      const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
      if (lines.length < 3) return block;
      const ok = lines.every((l) => l.length >= 15 && l.length <= 300 && /[.;!]$/.test(l) && !/^[-*•]/.test(l) && !l.startsWith(MD_HEADING) && !l.startsWith(FACT_LINE));
      return ok ? lines.map((l) => `- ${l}`).join("\n") : block;
    })
    .join("\n\n");
}

export function prepareSourceText(raw: string, ctx: DescriptionContext): { text: string; truncated: boolean } {
  let text = (raw ?? "").replace(/\r\n?/g, "\n").trim();
  // « …métallique.Dans le cadre… » : l'espace perdu après le point.
  text = text.replace(/([a-zàâäçéèêëîïôöûùüÿœ)])\.([A-ZÀÂÉÈÊÎÔÛ][a-zàâäçéèêëîïôöûùüÿœ])/g, "$1. $2");
  // Une adresse en gras au milieu d'une phrase n'est pas un intitulé.
  text = text.replace(/\*\*\s*([^\s*]+@[^\s*]+|https?:\/\/[^\s*]+)\s*\*\*/g, "$1");
  text = stripLeadingHeader(text, ctx);
  const cut = trimCutTail(text);
  text = structureEmojis(cut.text, ctx);
  text = reflowInlineMarkdownHeadings(text);
  text = reflowInlineBullets(text);
  text = reflowFieldRuns(text);
  text = bulletSentenceLines(text);
  text = splitRunOnMissions(text);
  return { text: text.replace(/\n{3,}/g, "\n\n").trim(), truncated: cut.truncated };
}

// ---------------------------------------------------------------------------
// HTML (source ou reconstruit)
// ---------------------------------------------------------------------------

const BLOCK_SELECTOR = "p,div,li,h1,h2,h3,h4,h5,h6,ul,ol,table,tr,td,th,blockquote,section,article";
const KNOWN_LABELS_NORM = new Set(EMOJI_HEADINGS.map(norm));

function textOf(el: Element): string {
  return (el.textContent ?? "").replace(/\s+/g, " ").trim();
}

function isLeafBlock(el: Element): boolean {
  return !el.querySelector(BLOCK_SELECTOR);
}

function renameTag(el: Element, tag: string): Element {
  const doc = el.ownerDocument;
  const next = doc.createElement(tag);
  for (const attr of Array.from(el.attributes)) next.setAttribute(attr.name, attr.value);
  while (el.firstChild) next.appendChild(el.firstChild);
  el.replaceWith(next);
  return next;
}

function unwrap(el: Element) {
  const parent = el.parentNode;
  if (!parent) return;
  while (el.firstChild) parent.insertBefore(el.firstChild, el);
  el.remove();
}

function removeEmpty(root: Element) {
  let changed = true;
  while (changed) {
    changed = false;
    root.querySelectorAll("p,div,span,li,ul,ol,td,tr,tbody,table,strong,b,em,i,h2,h3,h4,h5,h6,a").forEach((el) => {
      if (!textOf(el) && !el.querySelector("br,hr")) {
        el.remove();
        changed = true;
      }
    });
  }
  // <br> en tête ou en fin de bloc, et séries de <br>.
  root.querySelectorAll("br").forEach((br) => {
    const prev = br.previousSibling;
    if (!prev || (prev.nodeType === 1 && (prev as Element).tagName === "BR")) br.remove();
  });
}

function polishHtml(html: string, ctx: DescriptionContext): string {
  let doc: Document;
  try {
    doc = new DOMParser().parseFromString(`<div id="jd-root">${html}</div>`, "text/html");
  } catch {
    return html;
  }
  const root = doc.getElementById("jd-root");
  if (!root) return html;

  // 1. Tableaux de mise en page (une seule ligne : icône + intitulé) : on garde le contenu.
  Array.from(root.querySelectorAll("table")).reverse().forEach((table) => {
    const rows = table.querySelectorAll("tr");
    if (rows.length <= 1) unwrap(table);
  });
  root.querySelectorAll("tbody,thead,tr,td,th").forEach((el) => {
    if (!el.closest("table")) unwrap(el);
  });

  // 2. Le titre de l'offre est déjà en haut de la page.
  root.querySelectorAll("h1").forEach((h1) => {
    if (isHeaderLine(textOf(h1), ctx)) h1.remove();
    else renameTag(h1, "h3");
  });
  root.querySelectorAll("h5,h6").forEach((h) => renameTag(h, "h4"));
  root.querySelectorAll("h2").forEach((h) => renameTag(h, "h3"));

  // Intitulés reconstruits depuis le texte brut.
  root.querySelectorAll("p.jd-desc-heading").forEach((p) => {
    const h = renameTag(p, "h3");
    h.removeAttribute("class");
  });

  // 4. Fiche courte : un bloc fait seulement de petits morceaux (lieu, contrat,
  //    diplôme, date limite) devient une rangée de pastilles.
  const already = new Set([norm(ctx.contract), norm(ctx.location)].filter(Boolean));
  root.querySelectorAll("div,p").forEach((el) => {
    if (!el.isConnected) return;
    const kids = Array.from(el.children);
    if (kids.length < 3) return;
    if (!kids.every((k) => /^(SPAN|STRONG|B|EM|I)$/.test(k.tagName))) return;
    const loose = Array.from(el.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? "").trim());
    if (loose) return;
    const texts = kids.map(textOf);
    if (texts.some((t) => t.length > 70)) return;
    const ul = doc.createElement("ul");
    ul.setAttribute("class", "jd-facts");
    for (const t of texts) {
      if (!t || already.has(norm(t))) continue;
      const li = doc.createElement("li");
      li.textContent = DEADLINE_RE.test(t) ? t.replace(/^limite/i, "Date limite") : t;
      ul.appendChild(li);
    }
    if (ul.children.length) el.replaceWith(ul);
    else el.remove();
  });

  // 3. Bandeau d'en-tête de la source avant le vrai contenu. Un morceau en
  //    ligne (lien, gras) ne compte que s'il est seul dans son bloc : le nom de
  //    l'entreprise au milieu d'une phrase reste en place.
  const standalone = (el: Element) => {
    if (!/^(SPAN|A|STRONG|B)$/.test(el.tagName)) return true;
    const parent = el.parentElement;
    if (!parent) return false;
    return Array.from(parent.childNodes).every((n) => n.nodeType !== 3 || !(n.textContent ?? "").trim());
  };
  const leaves = Array.from(root.querySelectorAll("p,div,span,li,h3,h4,a,strong,b")).filter(
    (el) => isLeafBlock(el) && standalone(el) && !el.closest(".jd-facts")
  );
  for (const el of leaves) {
    if (!el.isConnected) continue;
    const t = textOf(el);
    if (/^H[34]$/.test(el.tagName)) break;
    if (t.length > 140 && !isHeaderLine(t, ctx)) break;
    if (isHeaderLine(t, ctx)) el.remove();
  }

  // 5. Intitulés en gras ou seuls sur leur ligne : « Comment postuler », « <strong>Profil :</strong> ».
  root.querySelectorAll("p,div").forEach((el) => {
    if (!el.isConnected || !isLeafBlock(el)) return;
    const t = textOf(el);
    if (!t || t.length > 70) return;
    const bare = norm(t.replace(/\s*:$/, ""));
    const onlyStrong = el.children.length === 1 && /^(STRONG|B)$/.test(el.children[0].tagName) && textOf(el.children[0]) === t;
    const next = el.nextElementSibling;
    const introducesList = t.endsWith(":") && Boolean(next && /^(UL|OL)$/.test(next.tagName));
    if (KNOWN_LABELS_NORM.has(bare) || introducesList || (onlyStrong && (t.endsWith(":") || t.length <= 50))) {
      const h = doc.createElement("h3");
      h.textContent = t.replace(/\s*:$/, "");
      el.replaceWith(h);
    }
  });

  // 6. Suite de courts paragraphes sous un intitulé : c'était une liste.
  const isHeading = (n: Element | null) => Boolean(n && /^H[2-4]$/.test(n.tagName));
  Array.from(root.querySelectorAll("*")).forEach((parent) => {
    const kids = Array.from(parent.children);
    let i = 0;
    while (i < kids.length) {
      if (kids[i].tagName !== "P") {
        i += 1;
        continue;
      }
      let j = i;
      while (j < kids.length && kids[j].tagName === "P") j += 1;
      const run = kids.slice(i, j);
      const texts = run.map(textOf);
      const shortItems = texts.every((t) => t.length > 0 && t.length <= 220 && !t.endsWith(":"));
      const afterHeading = isHeading(kids[i - 1] ?? null);
      if (run.length >= 3 && shortItems && (afterHeading || texts.every((t) => t.length <= 160))) {
        const ul = doc.createElement("ul");
        for (const p of run) {
          const li = doc.createElement("li");
          while (p.firstChild) li.appendChild(p.firstChild);
          ul.appendChild(li);
        }
        run[0].replaceWith(ul);
        run.slice(1).forEach((p) => p.remove());
      }
      i = j;
    }
  });

  // 6 bis. Une source range la phrase d'introduction (« … aura pour missions : »)
  //        dans une liste à part, après les missions. Une liste qui finit par
  //        « : » sans rien derrière elle introduit ce qui la précède : on la remet
  //        avant, en phrases. Sans rien avant, elle annonce la partie suivante.
  Array.from(root.querySelectorAll("ul,ol")).forEach((list) => {
    if (!list.isConnected || list.classList.contains("jd-facts") || list.closest("li")) return;
    const items = Array.from(list.children);
    if (!items.length || !textOf(items[items.length - 1]).endsWith(":")) return;
    const after = list.nextElementSibling;
    if (after && !isHeading(after)) return;
    let first: Element = list;
    let prev = list.previousElementSibling;
    if (prev && /^(UL|OL)$/.test(prev.tagName) && !prev.classList.contains("jd-facts")) {
      first = prev;
    } else {
      while (prev && prev.tagName === "P") {
        first = prev;
        prev = prev.previousElementSibling;
      }
    }
    const known = new Set<string>();
    for (let n: Element | null = first; n && n !== list; n = n.nextElementSibling) {
      (n.tagName === "P" ? [n] : Array.from(n.children)).forEach((el) => known.add(norm(textOf(el))));
    }
    for (const li of items) {
      if (known.has(norm(textOf(li)))) continue;
      const intro = doc.createElement("p");
      while (li.firstChild) intro.appendChild(li.firstChild);
      first.before(intro);
    }
    list.remove();
  });

  // 7. Date limite mise en avant.
  root.querySelectorAll("p,div,li,span").forEach((el) => {
    if (!el.isConnected || !isLeafBlock(el)) return;
    const t = textOf(el);
    if (t.length <= 80 && DEADLINE_RE.test(t) && !el.parentElement?.closest(".jd-deadline")) el.classList.add("jd-deadline");
  });

  // Une pastille qui répète le contrat ou la ville affichés en haut de la page.
  root.querySelectorAll(".jd-facts li").forEach((li) => {
    if (already.has(norm(textOf(li)))) li.remove();
  });

  // 8. Listes coupées par des lignes vides : une seule liste.
  root.querySelectorAll("ul,ol").forEach((list) => {
    if (!list.isConnected || list.classList.contains("jd-facts")) return;
    let next = list.nextElementSibling;
    while (next && next.tagName === list.tagName && !next.classList.contains("jd-facts")) {
      while (next.firstChild) list.appendChild(next.firstChild);
      const gone = next;
      next = next.nextElementSibling;
      gone.remove();
    }
  });

  removeEmpty(root);
  return root.innerHTML;
}

function looksLikeHtml(text: string): boolean {
  return /<(p|br|ul|ol|li|div|strong|b|h[1-6]|table|span)\b/i.test(text);
}

/**
 * Point d'entrée unique pour afficher une description d'offre, que la source
 * envoie du HTML ou du texte brut.
 */
export function formatJobDescription(raw: string | null | undefined, ctx: DescriptionContext = {}): FormattedDescription {
  const text = (raw ?? "").trim();
  if (!text) return { html: "", truncated: false };
  if (looksLikeHtml(text)) {
    const html = formatSourceHtml(text);
    // Un HTML coupé par la limite de taille finit sans balise fermante.
    const truncated = text.length >= 39000;
    return { html: polishHtml(html, ctx), truncated };
  }
  const prepared = prepareSourceText(text, ctx);
  const html = formatPlainDescriptionToHtml(prepared.text);
  return { html: polishHtml(html, ctx), truncated: prepared.truncated };
}
