// Numéros WhatsApp : deux écritures d'un même numéro donnent la même forme complète (28/12/2026).
//
// WhatsApp transmet parfois l'ancienne forme d'un numéro : Côte d'Ivoire sans 01, 05 ou 07, Bénin sans 01, Brésil sans
// le 9 des mobiles, Mexique avec un 1, Argentine sans le 9. Même règle en SQL : private.jobradar_numero_complet.
// Deux numéros complets différents ne se confondent jamais : cette forme sert à retrouver un compte.

export function chiffres(valeur: unknown): string {
  return String(valeur ?? "").replace(/[^0-9]/g, "");
}

/**
 * Forme complète d'un numéro transmis par WhatsApp, telle qu'on l'écrit pour se connecter (sans +).
 * Côte d'Ivoire : le deuxième chiffre de l'ancien numéro donne l'opérateur, donc le début 01, 05 ou 07.
 */
export function formeComplete(valeur: unknown): string {
  const d = chiffres(valeur);
  if (/^225\d{8}$/.test(d)) {
    const op = Number(d[4]);
    return "225" + (op <= 3 ? "01" : op <= 6 ? "05" : "07") + d.slice(3);
  }
  if (/^229\d{8}$/.test(d)) return "22901" + d.slice(3);
  if (/^521\d{10}$/.test(d)) return "52" + d.slice(3);
  if (/^54\d{10}$/.test(d)) return "549" + d.slice(2);
  if (/^55\d{2}[6-9]\d{7}$/.test(d)) return d.slice(0, 4) + "9" + d.slice(4);
  return d;
}

/** Toutes les écritures possibles d'un numéro, pour le retrouver dans une colonne qui garde celle de WhatsApp. */
export function ecritures(valeur: unknown): string[] {
  const d = chiffres(valeur);
  const complet = formeComplete(d);
  const courtes = [
    complet.replace(/^225(01|05|07)(?=\d{8}$)/, "225"),
    complet.replace(/^22901(?=\d{8}$)/, "229"),
    complet.replace(/^(55\d{2})9(?=\d{8}$)/, "$1"),
    complet.replace(/^52(?=\d{10}$)/, "521"),
    complet.replace(/^549(?=\d{10}$)/, "54"),
  ];
  return [...new Set([d, complet, ...courtes])].filter((n) => n && formeComplete(n) === complet);
}
