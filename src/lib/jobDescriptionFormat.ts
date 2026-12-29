import DOMPurify from "dompurify";
import { contactEcrit } from "./contactEcrit";

/**
 * Normalisation et rendu sécurisé des descriptions d'offres JobRadar.
 *
 * Deux entrées possibles selon la source :
 * - du HTML déjà fourni par la source (description_html / job_json) : on le
 *   sanitize et on l'affiche tel quel, sans y ajouter de structure inventée.
 * - du texte brut (description_text / official_desc) : la majorité des
 *   sources (France Travail, Adzuna, Emploi.ci, Emploi Senegal, ...) ne
 *   fournissent aucun HTML. Ce texte peut contenir des marqueurs de
 *   structure réels (retours a la ligne, puces "-", "*", "•", intitules de
 *   rubrique suivis de ":") qui doivent etre reconnus et rendus, sans
 *   jamais inventer de rubrique absente du texte source.
 *
 * Tout HTML produit ici, qu'il vienne de la source ou de ce normaliseur,
 * passe par le meme sanitizer strict avant affichage.
 */

const ALLOWED_TAGS = [
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "ul",
  "ol",
  "li",
  "a",
  "span",
  "div",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "blockquote",
  "table",
  "thead",
  "tbody",
  "tr",
  "td",
  "th",
  "hr",
  "sub",
  "sup",
  "code",
  "pre",
];

const ALLOWED_ATTR = ["href", "class"];

/** Sanitize un HTML de source externe (déjà structuré) avant affichage. */
export function sanitizeHtmlBasic(html: string): string {
  const clean = DOMPurify.sanitize(html ?? "", {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
  });

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(clean, "text/html");
    doc.body.querySelectorAll("a").forEach((el) => {
      el.setAttribute("rel", "noopener noreferrer");
      el.setAttribute("target", "_blank");
    });
    return doc.body.innerHTML;
  } catch {
    return clean;
  }
}

// Fin de bloc HTML (paragraphe, ligne de liste, titre, saut de ligne...) :
// textContent colle les blocs entre eux ("Contrat : CDIDescription du poste").
// On ajoute une espace apres chaque fin de bloc avant d'extraire le texte, pour
// que les extraits (meta description, apercu de partage, schema JobPosting)
// restent lisibles.
const BLOCK_END_TAG = /<(br|hr|\/(p|div|li|ul|ol|h[1-6]|tr|td|th|section|article|blockquote))\b[^>]*>/gi;

export function stripHtmlToText(html: string): string {
  try {
    const parser = new DOMParser();
    const spaced = (html ?? "").replace(BLOCK_END_TAG, "$& ");
    const doc = parser.parseFromString(spaced, "text/html");
    return (doc.body.textContent ?? "").replace(/\s+/g, " ").trim();
  } catch {
    return (html ?? "")
      .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
      .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "")
      .replace(/<\/?[^>]+(>|$)/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const URL_RE = /(https?:\/\/[^\s<>"')]+)/g;

/** Transforme les URLs nues d'un texte déjà échappé en liens sûrs. */
function linkifyEscaped(escapedText: string): string {
  return escapedText.replace(URL_RE, (url) => {
    // url provient du texte déjà échappé : les caractères &<>"' y sont déjà des entités,
    // donc `url` matché ici ne contient plus ces caractères actifs.
    const trimmed = url.replace(/[.,;:!?]+$/, "");
    const trailing = url.slice(trimmed.length);
    return `<a href="${trimmed}" rel="noopener noreferrer" target="_blank">${trimmed}</a>${trailing}`;
  });
}

const BULLET_RE = /^\s*([-*•▪‣●]|\d{1,2}[.)])\s+(.*)$/;

// Intitulés de rubrique connus, observés réellement dans les offres JobRadar
// (France Travail, Agence Emploi Jeunes, sources RSS internationales). Liste
// volontairement bornée : un intitulé absent de cette liste ne devient
// jamais un titre inventé, il reste un paragraphe normal.
const KNOWN_SECTION_LABELS = [
  "missions",
  "vos missions",
  "missions principales",
  // "principales missions" (ordre inverse) volontairement absent : cette
  // suite de mots apparaît aussi comme sous-chaîne de tournures courantes
  // ("vos principales missions"), qui deviendraient à tort une rubrique
  // coupée après "vos". "missions principales" couvre l'intitulé isolé.
  "profil",
  "profil recherché",
  "votre profil",
  "compétences",
  "compétences requises",
  "compétences techniques",
  "conditions",
  "conditions de travail",
  "ce que nous proposons",
  "ce que nous offrons",
  "avantages",
  "formation",
  "formation requise",
  "expérience",
  "expérience requise",
  "qualifications requises",
  "informations pratiques",
  "présentation du poste",
  "présentation de l'entreprise",
  "présentation du pôle",
  "à propos de l'entreprise",
  "à propos du poste",
  "à propos de la mission",
  "responsibilities",
  "requirements",
  "qualifications",
  "benefits",
  "what we offer",
  "about the role",
  "about you",
  "about us",
  "skills",
  "nice to have",
  // Intitulés observés sur les sources à champs structurés (Talentsoft et
  // similaires) : label suivi de ":" sur sa propre ligne (ou isolable par
  // reflowFlattenedSectionLabels), valeur en clair juste après.
  "domaine d'activités et famille de métier",
  "description du poste",
  "intitulé de poste",
  "intitulé du poste",
  "nature du contrat",
  "type de contrat",
  "durée du contrat",
  "temps de travail",
  "niveau de diplôme",
  "niveau d'études",
  "niveau d'étude",
  "expérience souhaitée",
  "expérience demandée",
  "salaire",
  "rémunération",
  "date de prise de poste",
  "date de début",
  "secteur d'activité",
  "lieu",
];

// Traité du plus long au plus court : évite qu'un intitulé court générique
// ("missions") ne capture prématurément une partie d'un intitulé plus long
// et plus précis ("vos missions", "missions principales").
const LABELS_BY_LENGTH_DESC = [...KNOWN_SECTION_LABELS].sort((a, b) => b.length - a.length);

// Repli "libellé collé à ce qui le PRÉCÈDE" (ex: "test.Profil recherché :")
// : un intitulé d'un seul mot y est trop risqué, il peut capturer la fin
// d'une tournure plus longue qui n'a rien à voir (ex: "missions" dans "Vos
// principales missions :" — la phrase se ferait couper après "principales").
// Le repli "libellé collé à ce qui le SUIT sur la même ligne" (ex:
// "Lieu : Rennes") n'a pas ce risque : il n'y a rien à regarder en arrière,
// donc les intitulés courts y restent admis.
const GLUE_BEFORE_LABELS = LABELS_BY_LENGTH_DESC.filter((label) => label.includes(" "));

function isKnownSectionLabel(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.endsWith(":") || trimmed.length > 70) return false;
  const label = trimmed.slice(0, -1).trim().toLowerCase();
  return KNOWN_SECTION_LABELS.includes(label);
}

type Block =
  | { type: "heading"; text: string }
  | { type: "list"; items: string[]; ordered: boolean }
  | { type: "facts"; items: string[] }
  | { type: "paragraph"; text: string };


// Marqueur interne (caractere invisible) qui signale une ligne d'intitule
// reconstruite a partir de Markdown aplati. Jamais affiche : retire au rendu.
export const MD_HEADING = "\u2063";

// Marqueur interne d'une ligne « fiche » courte (lieu, contrat, diplôme, date
// limite) reconnue devant un emoji par prepareSourceText. Jamais affiché.
export const FACT_LINE = "\u2064";

/**
 * Certaines sources envoient du Markdown dont les retours a la ligne ont ete
 * perdus : "### 2. MISSIONS PRINCIPALES La stagiaire participera..." ou
 * "**A. Assistance a la Direction**". Sans traitement, les "###" et "**"
 * s'affichent tels quels au milieu du texte. On les transforme en intitules
 * sur leur propre ligne. Pour "#", l'intitule s'arrete au premier mot qui
 * contient une minuscule (les intitules observes sont en capitales) ; s'il
 * n'y a aucun mot en capitales, on retire juste les "#".
 */
function reflowFlattenedMarkdown(text: string): string {
  if (!/(^|\s)#{1,4}\s|\*\*[^*\n]{2,160}\*\*/.test(text)) return text;

  let out = text.replace(/\*\*([^*\n]{2,160}?)\*\*/g, (_m, inner: string) => `\n${MD_HEADING}${inner.trim()}\n`);
  out = out.replace(/\*\*/g, "");

  out = out.replace(/(?<=^|\s)#{1,4}[ \t]+([^\n#]*)/g, (_m, rest: string, offset: number) => {
    // Garde l'espace de fin pour qu'un "###" suivant reste reconnaissable.
    const tail = /\s$/.test(rest) ? " " : "";
    const words = rest.trim().split(/\s+/);
    let n = 0;
    while (n < words.length && !/[a-zà-ÿ]/.test(words[n])) n += 1;
    const lead = offset === 0 ? "" : "\n";
    if (n === 0) return `${lead}${rest.trim()}${tail}`;
    const heading = words.slice(0, n).join(" ");
    const remainder = words.slice(n).join(" ");
    return `${lead}${MD_HEADING}${heading}${remainder ? `\n${remainder}` : ""}${tail}`;
  });

  return out;
}

/**
 * Segmente un texte déjà pourvu de vrais retours à la ligne (source qui les
 * préserve, ou texte réparé) en blocs paragraphe / liste / rubrique.
 */
function segmentLines(lines: string[]): Block[] {
  const blocks: Block[] = [];
  let paragraphBuf: string[] = [];
  let listBuf: string[] = [];
  let listOrdered = false;
  let factBuf: string[] = [];

  const flushFacts = () => {
    if (factBuf.length) {
      blocks.push({ type: "facts", items: factBuf });
      factBuf = [];
    }
  };

  const flushParagraph = () => {
    if (paragraphBuf.length) {
      blocks.push({ type: "paragraph", text: paragraphBuf.join(" ").trim() });
      paragraphBuf = [];
    }
  };
  const flushList = () => {
    if (listBuf.length) {
      blocks.push({ type: "list", items: listBuf, ordered: listOrdered });
      listBuf = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }

    if (line.startsWith(FACT_LINE)) {
      flushParagraph();
      flushList();
      const text = line.slice(FACT_LINE.length).trim();
      if (text) factBuf.push(text);
      continue;
    }
    flushFacts();

    if (line.startsWith(MD_HEADING)) {
      flushParagraph();
      flushList();
      const text = line.slice(MD_HEADING.length).replace(/\s*:$/, "").trim();
      if (text) blocks.push({ type: "heading", text });
      continue;
    }

    const bulletMatch = line.match(BULLET_RE);
    if (bulletMatch) {
      flushParagraph();
      listOrdered = /\d/.test(bulletMatch[1]);
      listBuf.push(bulletMatch[2].trim());
      continue;
    }

    if (isKnownSectionLabel(line)) {
      flushParagraph();
      flushList();
      blocks.push({ type: "heading", text: line.slice(0, -1).trim() });
      continue;
    }

    flushList();
    paragraphBuf.push(line);
  }

  flushParagraph();
  flushList();
  flushFacts();

  return blocks;
}

/**
 * Répare, avec une seule règle spécifique et vérifiée (pas une liste de
 * regex ad hoc), les blobs sans aucun retour à la ligne dans lesquels une
 * liste à puces a été aplatie : le motif " * item" reste identifiable même
 * après la perte des retours à la ligne (observé sur France Travail).
 * N'agit que si le motif apparaît au moins deux fois, pour éviter de couper
 * un texte contenant un astérisque isolé sans rapport avec une liste.
 */
function reflowFlattenedAsterisks(text: string): string {
  const occurrences = text.match(/\s\*\s+/g);
  if (!occurrences || occurrences.length < 2) return text;
  return text.replace(/\s\*\s+/g, "\n* ");
}

/**
 * Même logique que reflowFlattenedAsterisks, pour les listes à tirets
 * aplaties (ex: "- Aider à la pose - Préparer le matériel - Participer aux
 * raccordements", observé sur France Travail). Un tiret simple est trop
 * ambigu en français (mots composés, plages de dates/salaires, tiret
 * incise) pour être coupé partout : on ne coupe que devant un " - " suivi
 * d'une majuscule (convention observée dans toutes les listes réelles
 * échantillonnées), et seulement si le motif apparaît au moins trois fois,
 * pour rester nettement au-dessus du bruit d'un tiret isolé.
 */
function reflowFlattenedDashes(text: string): string {
  const DASH_ITEM_RE = /\s-\s+(?=[A-ZÀÂÄÇÉÈÊËÎÏÔÖÙÛÜ])/g;
  const occurrences = text.match(DASH_ITEM_RE);
  if (!occurrences || occurrences.length < 3) return text;
  return text.replace(DASH_ITEM_RE, "\n- ");
}

/**
 * Répare, avec la même prudence, les intitulés de rubrique connus lorsqu'ils
 * apparaissent au milieu d'un texte sans isolement propre (ex: "...test.
 * Profil recherché : Formation en..."). N'insère une coupure que devant/
 * après un intitulé de la liste fermée ci-dessus, jamais autour d'un mot
 * quelconque. Deux passes indépendantes : on isole le libellé de la phrase
 * qui le précède, puis du contenu qui le suit sur la même ligne, pour que
 * "Profil recherché :" devienne une ligne à lui seul (condition nécessaire
 * pour être reconnu comme rubrique par segmentLines).
 */
// Une seule regex à alternatives (triées du plus long au plus court) par
// passe, plutôt qu'une regex par intitulé rejouée sur tout le texte à
// chaque itération : ça évite qu'un intitulé court ("missions") ne vienne
// re-couper un intitulé plus long déjà correctement isolé ("vos missions").
const SECTION_LABEL_ALTERNATION = LABELS_BY_LENGTH_DESC.map(escapeRegExp).join("|");
const GLUE_BEFORE_ALTERNATION = GLUE_BEFORE_LABELS.map(escapeRegExp).join("|");

function reflowFlattenedSectionLabels(text: string): string {
  // Pas après une puce (« - Temps de travail : … » reste un élément de liste).
  const beforeRe = new RegExp(`([^\\n\\s\\-*•])[ \\t]+(${GLUE_BEFORE_ALTERNATION})(\\s*:)`, "gi");
  let out = text.replace(beforeRe, (_m, before, label, colon) => `${before}\n${label}${colon}`);

  // Seulement en début de ligne : « - Rémunération : 12 € » dans une liste
  // reste un élément de liste, sans être coupé en deux.
  const afterRe = new RegExp(`(^|\\n)(${SECTION_LABEL_ALTERNATION})(\\s*:)[ \\t]+(\\S)`, "gi");
  out = out.replace(afterRe, (_m, start, label, colon, after) => `${start}${label}${colon}\n${after}`);

  return out;
}

/**
 * Répare le cas où le marqueur de puce est seul sur sa ligne et le texte de
 * l'item suit sur la ligne d'après (observé sur Talentsoft : "- " puis
 * "Assurer le quittancement..." sur la ligne suivante). Sans ce repli, la
 * puce vide disparaît au filtrage et l'item redevient un paragraphe normal
 * au lieu d'un élément de liste.
 */
function joinLoneBulletMarkerWithNextLine(text: string): string {
  return text.replace(/^([ \t]*[-*•▪‣●][ \t]*)\n[ \t]*/gm, "$1 ");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderBlocksToHtml(blocks: Block[]): string {
  const parts: string[] = [];
  for (const block of blocks) {
    if (block.type === "heading") {
      const escaped = linkifyEscaped(escapeHtml(block.text));
      parts.push(`<p class="jd-desc-heading">${escaped}</p>`);
    } else if (block.type === "facts") {
      const items = block.items.map((item) => `<li>${linkifyEscaped(escapeHtml(item))}</li>`).join("");
      if (items) parts.push(`<ul class="jd-facts">${items}</ul>`);
    } else if (block.type === "list") {
      const tag = block.ordered ? "ol" : "ul";
      const items = block.items
        .filter((item) => item.trim().length > 0)
        .map((item) => `<li>${linkifyEscaped(escapeHtml(item))}</li>`)
        .join("");
      if (items) parts.push(`<${tag}>${items}</${tag}>`);
    } else {
      const text = block.text.trim();
      if (text) parts.push(`<p>${linkifyEscaped(escapeHtml(text))}</p>`);
    }
  }
  return parts.join("");
}

/**
 * Transforme un texte brut de description d'offre en HTML structuré et sûr,
 * sans jamais inventer de contenu ni de rubrique absente du texte source.
 * Le résultat passe par le même sanitizer strict que le HTML natif.
 */
/**
 * Certaines sources (Talentsoft et similaires) fournissent du HTML
 * "faussement structuré" : des libellés en <b>/<strong> suivis de ":" et des
 * <br /> comme seule séparation, sans le moindre <p>/<ul>/<table> — donc du
 * texte à plat malgré les balises. Traiter ce cas comme du HTML "déjà
 * structuré" produit un unique bloc illisible. On le détecte pour le
 * rerouter vers le même pipeline texte que les sources sans HTML, plutôt que
 * de l'afficher tel quel.
 */
function looksWeaklyStructuredHtml(html: string): boolean {
  const hasBlockStructure = /<\s*(p|ul|ol|table|h[1-6])[\s>]/i.test(html);
  const hasLineBreakTags = /<\s*br\s*\/?>/i.test(html);
  return hasLineBreakTags && !hasBlockStructure;
}

/** Convertit ce HTML à plat en texte porteur de vrais retours à la ligne,
 * pour pouvoir le repasser dans le même pipeline que le texte brut. */
function weaklyStructuredHtmlToText(html: string): string {
  const withBreaks = html
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/\s*(p|div|li|tr)\s*>/gi, "\n");
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(withBreaks, "text/html");
    return (doc.body.textContent ?? "").replace(/\n{3,}/g, "\n\n").trim();
  } catch {
    return withBreaks.replace(/<\/?[^>]+(>|$)/g, "").trim();
  }
}

/**
 * Point d'entrée pour le HTML fourni par une source : passe par le
 * sanitizer strict si le HTML est réellement structuré, ou re-route vers le
 * pipeline texte (reconstruction sûre) s'il ne l'est qu'en apparence.
 */
export function formatSourceHtml(htmlRaw: string): string {
  const trimmed = (htmlRaw ?? "").trim();
  if (!trimmed) return "";
  if (looksWeaklyStructuredHtml(trimmed)) {
    const text = weaklyStructuredHtmlToText(trimmed);
    return text ? formatPlainDescriptionToHtml(text) : sanitizeHtmlBasic(trimmed);
  }
  return sanitizeHtmlBasic(trimmed);
}

export function formatPlainDescriptionToHtml(rawText: string): string {
  const text = (rawText ?? "").replace(/\r\n?/g, "\n").trim();
  if (!text) return "";

  // Les heuristiques ci-dessous ne coupent qu'à des motifs répétés (seuil
  // >= 2 ou >= 3 occurrences, cf. leur doc), donc rester sûres même sur un
  // texte qui contient déjà quelques vrais retours à la ligne : un texte
  // avec seulement quelques \n épars (un par champ, par exemple) restait
  // sinon un unique bloc pour tout le corps de l'offre, faute de repli sur
  // les listes/rubriques aplaties qu'il contient malgré tout.
  const bulletsJoined = joinLoneBulletMarkerWithNextLine(reflowFlattenedMarkdown(text));
  const bulletsFixed = reflowFlattenedDashes(reflowFlattenedAsterisks(bulletsJoined));
  const prepared = reflowFlattenedSectionLabels(bulletsFixed);

  const lines = prepared.split("\n");
  const blocks = segmentLines(lines);

  // Si la segmentation n'a produit qu'un seul paragraphe (aucune structure
  // détectée), on ne force rien : c'est un texte simple, affiché tel quel.
  const html = renderBlocksToHtml(blocks);
  return sanitizeHtmlBasic(html);
}

// Beaucoup d'annonces reprises des sites d'origine finissent par « cliquer
// sur le bouton Postuler ». Ce bouton n'existe pas dans notre page : on met
// donc un lien sur le mot « Postuler » (ou « Postulez », « Candidater ») quand
// le texte le désigne comme un bouton ou un lien, entre guillemets ou après
// « bouton », « lien », « onglet », « rubrique ».
const MOT_POSTULER =
  /((?:bouton|lien|onglet|rubrique)\s*(?:[«"“]\s*)?|[«"“]\s*)(postuler|postulez|candidater)/gi;

function lienCandidatureSur(href: string): boolean {
  return /^https?:\/\//i.test(href) || /^mailto:[^@\s]+@[^@\s]+$/i.test(href);
}

/**
 * Pose un lien sur le mot « Postuler » de la description. `href` est le vrai
 * moyen de postuler de l'offre (site ou e-mail). Sans href sûr, le lien garde
 * l'attribut data-postuler pour que la page appelle son propre bouton.
 */
/** Offre fermée : le texte garde ses mots « Postuler », sans lien. */
export function sansLienPostuler(html: string): string {
  return html.replace(/<a\b[^>]*\bdata-postuler\b[^>]*>([\s\S]*?)<\/a>/gi, "$1");
}

export function lierMotPostuler(html: string, href: string | null | undefined): string {
  if (!html || !/postul|candidater/i.test(html)) return html;
  const cible = href && lienCandidatureSur(href) ? href : "";
  try {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    const noeuds: Text[] = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if ((n.parentElement?.closest("a") ?? null) === null) noeuds.push(n as Text);
    }
    for (const noeud of noeuds) {
      const texte = noeud.data;
      MOT_POSTULER.lastIndex = 0;
      if (!MOT_POSTULER.test(texte)) continue;
      MOT_POSTULER.lastIndex = 0;
      const frag = doc.createDocumentFragment();
      let dernier = 0;
      for (let m = MOT_POSTULER.exec(texte); m; m = MOT_POSTULER.exec(texte)) {
        const debutMot = m.index + m[1].length;
        frag.append(texte.slice(dernier, debutMot));
        const a = doc.createElement("a");
        a.textContent = m[2];
        a.setAttribute("class", "jobDesc__postuler");
        a.setAttribute("data-postuler", "1");
        a.setAttribute("href", cible || "#postuler");
        if (cible && !cible.toLowerCase().startsWith("mailto:")) {
          a.setAttribute("target", "_blank");
          a.setAttribute("rel", "noopener noreferrer nofollow");
        }
        frag.append(a);
        dernier = debutMot + m[2].length;
      }
      frag.append(texte.slice(dernier));
      noeud.replaceWith(frag);
    }
    return doc.body.innerHTML;
  } catch {
    return html;
  }
}

export type DirectApply = {
  kind: "mail" | "whatsapp" | "phone" | "web";
  href: string;
  /** Adresse ou numéro à montrer, pour un téléphone sans messagerie réglée. */
  contact: string | null;
  label: string;
  hint: string;
};

const TEXTE_POSTULER = /^\W*(?:postuler|postulez|candidater|appeler pour postuler|apply (?:now|by|via|online))\b/i;

/**
 * Moyen de postuler écrit dans l'annonce elle-même (« Postuler par mail »,
 * « Postuler par WhatsApp », « Postuler en ligne »…). Le bouton principal y mène
 * tout droit au lieu de renvoyer vers l'annonce d'origine, où il fallait chercher
 * le même bouton une seconde fois (26/12/2026, une candidate bloquée).
 * Sans lien, on lit la consigne écrite (« Envoyez votre CV à… », contactEcrit.ts).
 * Une adresse citée ailleurs dans le texte (vie privée, accessibilité) est ignorée.
 * `pays` : code du pays de l'offre, pour l'indicatif d'un numéro écrit sans lui.
 */
export function findDirectApply(html: string, pays = ""): DirectApply | null {
  if (!html) return null;
  const hrefs = new Set<string>();
  try {
    const doc = new DOMParser().parseFromString(html, "text/html");
    doc.body.querySelectorAll("a[href]:not([data-postuler])").forEach((a) => {
      const href = (a.getAttribute("href") ?? "").trim().replace(/^\/\//, "https://");
      if (TEXTE_POSTULER.test(a.textContent ?? "")) hrefs.add(href);
    });
    if (hrefs.size === 0) {
      doc.body.querySelectorAll("br").forEach((el) => el.replaceWith("\n"));
      doc.body.querySelectorAll("p, li, div, h1, h2, h3, h4, h5, h6, dt, dd, tr").forEach((el) => el.append("\n"));
      const ecrit = contactEcrit((doc.body.textContent ?? "").replace(/[ \t\u00a0]+/g, " ").replace(/\s*\n\s*/g, "\n"), pays);
      if (ecrit) hrefs.add(ecrit.href);
    }
  } catch {
    return null;
  }
  if (hrefs.size !== 1) return null;
  const href = [...hrefs][0];

  // Une ou plusieurs adresses séparées par des virgules.
  const mail = /^mailto:([^?@\s,]+@[^?@\s,;]+\.[^?@\s,;]+(?:,(?:\s|%20)*[^?@\s,]+@[^?@\s,;]+\.[^?@\s,;]+){0,3})(?:\?|$)/i.exec(href);
  if (mail) {
    let contact = mail[1];
    try {
      contact = decodeURIComponent(contact);
    } catch {
      // Adresse déjà lisible.
    }
    contact = contact.replace(/\s*,\s*/g, ", ");
    return {
      kind: "mail",
      href,
      contact,
      label: "Postuler par e-mail",
      hint: "Ta messagerie s'ouvre avec l'adresse du recruteur. Joins ton CV et les pièces demandées dans l'annonce, puis envoie. C'est gratuit.",
    };
  }
  const phone = /^tel:(\+?[\d\s().-]{6,20})$/i.exec(href);
  if (phone) {
    return { kind: "phone", href, contact: phone[1], label: "Appeler le recruteur", hint: "Appelle et dis quel poste t'intéresse. C'est gratuit : ne paie personne." };
  }
  if (/^https:\/\/(?:wa\.me|api\.whatsapp\.com)\//i.test(href)) {
    const numero = /wa\.me\/(\d{6,15})/i.exec(href)?.[1] ?? null;
    return {
      kind: "whatsapp",
      href,
      contact: numero ? `+${numero}` : null,
      label: "Postuler par WhatsApp",
      hint: "WhatsApp s'ouvre sur la discussion avec le recruteur. Envoie ton CV. C'est gratuit.",
    };
  }
  if (/^https?:\/\/[^\s/]+\.[^\s/]+/i.test(href)) {
    return { kind: "web", href, contact: null, label: "Postuler", hint: "Tu arrives sur la page de candidature. C'est gratuit." };
  }
  return null;
}
