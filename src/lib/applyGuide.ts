// Ce que le recruteur demande, et l'e-mail prêt à partir (26/12/2026).
//
// Constat : les consignes (« envoyez votre CV et votre lettre de motivation »,
// « objet : … ») étaient tout en bas de l'annonce, l'objet gardait des crochets
// à remplacer (« [poste qui vous intéresse] ») et le message arrivait vide.
// Ici on lit seulement ce que l'annonce dit : rien n'est ajouté à ce que le
// recruteur demande. Un morceau qu'on ne reconnaît pas reste dans l'annonce.

import type { DirectApply } from "./jobDescriptionFormat";

export type ChampObjet = {
  /** poste : on propose les postes de l'annonce ; les autres s'écrivent. */
  type: "poste" | "lieu" | "nom" | "autre";
  libelle: string;
};

export type ApplyGuide = {
  /** Description sans la rubrique déplacée près du bouton. */
  bodyHtml: string;
  /** Pièces ou éléments demandés, avec les mots de l'annonce. */
  aEnvoyer: string[];
  /** Phrases de consigne de l'annonce, telles quelles. */
  consignes: string[];
  /** Date limite écrite dans l'annonce, au format AAAA-MM-JJ. */
  limite: string | null;
  /** Pièces reconnues, pour la ligne « Pièces jointes » du message. */
  pieces: string[];
  /** Postes proposés par l'annonce quand il y en a plusieurs. */
  postes: string[];
  /** Objet demandé : texte et champs (indice dans `champs`) alternés. */
  objet: Array<string | number>;
  champs: ChampObjet[];
  langue: "fr" | "en";
};

const RUBRIQUE_CONSIGNE =
  /^(comment (postuler|candidater)|pour (postuler|candidater)|modalit[ée]s? (de candidature|pour postuler)|candidatures?|d[ée]p[ôo]t des candidatures?|how to apply|to apply)\b/i;
const RUBRIQUE_PIECES =
  /^(dossiers? de candidature|pi[èe]ces? (à fournir|requises?|demand[ée]es?|à joindre|du dossier)|composition du dossier|constitution du dossier|documents? (requis|à fournir|à joindre|demand[ée]s?)|liste des pi[èe]ces)/i;
const RUBRIQUE_POSTES = /^(postes? (à pourvoir|ouverts?|disponibles?|propos[ée]s?|recherch[ée]s?)|profils recherch[ée]s)$/i;

const MOT_PIECE =
  /\b(cv|curriculum|r[ée]sum[ée]s?|lettres? de motivation|cover letter|dipl[ôo]mes?|attestations?|certificats?|pi[èe]ces? d['’]identit[ée]|casier judiciaire|dossiers? de candidature|book|portfolio|relev[ée]s? de notes)\b/i;
const VERBE_DEMANDE =
  /\b(envoy\w*|envoi\w*|adress\w*|transme\w+|transmis\w*|d[ée]pos\w+|joindre|joignez|fourni\w*|parvenir|comprend\w*|inclure|compos[ée]\w*|demand[ée]e?s?|obligatoire\w*|requis\w*|submit\w*|send\w*|sending|includ\w+|attach\w*|provide)\b/i;

function propre(texte: string | null | undefined): string {
  return (texte ?? "").replace(/\s+/g, " ").trim();
}

function sansAccent(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’']/g, "'")
    .toLowerCase();
}

/** « Employé(e) de Caisse H/F » -> « Employé(e) de Caisse ». */
export function posteLisible(texte: string): string {
  return propre(texte.replace(/\s*\(?\b(?:H\s*\/\s*F|F\s*\/\s*H|M\s*\/\s*[FWH](?:\s*\/\s*[DX])?|H\/F\/X)\b\)?/gi, " ")).replace(/[\s:–—-]+$/, "");
}

const PIECES: Array<{ re: RegExp; fr: string; en: string }> = [
  { re: /\b(cv|curriculum vit|resume)/, fr: "CV", en: "CV" },
  { re: /\b(lettres? de motivation|cover letter|motivation letter)/, fr: "lettre de motivation", en: "cover letter" },
  { re: /\bdemande d'emploi/, fr: "demande d'emploi", en: "application letter" },
  { re: /\bdiplomes?\b|copies? of (your )?(degree|diploma)/, fr: "copie des diplômes", en: "copies of degrees" },
  { re: /\battestations?\b/, fr: "attestations", en: "certificates" },
  { re: /\bcertificats? de travail\b/, fr: "certificats de travail", en: "work certificates" },
  { re: /\bpieces? d'identite\b|\bcni\b/, fr: "copie de la pièce d'identité", en: "copy of ID" },
  { re: /\bpermis de conduire\b/, fr: "copie du permis de conduire", en: "copy of driving licence" },
  { re: /\bcasier judiciaire\b/, fr: "casier judiciaire", en: "criminal record extract" },
  { re: /\bphotos?\b/, fr: "photo", en: "photo" },
  { re: /\breleves? de notes\b/, fr: "relevés de notes", en: "transcripts" },
];

export function piecesDans(texte: string, langue: "fr" | "en" = "fr"): string[] {
  const t = sansAccent(texte);
  return PIECES.filter((p) => p.re.test(t)).map((p) => p[langue]);
}

function langueDe(texte: string): "fr" | "en" {
  const t = ` ${sansAccent(texte)} `;
  const fr = (t.match(/ (le|la|les|des|une|et|vous|pour|dans|avec|votre|est) /g) ?? []).length;
  const en = (t.match(/ (the|and|of|you|for|with|our|will|are|your|to) /g) ?? []).length;
  return en > fr ? "en" : "fr";
}

function phrases(texte: string): string[] {
  return propre(texte)
    .split(/(?<=[.!?])\s+(?=[A-ZÀ-Ý«[])|\s*\*{2,}\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** Retire d'une consigne ce qui décrivait le bouton du site d'origine. */
function nettoyerConsigne(phrase: string): string | null {
  const t = propre(
    phrase
      .replace(/^(?:date )?limite\s*:\s*\d{1,2}\/\d{1,2}\/\d{4}\s*/i, "")
      .replace(/^.*?(Documents? requis pour postuler)\s*:?\s*/i, "$1 : ")
      .replace(/\s*Postuler (?:par (?:e-?mail|mail|whatsapp|t[ée]l[ée]phone)|en ligne|ici)\b\s*/gi, " ")
      .replace(/\s*(?:Date )?limite\s*:\s*\d{1,2}\/\d{1,2}\/\d{4}\s*$/i, "")
      .replace(/\s*\((?:compl[ée]tez|remplacez)[^)]*pr[ée]-?rempli[^)]*\)/gi, "")
      .replace(/\s*[:;,]\s*(?:remplace[rz]?|compl[ée]te[rz]?|ajoute[rz]?)\b[^.]*(?:crochets|pr[ée]-?rempli|dans l['’]objet)[^.]*/gi, "")
      .replace(/\s*[;,]\s*(?:l['’]objet|le message)\b[^.]*?(?:est )?d[ée]j[àa] pr[ée]-?rempli[^.]*/gi, ""),
  );
  if (!t || t.length < 4) return null;
  if (/cliqu\w+ sur (?:le bouton )?[«"“]?\s*postuler/i.test(t) || /en cliquant sur (?:le bouton|le lien)/i.test(t)) return null;
  if (/^(?:ne payez jamais|originally posted on)/i.test(t)) return null;
  // Modèle mal rempli par l'employeur (« à [email/plateforme] ») : sans intérêt pour le candidat.
  if ([...t.matchAll(/\[([^\]]+)\]/g)].some((m) => estBlanc(m[1])) && !/objet/i.test(t)) return null;
  if (/^(?:postuler|appeler|[ée]crire)(?: pour postuler)?[.!]?$/i.test(t)) return null;
  return /[.!?…:]$/.test(t) ? t : `${t}.`;
}

const LIBELLE_LIMITE =
  "(?:date\\s+limite|limite|cl[ôo]ture|deadline|closing\\s+date|au\\s+plus\\s+tard|avant\\s+le|apply\\s+(?:by|before))[^.\\d]{0,60}?";
const MOIS: [RegExp, number][] = [
  [/^jan/, 1], [/^f[ée][vb]/, 2], [/^mar/, 3], [/^a[vp]r/, 4], [/^ma[iy]/, 5], [/^(?:juin|june)/, 6],
  [/^jul|^juil/, 7], [/^ao[uû]|^aug/, 8], [/^sep/, 9], [/^oct/, 10], [/^nov/, 11], [/^d[ée]c/, 12],
];
const NOM_MOIS =
  "(janvier|january|f[ée]vrier|february|mars|march|avril|april|mai|may|juin|june|juillet|july|ao[ûu]t|august|septembre|september|octobre|october|novembre|november|d[ée]cembre|december)";

/** Date limite écrite dans l'annonce : 25/11/2026, 25 novembre 2026 ou November 25, 2026. */
export function dateIso(texte: string, anglais = false): string | null {
  // Plus de 75 jours en arrière : une année mal tapée, pas une vraie date limite.
  const plancher = new Date(Date.now() - 75 * 86_400_000).toISOString().slice(0, 10);
  const iso = (j: number, mo: number, a: number) => {
    if (j < 1 || j > 31 || mo < 1 || mo > 12) return null;
    const d = `${a}-${String(mo).padStart(2, "0")}-${String(j).padStart(2, "0")}`;
    return d < plancher ? null : d;
  };
  const mois = (nom: string) => MOIS.find(([r]) => r.test(nom.toLowerCase()))?.[1] ?? 0;
  const chiffres = new RegExp(`${LIBELLE_LIMITE}(\\d{1,2})[/.-](\\d{1,2})[/.-](20\\d{2})`, "i").exec(texte);
  // 01/05 en anglais : mai ou janvier ? On ne devine pas, l'annonce reste lisible en entier.
  if (chiffres && anglais && Number(chiffres[1]) <= 12 && chiffres[1] !== chiffres[2]) return null;
  if (chiffres) return iso(Number(chiffres[1]), Number(chiffres[2]), Number(chiffres[3]));
  const jourMois = new RegExp(`${LIBELLE_LIMITE}(\\d{1,2})(?:er|st|nd|rd|th)?\\s+(?:of\\s+)?${NOM_MOIS},?\\s+(20\\d{2})`, "i").exec(texte);
  if (jourMois) return iso(Number(jourMois[1]), mois(jourMois[2]), Number(jourMois[3]));
  const moisJour = new RegExp(`${LIBELLE_LIMITE}${NOM_MOIS}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(20\\d{2})`, "i").exec(texte);
  return moisJour ? iso(Number(moisJour[2]), mois(moisJour[1]), Number(moisJour[3])) : null;
}

// Sites qui annoncent une vraie date limite pour chaque offre. Chez les autres, `expires_at`
// est une durée fixée par nous après la publication : l'afficher serait inventer une date.
const SOURCES_AVEC_LIMITE = /^(?:educarriere|reliefweb|agence emploi jeunes|projobivoire)\b/i;
const DUREE_PAR_DEFAUT_J = 30;
const LIMITE_LOINTAINE_J = 120;

/** Date limite donnée par le site d'origine, quand le texte de l'annonce ne l'écrit pas. */
export function limiteDeLaSource(
  job: { source_name?: string | null; expires_at?: string | null; posted_at?: string | null } | null | undefined,
  maintenant = Date.now(),
): string | null {
  if (!job?.expires_at || !SOURCES_AVEC_LIMITE.test(sansAccent(job.source_name ?? ""))) return null;
  const fin = Date.parse(job.expires_at);
  if (!Number.isFinite(fin) || fin - maintenant > LIMITE_LOINTAINE_J * 86_400_000) return null;
  // Date non donnée par le site : la base met 30 jours tout juste après la publication.
  if (job.posted_at && fin - Date.parse(job.posted_at) === DUREE_PAR_DEFAUT_J * 86_400_000) return null;
  return new Date(fin).toISOString().slice(0, 10);
}

export function limitePassee(guide: { limite: string | null }): boolean {
  return guide.limite ? guide.limite < new Date().toISOString().slice(0, 10) : false;
}

/** Ligne de liste qui est une phrase de consigne, pas une pièce. */
const PHRASE =
  /^(?:(?:type de )?contrat|seuls?|rejoignez|nb|envoy|envoie|veuillez|merci|lieu d|pr[ée]cise[rz]|indique[rz]|postule[rz]|toutes? candidatures?|au plus tard|aucun|les candidat)/i;

/** Rubriques de l'annonce : un intitulé et tout ce qui le suit jusqu'au prochain. */
type Rubrique = { titre: string; noeuds: Element[]; tete: Element };

function rubriques(racine: Element): Rubrique[] {
  const liste: Rubrique[] = [];
  racine.querySelectorAll("h2,h3,h4").forEach((tete) => {
    const noeuds: Element[] = [];
    let n = tete.nextElementSibling;
    while (n && !/^H[2-4]$/.test(n.tagName) && !n.querySelector("h2,h3,h4")) {
      noeuds.push(n);
      n = n.nextElementSibling;
    }
    liste.push({ titre: propre(tete.textContent).replace(/\s*[:?]+\s*$/, ""), noeuds, tete });
  });
  return liste;
}

function lignes(noeuds: Element[]): string[] {
  const out: string[] = [];
  for (const n of noeuds) {
    const items = n.matches("li") ? [n] : Array.from(n.querySelectorAll("li"));
    if (items.length) items.forEach((li) => out.push(propre(li.textContent)));
    else {
      const blocs = Array.from(n.querySelectorAll("p,div")).filter((b) => !b.querySelector("p,div"));
      if (blocs.length) blocs.forEach((b) => out.push(propre(b.textContent)));
      else out.push(propre(n.textContent));
    }
  }
  return out.filter(Boolean);
}

function postesDe(liste: Rubrique[]): string[] {
  const vus = new Map<string, string>();
  const ajoute = (nom: string) => {
    // « Gouvernante (besoin urgent) — Riviera — Salaire : 200 000 F » : le poste et le lieu.
    const p = posteLisible(nom.replace(/\s*[—–|]\s*(?:salaire|prime|r[ée]mun[ée]ration)\b.*$/i, "").replace(/\s*\(besoin urgent\)/i, "").replace(/\(\s+/g, "(").replace(/\s*[;.,]+$/, ""));
    if (p.length >= 3 && p.length <= 80) vus.set(sansAccent(p), p);
  };
  const rub = liste.find((r) => RUBRIQUE_POSTES.test(r.titre));
  if (rub) lignes(rub.noeuds).filter((l) => l.length <= 80).forEach(ajoute);
  if (vus.size >= 2) return [...vus.values()];
  vus.clear();
  // « Charcutier(e) H/F : missions », « Réceptionnaire H/F : missions »…
  for (const motif of [/^(.{3,80}?)\s*[:–—]\s*(?:vos |les |ses )?(?:missions?|t[âa]ches|responsabilit[ée]s)$/i, /^(.{3,80}?)\s*[:–—]\s*(?:le |votre )?profil(?: recherch[ée])?$/i]) {
    vus.clear();
    liste.forEach((r) => {
      const m = motif.exec(r.titre);
      if (m) ajoute(m[1]);
    });
    if (vus.size >= 2) return [...vus.values()];
  }
  return [];
}

function typeDeChamp(texte: string): ChampObjet {
  const t = sansAccent(texte);
  if (/\bnoms?\b|prenom|your name|full name/.test(t)) return { type: "nom", libelle: "Ton nom et ton prénom" };
  if (/\bpostes?\b|metier|fonction|position|job title|role/.test(t)) return { type: "poste", libelle: "Le poste qui t'intéresse" };
  if (/ville|commune|lieu|zone|localite|region|pays|city|location|country/.test(t)) {
    const nom = /commune/.test(t) ? "Ta commune" : /pays|country/.test(t) ? "Ton pays" : "La ville souhaitée";
    return { type: "lieu", libelle: nom };
  }
  return { type: "autre", libelle: propre(texte).replace(/^./, (c) => c.toUpperCase()) };
}

/** Un crochet en minuscules est un blanc à remplir ; « [STAGE-INFRA-26] » est une référence. */
function estBlanc(dedans: string): boolean {
  const lettres = dedans.replace(/[^\p{L}]/gu, "");
  return lettres.length >= 3 && lettres.replace(/[^\p{Ll}]/gu, "").length > lettres.length / 2;
}

const BLANCS: Array<{ re: RegExp; garde?: (m: RegExpExecArray) => boolean; avant?: string; apres?: string }> = [
  { re: /\[([^\]]{2,60})\]/, garde: (m) => estBlanc(m[1]) },
  { re: /\(\s*(?:pr[ée]cise[rz]|indique[rz]|[àa] pr[ée]ciser)\s*:?\s*([^)]{2,40})\)/i, avant: "(", apres: ")" },
  { re: /\(\s*(poste|ville|commune)\s*:\s*\)/i, avant: "(", apres: ")" },
  { re: /((?:ville|commune|lieu|zone|localit[ée])\s+souhait[ée]e?)\s*:?\s*$/i },
  { re: /((?:votre\s+|vos\s+|ton\s+)?noms?\s*(?:et|,|&|\/)?\s*(?:votre\s+)?pr[ée]noms?)/i },
];

export function lireObjet(modele: string): { objet: Array<string | number>; champs: ChampObjet[] } {
  const champs: ChampObjet[] = [];
  let morceaux: Array<string | number> = [propre(modele)];
  for (const { re, garde, avant = "", apres = "" } of BLANCS) {
    const suite: Array<string | number> = [];
    for (const morceau of morceaux) {
      if (typeof morceau === "number") {
        suite.push(morceau);
        continue;
      }
      let reste = morceau;
      for (let i = 0; i < 4; i += 1) {
        const m = re.exec(reste);
        if (!m || (garde && !garde(m))) break;
        const debut = reste.slice(0, m.index) + avant;
        if (debut) suite.push(debut);
        champs.push(typeDeChamp(m[1]));
        suite.push(champs.length - 1);
        reste = apres + reste.slice(m.index + m[0].length);
      }
      if (reste) suite.push(reste);
    }
    morceaux = suite;
  }
  return { objet: morceaux, champs };
}

function parametre(href: string, nom: string): string {
  const m = new RegExp(`[?&]${nom}=([^&]*)`, "i").exec(href);
  if (!m) return "";
  try {
    return decodeURIComponent(href.startsWith("mailto:") ? m[1] : m[1].replace(/\+/g, "%20"));
  } catch {
    return m[1];
  }
}

const VIDE: ApplyGuide = {
  bodyHtml: "",
  aEnvoyer: [],
  consignes: [],
  limite: null,
  pieces: [],
  postes: [],
  objet: [],
  champs: [],
  langue: "fr",
};

export function lireConsignes(html: string, direct: DirectApply | null, titre: string): ApplyGuide {
  if (!html) return VIDE;
  let doc: Document;
  try {
    doc = new DOMParser().parseFromString(`<div id="ag">${html}</div>`, "text/html");
  } catch {
    return { ...VIDE, bodyHtml: html };
  }
  const racine = doc.getElementById("ag");
  if (!racine) return { ...VIDE, bodyHtml: html };
  const texte = propre(racine.textContent);
  const langue = langueDe(texte);
  const liste = rubriques(racine);
  const postes = postesDe(liste);

  const pjs = liste.filter((r) => RUBRIQUE_PIECES.test(r.titre));
  const cons = liste.filter((r) => RUBRIQUE_CONSIGNE.test(r.titre));
  const long = (r: Rubrique) => r.noeuds.reduce((n, e) => n + propre(e.textContent).length, 0);
  // Une rubrique longue (procédure d'une administration), ou qui donne une adresse
  // de site ou une autre adresse, reste entière dans l'annonce.
  const autreLien = (r: Rubrique) =>
    r.noeuds.some(
      (n) =>
        /https?:\/\//i.test(n.textContent ?? "") ||
        Array.from(n.querySelectorAll("a[href]")).some((a) => !/postul|candidat|appel|whatsapp|apply/i.test(a.textContent ?? "") && !a.hasAttribute("data-postuler")),
    );
  const lisibles = [...pjs, ...cons].filter((r) => r.noeuds.length > 0 && long(r) <= 900);
  const deplacables = lisibles.filter((r) => !autreLien(r) && !(direct === null && /@/.test(r.noeuds.map((n) => n.textContent).join(" "))));

  let aEnvoyer: string[] = [];
  const consignes: string[] = [];
  for (const r of pjs.filter((x) => lisibles.includes(x))) {
    for (const l of lignes(r.noeuds)) {
      if (/https?:\/\//i.test(l)) continue;
      const court = l.replace(/\s*[;.,]+$/, "");
      if (court.length <= 160 && !/[.!?]\s/.test(court) && !/:$/.test(l) && !PHRASE.test(l) && !/ doi(?:t|vent) /.test(l)) aEnvoyer.push(court);
      else phrases(l).forEach((p) => { const c = nettoyerConsigne(p); if (c && !/:$/.test(c)) consignes.push(c); });
    }
  }
  // Une phrase qui introduit la liste (« Vous êtes invités à transmettre : ») n'est pas une pièce.
  aEnvoyer = aEnvoyer.filter((l, i, a) => a.indexOf(l) === i);
  const dansPieces = piecesDans(aEnvoyer.join(" ; "));
  for (const r of cons.filter((x) => lisibles.includes(x))) {
    for (const p of lignes(r.noeuds).flatMap(phrases)) {
      const c = nettoyerConsigne(p);
      if (!c || consignes.includes(c)) continue;
      // La consigne répète exactement la liste des pièces : on ne la redit pas.
      const dites = piecesDans(c);
      if (aEnvoyer.length && c.length < 130 && /^(envoy|merci d|faites|transmett|d[ée]posez)/i.test(c) && !/objet|avant le|r[ée]f[ée]rence|pdf/i.test(c) && dites.every((d) => dansPieces.includes(d))) continue;
      consignes.push(c);
    }
  }
  if (!aEnvoyer.length && !consignes.length) {
    // Pas de rubrique : les phrases de l'annonce qui demandent une pièce, telles quelles.
    const blocs = Array.from(racine.querySelectorAll("p,li,div")).filter((b) => !b.querySelector("p,li,div"));
    for (let i = 0; i < blocs.length && consignes.length < 2 && !aEnvoyer.length; i += 1) {
      const b = blocs[i];
      for (const p of phrases(propre(b.textContent))) {
        if (consignes.length >= 2) break;
        if (p.length > 280 || !VERBE_DEMANDE.test(p)) continue;
        const annonceListe = /:$/.test(p) && MOT_PIECE.test(`${p} dossier`) && /dossier|documents?|pi[èe]ces?|cv\b/i.test(p);
        if (!annonceListe && !/\b(cv|curriculum|r[ée]sum[ée]s?|motivation|cover letter)\b|dossier de candidature[^.]*\(/i.test(p)) continue;
        if (/not required|do not (?:submit|send)|pas (?:n[ée]cessaire|obligatoire)|can['’]t guarantee|we (?:collect|use)|uses? (?:artificial|ai)\b|nous (?:collectons|utilisons)/i.test(p)) continue;
        // En anglais, seulement une vraie demande au candidat.
        if (langue === "en" && !/^(?:to (?:apply|be considered)|please|submit|send|include|attach|apply|if (?:you|interested|possible)|interested|r[ée]sum[ée]s?|cover letter|for consideration|candidates?|applicants?|kindly|email)\b/i.test(p)) continue;
        if (/:$/.test(p)) {
          // La liste qui suit, tant qu'elle ressemble à des pièces.
          const suite: string[] = [];
          for (let k = i + 1; k < blocs.length && suite.length < 8; k += 1) {
            const t = propre(blocs[k].textContent).replace(/\s*[;.,]+$/, "");
            if (!t || t.length > 180 || /candidatures? /i.test(t) || /https?:|[.!?]\s/.test(t)) break;
            if (!/^(?:\W*)(?:un|une|le|la|les|l['’]|des?|votre|copies?|cv|curriculum|lettre|dipl|attest|certif|justif|photo|a |the |your )/i.test(t)) break;
            suite.push(t);
          }
          if (suite.some((t) => MOT_PIECE.test(t))) {
            aEnvoyer = suite;
            break;
          }
        }
        const phrase = nettoyerConsigne(p.replace(/\s*(?:en\s*)?:$/, ""));
        if (phrase && phrase.length > 40 && !consignes.includes(phrase)) consignes.push(phrase);
      }
    }
    if (aEnvoyer.length) consignes.length = 0;
  }

  // Corps de l'annonce : la rubrique déplacée n'y est plus, et un « Postuler
  // par mail » resté dans le texte mène au bouton de la page.
  for (const r of deplacables) {
    r.noeuds.forEach((n) => n.remove());
    r.tete.remove();
  }
  if (direct && direct.kind !== "web") {
    racine.querySelectorAll("a[href]").forEach((a) => {
      if (a.hasAttribute("data-postuler")) {
        a.setAttribute("href", "#postuler");
        ["target", "rel"].forEach((n) => a.removeAttribute(n));
      } else if (/postul|candidat|appel|whatsapp/i.test(a.textContent ?? "") && /^(mailto:|tel:|https:\/\/(wa\.me|api\.whatsapp))/i.test(a.getAttribute("href") ?? "")) {
        a.setAttribute("href", "#postuler");
        a.setAttribute("data-postuler", "1");
      }
    });
  }

  // Objet demandé : celui du lien, ou celui cité dans la consigne s'il est plus complet.
  const poste = posteLisible(titre);
  let modele = "";
  if (direct?.kind === "mail") modele = parametre(direct.href, "subject");
  if (direct?.kind === "whatsapp") modele = parametre(direct.href, "text");
  const cite = /objet[^«"“]{0,40}[«"“]\s*([^»"”]{3,120}?)\s*[»"”]/i.exec(consignes.join(" "))?.[1];
  if (cite && direct?.kind === "mail" && (!modele || lireObjet(cite).champs.length > lireObjet(modele).champs.length)) modele = cite;
  const objetParDefaut = !propre(modele);
  let lu = lireObjet(objetParDefaut ? (langue === "en" ? `Application – ${poste}` : `Candidature – ${poste}`) : modele);
  if (objetParDefaut && postes.length >= 2) {
    lu = { objet: [langue === "en" ? "Application – " : "Candidature – ", 0], champs: [{ type: "poste", libelle: "Le poste qui t'intéresse" }] };
  }

  return {
    bodyHtml: racine.innerHTML,
    aEnvoyer,
    consignes,
    limite: dateIso(texte, langue === "en"),
    // « le cas échéant », « si disponible » : au candidat de voir, le message ne l'affirme pas.
    pieces: piecesDans([...aEnvoyer, ...consignes].map((l) => l.replace(/\([^)]*si (?:disponible|possible)[^)]*\)/gi, "").replace(/ou (?:une )?attestation[^,;]*/gi, "")).filter((l) => !/le cas [ée]ch[ée]ant|si (?:disponible|possible)|atout|facultati|optional/i.test(l)).join(" ; "), langue),
    postes,
    objet: lu.objet,
    champs: lu.champs,
    langue,
  };
}

export type Reponses = { champs: Record<number, string>; nom: string };

/** Objet complet, ou null tant qu'un blanc demandé n'est pas rempli. */
export function objetRempli(g: ApplyGuide, r: Reponses): string | null {
  const morceaux = g.objet.map((m) => {
    if (typeof m === "string") return m;
    const champ = g.champs[m];
    return champ?.type === "nom" ? propre(r.nom) : propre(r.champs[m]);
  });
  if (morceaux.some((m, i) => typeof g.objet[i] === "number" && !m)) return null;
  return propre(morceaux.join(""));
}

export function posteChoisi(g: ApplyGuide, r: Reponses, titre: string): string {
  const i = g.champs.findIndex((c) => c.type === "poste");
  if (i >= 0 && propre(r.champs[i])) return propre(r.champs[i]);
  // « Candidature – Agent de sécurité privée » : le recruteur nomme déjà le poste.
  const nomme = g.objet.length === 1 ? /^candidature\s*[–—-]\s*(.{3,80})$/i.exec(String(g.objet[0]))?.[1] : null;
  return posteLisible(nomme || titre);
}

export function messageCandidature(g: ApplyGuide, r: Reponses, titre: string): string {
  const poste = posteChoisi(g, r, titre);
  const nom = propre(r.nom);
  if (g.langue === "en") {
    const jointes = g.pieces.length > 1 ? `Attached: ${g.pieces.join(", ")}.` : "Please find my CV attached.";
    return `Hello,\n\nI would like to apply for the following position: ${poste}.\n\n${jointes}\n\nI am available for an interview.\n\nKind regards,${nom ? `\n${nom}` : ""}`;
  }
  const jointes = g.pieces.length > 1 ? `Pièces jointes : ${g.pieces.join(", ")}.` : "Vous trouverez mon CV en pièce jointe.";
  return `Bonjour,\n\nJe vous envoie ma candidature pour le poste suivant : ${poste}.\n\n${jointes}\n\nJe suis disponible pour un entretien.\n\nCordialement,${nom ? `\n${nom}` : ""}`;
}

/** Lien complet : adresse, objet et message. */
export function lienComplet(direct: DirectApply, objet: string, message: string): string {
  if (direct.kind === "mail") {
    const q = `subject=${encodeURIComponent(objet)}&body=${encodeURIComponent(message.replace(/\n/g, "\r\n"))}`;
    return `mailto:${(direct.contact ?? "").replace(/\s+/g, "")}?${q}`;
  }
  if (direct.kind === "whatsapp" && objet) {
    const [base, query = ""] = direct.href.split("?");
    const p = new URLSearchParams(query);
    p.delete("text");
    const reste = p.toString();
    return `${base}?${reste ? `${reste}&` : ""}text=${encodeURIComponent(objet)}`;
  }
  return direct.href;
}
