// Codes qui relient un numéro WhatsApp aux alertes JobRadar (table jobradar_whatsapp_links).
//
// - Code du profil : JR- et 6 caractères, valable 30 minutes, créé par la fonction SQL jobradar_whatsapp_link_start
//   pour une personne connectée.
// - Code d'un e-mail d'Ama : JR- et 20 caractères tirés au hasard (100 bits), valable 14 jours. Il sert une seule fois,
//   à relier un numéro aux alertes d'un compte encore jamais relié. Il n'ouvre aucun accès au compte.
//
// La passerelle de Nexora transmet ces messages parce que leur texte nomme JobRadar : garder ce mot dans le message.

export const CODE_RE = /\bJR-[A-Z0-9]{6}(?:[A-Z0-9]{14})?\b/i;
export const JOURS_CODE_EMAIL = 14;

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 signes, sans 0, O, 1 ni I

export function nouveauCodeEmail(): string {
  const octets = crypto.getRandomValues(new Uint8Array(20));
  return "JR-" + [...octets].map((b) => ALPHABET[b % 32]).join("");
}

export function estCodeEmail(code: string): boolean {
  return /^JR-[A-Z0-9]{20}$/i.test(code);
}

export function lienLiaison(numero: string, code: string): string {
  const texte = `Bonjour Ama, je veux recevoir mes offres d'emploi JobRadar ici. Code : ${code}`;
  return `https://wa.me/${numero}?text=${encodeURIComponent(texte)}`;
}
