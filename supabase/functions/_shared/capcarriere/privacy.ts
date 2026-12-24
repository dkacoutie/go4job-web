// Ce qui part vers l'IA ne doit pas permettre de reconnaitre le candidat.
// On retire le nom, l'e-mail, le telephone et les liens de profil avant
// l'appel, puis on remet l'en-tete du CV apres, cote serveur.
//
// Fichier sans import Deno : teste sous Node.

export type CcIdentite = {
  nom?: string;
  email?: string;
  telephone?: string;
  ville?: string;
  lien?: string;
};

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// +225 07 07 12 34 56, 00225..., 07 07 12 34 56, 0707123456, (514) 555-0199
const PHONE_INTL = /(?:\+|\b00)\d{1,3}[\s.-]?\(?\d{1,4}\)?(?:[\s.-]?\d{2,4}){2,5}\b/g;
const PHONE_LOCAL = /\b0\d(?:[\s.-]?\d{2}){4}\b|\b\d{10}\b|\(\d{3}\)\s?\d{3}[\s.-]\d{4}/g;
const PROFILE_URL = /\b(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com|facebook\.com|github\.com|twitter\.com|x\.com)\/[^\s)]+/gi;

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Coordonnees seulement : pour un texte public, comme l'offre ou la formation visee. */
export function masquerContacts(text: string): string {
  return text.replace(EMAIL, "[e-mail]").replace(PROFILE_URL, "[lien]").replace(PHONE_INTL, "[téléphone]").replace(PHONE_LOCAL, "[téléphone]");
}

// --- Texte du candidat : CV colle, reponses, projet -------------------------

// Numero annonce par un mot (« Tél : 555 0142 / 77 123 45 67 ») : on retire toute la suite.
const PHONE_LABEL =
  /((?:t[ée]l(?:[ée]phone)?|phone|mobile|portable|gsm|whats ?app|cell?(?:ulaire)?|contact)\.?\s*(?:n[°o]\s*)?[:.]?\s*)((?:(?:\+|\(|\b)[\d(][\d\s().-]{4,}\d|\[téléphone\])(?:\s*(?:\/|,|;|ou|et)\s*(?:(?:\+|\()?\d[\d\s().-]{4,}\d|\[téléphone\]))*)/giu;
// Formats locaux de 8 ou 9 chiffres : 07 12 34 56, 77 123 45 67, 6 70 12 34 56, 0470/12.34.56, 079 123 45 67.
// Une suite d'annees (2024 2027) ou un montant (12 500 000) ne correspond a aucun de ces decoupages.
const PHONE_SHORT = new RegExp(
  "(?<![\\d.,/-])(?:\\(?\\+?\\d{2,3}\\)?[ .-])?(?:" +
    [
      "\\d{2}([ .-])\\d{2}(?:\\1\\d{2}){2,3}",
      "\\d[ .-]\\d{2}(?:[ .-]\\d{2}){3}",
      "\\d{2,3}[ .-]\\d{3}[ .-]\\d{2}[ .-]\\d{2}",
      "\\d{3,4}[ ./]\\d{2}[ .]\\d{2}[ .]\\d{2}",
      "\\d{3}-\\d{3}-\\d{4}",
      "\\d{3}-\\d{4}",
    ].join("|") +
    ")(?![\\d-]|[.,]\\d)",
  "g",
);
const DIGITS_LONG = /(?<![\d.,])\d{8,9}(?![\d.,]|\s*(?:FCFA|F ?CFA|XOF|XAF|€|EUR|euros?|\$|USD|CAD|CHF|dollars?|MAD|DH))/gi;

// Tout numero qui commence par 0 et compte 8 a 11 chiffres, quel que soit le decoupage, sauf une date.
const PHONE_ZERO = /(?<![\d.,/-])0\d{1,4}(?:[ ./-]\d{2,6}){1,4}(?![\d]|[.,/-]\d)/g;
function estTelephone(m: string) {
  const n = m.replace(/\D/g, "").length;
  return n >= 8 && n <= 11 && !/(?:^|\D)(?:19|20)\d{2}(?!\d)/.test(m);
}

const MOIS = "janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre|january|february|march|april|may|june|july|august|september|october|november|december";
const DATE = `(?:\\d{1,2}[\\s./-]\\d{1,2}[\\s./-]\\d{2,4}|\\d{4}-\\d{2}-\\d{2}|(?:\\d{1,2}(?:er|st|nd|rd|th)?\\s+)?(?:${MOIS})\\s+(?:\\d{1,2},?\\s+)?\\d{4}|\\d{4})`;
const NAISSANCE = new RegExp(
  `(?<!\\p{L})(?:n[ée]\\(?e?\\)?\\s+(?:le|en|vers)|born(?:\\s+on|\\s+in)?|(?:date|lieu|date et lieu)\\s+(?:de|of)\\s+(?:naissance|birth)|naissance|d\\.?o\\.?b\\.?|birth\\s?date)\\s*:?\\s*(?:le\\s+)?${DATE}(?:\\s*,?\\s*(?:à|a|in|au|en)\\s+[\\p{L}' -]{2,40})?`,
  "giu",
);
const NE_A = new RegExp(`(?<!\\p{L})(?:n[ée]\\(?e?\\)?\\s+[àa]|born\\s+(?:in|at))\\s+[\\p{L}' -]{2,40}(?:\\([^)\\n]*\\))?\\s*,?\\s*(?:(?:le|en|on|in)\\s+)?${DATE}`, "giu");
const LIEU_NAISSANCE = /(?<!\p{L})(?:lieu de naissance|place of birth)\s*:?\s*[^\n|;,]{2,60}/giu;
const AGE = /(?<!\p{L})(?:[âa]ge\s*:?|[âa]g[ée]e?\s+de|aged?)\s*\d{2}(?:\s*(?:ans|years?(?:\s+old)?))?/giu;

const ADRESSE_LABEL = /(^|[\n|•;]\s*)(?:adresse(?!\s+(?:e-?mail|mail|[ée]lectronique))|domicile|r[ée]sidence|address)(?:\s+(?:postale|actuelle|personnelle))?\s*:\s*[^\n|•;]+/giu;
const RUE = /\b\d{1,4}\s?(?:bis|ter|[A-D])?\s*,?\s+(?:rue|avenue|av\.|boulevard|bd\.?|blvd\.?|chemin|all[ée]e|impasse|quai|cit[ée]|lotissement)(?!\p{L})[^,\n|•;]*/giu;
const STREET = /\b\d{1,5}\s+(?:\p{Lu}[\p{L}'-]+\s+){1,3}(?:Street|St\.|Road|Rd\.|Avenue|Ave\.|Lane|Drive|Boulevard|Blvd)(?!\p{L})/gu;
const RUE_NUM = /(?<!\p{L})(?:rue|avenue|boulevard)\s+\p{L}?\d[\w.-]*(?:\s*,?\s*(?:porte|villa|lot|[îi]lot|n[°o])\s*\d+)*/giu;
const LOGEMENT = /(?<!\p{L})(?:[îi]lot|villa|porte|appartement|appt?\.?|logement)\s*(?:n[°o]\s*)?\d+\p{L}?(?!\p{L})/giu;
const BOITE = /(?<!\p{L})(?:\d{2}\s+)?(?:b\.?\s?p\.?|p\.?\s?o\.?\s?box)\s*:?\s*\d{1,6}(?:\s+\p{Lu}[\p{L}-]+\s+\d{2}(?!\d))?/giu;

const PIECE = new RegExp(
  "(?<!\\p{L})(passeport|passport|cni|cin|nni|ine|nir|carte\\s+(?:nationale\\s+)?d['’]identit[ée](?:\\s+nationale)?|carte\\s+consulaire|titre\\s+de\\s+s[ée]jour|carte\\s+de\\s+s[ée]jour|s[ée]curit[ée]\\s+sociale|permis(?:\\s+de\\s+conduire)?|matricule|num[ée]ro\\s+(?:d['’]\\p{L}+|\\p{L}+)|national\\s+id|id\\s+(?:card|number)|student\\s+(?:id|number))" +
    "(\\s*(?:n[°ºo]\\.?|num[ée]ro|number|#)?\\s*:?\\s*)([A-Z]{0,4}[ -]?\\d[A-Z0-9]*(?:[ /-][A-Z0-9]*\\d[A-Z0-9]*)*)",
  "giu",
);
const IBAN = /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,4})?\b/g;

// Une personne citee avec sa civilite : maitre de stage, referent, directeur.
const CIVILITE = /(?<!\p{L})(?:M\.|MM\.|Mr\.?|Mme\.?|Mlle\.?|Mrs\.?|Ms\.?|Dr\.?|Pr\.?|Prof\.|Monsieur|Madame|Mademoiselle)\s+(?:\p{Lu}[\p{L}'’.-]*)(?:\s+(?:(?:de|du|des|le|la|el|al|ben|van|von)\s+)?\p{Lu}[\p{L}'’.-]*){0,3}/gu;
// « mon chef Hery Solofo », « encadrant : Paul Tessier ».
const ENCADRANT = /(?<!\p{L})((?:chef(?:fe)?|encadrante?|encadr[ée]e?\s+par|tut(?:eur|rice)|ma[îi]tre\s+de\s+stage|sup[ée]rieure?|supervis(?:eur|or|ed\s+by)|supervis[ée]e?\s+par|directeur\s+de\s+m[ée]moire|manager|recommand[ée]e?\s+par|recommended\s+by)\s*:?\s+)(\p{Lu}[\p{Ll}'’-]+\s+\p{Lu}[\p{L}'’-]+)(?!\p{L})/gu;
const HABITE = /(?<!\p{L})((?:j['’]habite|je\s+r[ée]side|je\s+vis|domicili[ée]e?|i\s+live)\s+)[^,.;\n]+/giu;
const TITRE_REFERENCES = /^\s*(?:r[ée]f[ée]rences?|r[ée]f[ée]rents?|referees?|personnes?\s+(?:[àa]\s+contacter|de\s+r[ée]f[ée]rence))(?:\s+professionnelles?)?\s*(?::|$)/iu;
const RUBRIQUE = /^\s*(?:profil|formations?|dipl[ôo]mes?|[ée]tudes|exp[ée]riences?|stages?|comp[ée]tences?|langues?|loisirs|centres?\s+d|certifications?|projets?|b[ée]n[ée]volat|publications?|education|skills|languages|summary|work|professional|interests)(?!\p{L})/iu;
const NOM_EN_TETE = /^(\s*(?:[-•*]\s*)?)(\p{Lu}[\p{L}'’-]+(?:\s+\p{Lu}[\p{L}'’-]+){1,2})(?=\s*(?:[,:(–-]|$))/u;

const ACCENTS: Record<string, string> = { a: "aàâäáãå", c: "cç", e: "eéèêë", i: "iîïíì", n: "nñ", o: "oôöóòõ", u: "uùûüú", y: "yÿý" };

function sansAccent(s: string) {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** « Kone » retrouve aussi « Koné » et « KONÉ ». */
function motif(mot: string) {
  return Array.from(sansAccent(mot))
    .map((c) => (ACCENTS[c] ? `[${ACCENTS[c]}]` : escapeRegExp(c)))
    .join("");
}

function retirerNom(text: string, nom: string): string {
  let out = text;
  const parts = [nom, ...nom.split(/[\s-]+/).filter((p) => p.length > 2)];
  for (const p of parts) out = out.replace(new RegExp(`(^|[^\\p{L}])${motif(p.trim())}(?=$|[^\\p{L}])`, "giu"), "$1[candidat]");
  return out;
}

const NOM_DONNE = /(?:^|\n)\s*(?:noms?(?:\s*(?:et|&|\/)\s*pr[ée]noms?)?|pr[ée]noms?(?:\s*(?:et|&|\/)\s*noms?)?|full\s+name|name|surname|first\s+name)\s*:\s*(\p{L}[\p{L}'’ -]{1,60})/giu;
const NOM_DIT = /(?:je\s+m['’]appelle|moi,?\s+c['’]est|je\s+suis|my\s+name\s+is|i\s+am|i['’]m)\s+(\p{Lu}[\p{L}'’-]+(?:\s+\p{Lu}[\p{L}'’-]+){1,3})/giu;

/**
 * Noms du candidat quand la fiche ne les donne pas : annonces (« Nom : »,
 * « je m'appelle »), ou en tete avec un signe sur : present dans l'adresse
 * e-mail, ou ecrit comme « Awa KONÉ ». Un intitule de poste ne doit pas partir.
 */
function nomsEnTete(text: string): string[] {
  const out = [...text.matchAll(NOM_DONNE)].map((m) => m[1].trim());
  // Le drapeau i sert aux mots d'introduction ; le nom, lui, doit porter des majuscules.
  for (const m of text.matchAll(NOM_DIT)) if (m[1].split(/\s+/).every((x) => /^\p{Lu}/u.test(x))) out.push(m[1]);
  if (out.length) return out;
  const locaux = (text.match(EMAIL) ?? []).map((m) => sansAccent(m.split("@")[0]));
  const lignes = text.split(/\n/).map((l) => l.trim()).filter(Boolean).slice(0, 4);
  for (const ligne of lignes) {
    const debut = ligne.replace(/^(?:cv|curriculum vitae)\s*(?:de\s+)?[-–—:]?\s*/i, "").split(/\s*[|,;•·–—]\s*|\s+-\s+|\s{2,}/)[0];
    const mots = debut.split(/\s+/);
    if (mots.length < 2 || mots.length > 4 || /[\d@:]/.test(debut) || RUBRIQUE.test(debut) || !mots.every((m) => /^\p{Lu}/u.test(m))) continue;
    const dansMail = mots.some((m) => m.length > 2 && locaux.some((l) => l.includes(sansAccent(m).replace(/[^a-z]/g, ""))));
    const capitales = mots.filter((m) => m.length > 1 && m === m.toUpperCase()).length;
    if (dansMail || (capitales >= 1 && capitales < mots.length && !/^(?:cv|curriculum)$/i.test(mots[0]))) return [debut];
  }
  return [];
}

const MOT_ADRESSE = /(?<!\p{L})(?:r[ée]s\.|r[ée]sidence|b[âa]t(?:iment)?\.?\s|hlm|cit[ée]|quartier|immeuble|[ée]tage|hay|lotissement|appart|villa|lot\s|rue\s|avenue\s|boulevard\s|village\s)/iu;

/** En-tete du CV, avant la premiere rubrique : adresse, code postal et age y sont sans mot pour les annoncer. */
function nettoyerEnTete(text: string): string {
  const lignes = text.split("\n");
  let fin = lignes.findIndex((l) => RUBRIQUE.test(l) || TITRE_REFERENCES.test(l));
  if (fin < 0 || fin > 8) fin = Math.min(8, lignes.length);
  return lignes
    .map((l, i) => {
      if (i >= fin || l.length > 140) return l;
      return l
        .split(/(\s*[|•·;]\s*)/)
        .map((seg) => {
          if (/(?:19|20)\d{2}\s*(?:[-–à]|$|:)/.test(seg)) return seg;
          if (MOT_ADRESSE.test(seg) || /^\s*\d{1,4}\s*,\s*\p{Lu}/u.test(seg) || /(?<!\d)\d{5}\s+\p{Lu}\p{L}+/u.test(seg)) return seg.replace(/\S.*\S|\S/, "[adresse]");
          if (seg.includes("[adresse]")) return seg.replace(/\[adresse\].*/u, "[adresse]");
          return seg.replace(/(?<![\d,.])\d{2}\s+(?:ans|years\s+old)(?!\s+(?:d|of|in|en|dans|chez))/iu, "[âge]");
        })
        .join("");
    })
    .join("\n");
}

function retirerReferents(text: string): string {
  let dedans = false;
  return text
    .split("\n")
    .map((ligne) => {
      if (TITRE_REFERENCES.test(ligne)) dedans = true;
      else if (RUBRIQUE.test(ligne)) dedans = false;
      if (!dedans) return ligne;
      const corps = ligne.replace(TITRE_REFERENCES, "").trim();
      // Une ligne avec un telephone ou un e-mail decrit une personne, pas un projet.
      if (/\[(?:téléphone|e-mail)\]/.test(corps)) return "[référent]";
      return /\d{4}/.test(corps) ? ligne : ligne.replace(NOM_EN_TETE, "$1[référent]");
    })
    .join("\n");
}

/**
 * Retire du texte du candidat ce qui permet de le reconnaitre, lui ou un tiers :
 * nom, e-mail, telephones, liens de profil, adresse, naissance, age, numeros de
 * pieces, personnes citees. Les formats connus partent ; un detail ecrit d'une
 * autre facon peut rester, et le site le dit au candidat.
 */
export function anonymize(text: string, id: CcIdentite = {}): string {
  const nom = (id.nom ?? "").trim();
  const noms = nom ? [nom] : nomsEnTete(text);
  let out = text;
  for (const v of [id.email, id.telephone, id.lien]) {
    const t = (v ?? "").trim();
    if (t.length > 4) out = out.split(t).join("[coordonnée]");
  }
  out = out
    .replace(EMAIL, "[e-mail]")
    .replace(PROFILE_URL, "[lien]")
    .replace(NAISSANCE, "[naissance]")
    .replace(NE_A, "[naissance]")
    .replace(LIEU_NAISSANCE, "[naissance]")
    .replace(AGE, "[âge]")
    .replace(IBAN, "[numéro]")
    .replace(PIECE, (m, mot: string, _lien: string, num: string) => (num.replace(/\D/g, "").length >= 4 ? `${mot} [numéro]` : m))
    .replace(ADRESSE_LABEL, "$1[adresse]")
    .replace(HABITE, "$1[adresse]")
    .replace(RUE, "[adresse]")
    .replace(STREET, "[adresse]")
    .replace(RUE_NUM, "[adresse]")
    .replace(BOITE, "[adresse]")
    .replace(LOGEMENT, "[adresse]")
    .replace(PHONE_INTL, "[téléphone]")
    .replace(PHONE_LOCAL, "[téléphone]")
    .replace(PHONE_LABEL, "$1[téléphone]")
    .replace(PHONE_ZERO, (m) => (estTelephone(m) ? "[téléphone]" : m))
    .replace(PHONE_SHORT, "[téléphone]")
    .replace(DIGITS_LONG, "[numéro]");
  out = retirerReferents(out).replace(CIVILITE, "[personne]").replace(ENCADRANT, "$1[personne]");
  for (const n of noms) out = retirerNom(out, n);
  out = out.replace(/(\[candidat\],?\s*)\d{2}\s+ans(?!\p{L})/gu, "$1[âge]");
  return nettoyerEnTete(out);
}

/** La reponse de l'IA ne doit contenir aucune coordonnee : on la nettoie aussi. */
export function stripLeaks(text: string): string {
  return text.replace(EMAIL, "").replace(PROFILE_URL, "").replace(/\[(candidat|e-mail|téléphone|lien|coordonnée|naissance|âge|numéro|adresse|personne|référent)\]/g, "").replace(/[ \t]{2,}/g, " ").trim();
}

/** En-tete du CV rendu au candidat, ajoute apres l'IA. */
export function headerLines(id: CcIdentite): string[] {
  return [id.nom, [id.ville, id.telephone, id.email].filter(Boolean).join(" · "), id.lien].map((s) => (s ?? "").trim()).filter(Boolean);
}
