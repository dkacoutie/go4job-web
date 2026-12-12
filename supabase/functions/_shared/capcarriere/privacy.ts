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

/** Retire de `text` tout ce qui identifie le candidat. */
export function anonymize(text: string, id: CcIdentite = {}): string {
  let out = text.replace(EMAIL, "[e-mail]").replace(PROFILE_URL, "[lien]").replace(PHONE_INTL, "[téléphone]").replace(PHONE_LOCAL, "[téléphone]");
  const nom = (id.nom ?? "").trim();
  if (nom) {
    // Le nom complet, puis chaque partie de plus de deux lettres.
    const parts = [nom, ...nom.split(/\s+/).filter((p) => p.length > 2)];
    for (const p of parts) {
      out = out.replace(new RegExp(`(^|[^\\p{L}])${escapeRegExp(p)}(?=$|[^\\p{L}])`, "giu"), "$1[candidat]");
    }
  }
  for (const v of [id.email, id.telephone, id.lien]) {
    const t = (v ?? "").trim();
    if (t.length > 4) out = out.split(t).join("[coordonnée]");
  }
  return out;
}

/** La reponse de l'IA ne doit contenir aucune coordonnee : on la nettoie aussi. */
export function stripLeaks(text: string): string {
  return text.replace(EMAIL, "").replace(PROFILE_URL, "").replace(/\[(candidat|e-mail|téléphone|lien|coordonnée)\]/g, "").replace(/[ \t]{2,}/g, " ").trim();
}

/** En-tete du CV rendu au candidat, ajoute apres l'IA. */
export function headerLines(id: CcIdentite): string[] {
  return [id.nom, [id.ville, id.telephone, id.email].filter(Boolean).join(" · "), id.lien].map((s) => (s ?? "").trim()).filter(Boolean);
}
