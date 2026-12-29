import { composerNumero } from "./telephone";

// Contact du recruteur écrit dans la phrase qui dit comment postuler (29/12/2026).
//
// « Envoyez votre CV à rh@… », « Candidature par WhatsApp au 07… » : l'annonce
// donne le moyen, mais sans lien. Le candidat devait le trouver dans le texte et
// le recopier. On le lui met sur le bouton.
// Règle stricte, pour tous les pays : une seule réponse possible, et seulement
// dans une consigne d'envoi. Une adresse citée pour un handicap, une question ou
// la vie privée n'est jamais prise. Dans le doute, rien : l'annonce d'origine reste.

export type ContactEcrit = { kind: "mail" | "whatsapp" | "phone"; href: string };

const EMAIL = /[a-z0-9](?:[a-z0-9._%+-]*[a-z0-9_])?@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi;
const NUMERO = /(?:\+|\b00|\b)\d[\d\s().\u00a0-]{6,18}\d/g;

const ENVOI = /(?:envo(?:i|y)|transm(?:et|is)|adress(?:er|ez|e\s)|soumet|parvenir|d[ée]pos(?:er|ez)|\bsend|\bsubmit|\be-?mail (?:your|us your)|\bforward|\benv[ií](?:[aeé]|ar|en)\b|\bsenden\b|\bschicken\b)/i;
const PIECE = /(?:\bcv\b|c\.v\.|candidature|dossier|lettre de motivation|curriculum|r[ée]sum[ée]\b|\bapplications?\b|cover letter|portfolio|curr[íi]culo|hoja de vida|\bbewerbung|lebenslauf)/i;
/** « Candidature à : », « Pour postuler par mail : », juste avant le contact. */
const ANNONCE = /(?:\bpostul(?:er|ez|e|a|ar|ate)\b|\bcandidat(?:er|ez|e|ures?)\b|\bappl(?:y|ications?)\b)[\s\S]{0,60}(?::|\s[àa]|\bau|\bto|\bvia|\bpor|\bal?|\ban|\bat|\be-?mail|\bcourriel|whats\s?app|\ble|\bcall|\bphone|t[ée]l)[\s(*:!-]*$/i;
/** « Votre candidature sera étudiée… » : une information, pas une consigne. */
const RECIT = /\b(?:sera|seront|will be|reviewed|review|receive|re[çc]ue?s?)\b/i;
const EXCLU =
  /handicap|accessib|accommodation|disabilit|am[ée]nagement|question|renseign|information|\binfos?\b|probl[èe]me|difficult|\bissues\b|technical issue|trouble|tender|appel d['’]offres|fournisseur|supplier|assistance|confidentialit|donn[ée]es personnelles|rgpd|gdpr|privacy|personal data|r[ée]clamation|complaint|fraud|arnaque|scam|suspicious|phishing|unsubscribe|d[ée]sinscri|n['’]envoyez pas|ne pas envoyer|do not (?:send|apply|submit)|pregunt|consulta|discapaci|\bduda|behinder|r[üu]ckfragen|agenc(?:y|ies)/i;
const BOITE_EXCLUE = /^(?:accommodations?|accessib|privacy|dpo|rgpd|gdpr|security|abuse|legal|no-?reply|ne-?pas-?repondre|support|help)/i;

/** La phrase autour du contact : après la dernière fin de phrase, jusqu'à la suivante. */
function phrase(texte: string, debut: number, fin: number) {
  const avantBrut = texte.slice(Math.max(0, debut - 260), debut);
  const coupe = Math.max(avantBrut.search(/[.!?]\s+(?=[\p{Lu}])(?![\s\S]*[.!?]\s+(?=[\p{Lu}]))/u), avantBrut.lastIndexOf("\n\n"));
  const avant = avantBrut.slice(coupe + 1);
  const apres = texte.slice(fin, fin + 80).split(/[.!?](?:\s|$)|\n/)[0];
  return { avant, apres };
}

function consigne(avant: string, apres: string): boolean {
  if (EXCLU.test(avant) || EXCLU.test(apres)) return false;
  return (ENVOI.test(avant) && PIECE.test(avant)) || (ANNONCE.test(avant) && !RECIT.test(avant));
}

/** `texte` : l'annonce sans balises, une ligne par paragraphe. `pays` : code à deux lettres, vide s'il est inconnu. */
export function contactEcrit(texte: string, pays: string): ContactEcrit | null {
  const mails = new Set<string>();
  for (const m of texte.matchAll(EMAIL)) {
    if (BOITE_EXCLUE.test(m[0])) continue;
    const { avant, apres } = phrase(texte, m.index, m.index + m[0].length);
    if (consigne(avant, apres)) mails.add(m[0].toLowerCase());
  }
  if (mails.size === 1) return { kind: "mail", href: `mailto:${[...mails][0]}` };
  if (mails.size > 1) return null;

  const whatsapp = new Set<string>();
  const appels = new Set<string>();
  for (const m of texte.matchAll(NUMERO)) {
    const { avant, apres } = phrase(texte, m.index, m.index + m[0].length);
    if (/@\S*$/.test(avant) || !consigne(avant, apres)) continue;
    const numero = composerNumero(pays, m[0]);
    // Pays inconnu ou numéro mal écrit : aucun indicatif deviné, le numéro reste lisible dans l'annonce.
    if (!numero) continue;
    if (/whats\s?app[\s\S]{0,40}$/i.test(avant) || /^\W{0,3}whats\s?app/i.test(apres)) whatsapp.add(numero);
    else if (/(?:appel|t[ée]l[ée]phon|\bt[ée]l\b|\bcall\b|\bphone\b)[\s\S]{0,40}$/i.test(avant)) appels.add(numero);
  }
  if (whatsapp.size === 1) return { kind: "whatsapp", href: `https://wa.me/${[...whatsapp][0].slice(1)}` };
  if (whatsapp.size === 0 && appels.size === 1) return { kind: "phone", href: `tel:${[...appels][0]}` };
  return null;
}
