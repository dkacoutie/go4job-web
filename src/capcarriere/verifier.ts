// Controles faits sur l'appareil, sans IA et sans envoi : longueur, noms, chiffres,
// formules passe-partout. Ils disent si un document a la bonne forme. Ils ne disent
// jamais qu'un document est authentique, ni qu'une candidature sera acceptee.

export type Remarque = { ok: boolean; texte: string };
export type CibleDocument = { formation: string; etablissement: string };
export type CvAVerifier = {
  nom: string;
  mail: string;
  tel: string;
  etudes: { titre: string; dates: string }[];
  experiences: { titre: string; dates: string; details: string[] }[];
};

const nu = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2018\u2019']/g, " ")
    .replace(/[^a-z0-9@%.,/ ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export const compterMots = (s: string) => (s.match(/[\p{L}\p{N}]+(?:[-'\u2019][\p{L}\p{N}]+)*/gu) ?? []).length;

/** Formules que tout le monde peut ecrire : elles ne disent rien du candidat. */
const PASSE_PARTOUT: [RegExp, string][] = [
  [/depuis (toujours|(ma|mon) (plus tendre |jeune )?(enfance|age))/, "depuis toujours"],
  [/(bonnes?|meilleure?s?|grandes?|prestigieuses?) (universites?|ecoles?|etablissements?|formations?)/, "les bonnes universités"],
  [/votre (prestigieu(x|se)|celebre|renommee?) /, "votre prestigieux établissement"],
  [/(realiser|accomplir) mon reve|reve d enfance/, "réaliser mon rêve"],
  [/(je suis|etant) (une personne |quelqu un de )?(tres )?(motivee?|dynamique|serieu(x|se))/, "je suis motivé"],
  [/diplome (reconnu|de qualite)|formation de qualite/, "un diplôme reconnu"],
];
const passePartout = (texte: string) => {
  const t = nu(texte);
  return PASSE_PARTOUT.filter(([r]) => r.test(t)).map(([, nom]) => nom);
};

const MOTS_CREUX = new Set("de des du la le les et en a au aux d l pour par sur un une dans".split(" "));
const TYPES = new Set("master licence maitrise bachelier baccalaureat bachelor dess dec but doctorat diplome parcours annee universite ecole institut faculte college haute hautes cegep iae mention specialise science sciences of the in and".split(" "));
/** Vrai si la moitie au moins des mots propres a ce nom sont dans le texte ; plus de la moitie si strict. */
export function citeNom(texte: string, nom: string, strict = false): boolean {
  const t = ` ${nu(texte).replace(/[.,/]/g, " ")} `;
  const mots = [...new Set(nu(nom).replace(/[.,/]/g, " ").split(" "))].filter((m) => m.length > 2 && !MOTS_CREUX.has(m));
  const propres = mots.filter((m) => !TYPES.has(m));
  const cherche = propres.length ? propres : mots;
  if (!cherche.length) return true;
  return cherche.filter((m) => t.includes(` ${m} `)).length >= (strict ? Math.floor(cherche.length / 2) + 1 : Math.ceil(cherche.length / 2));
}

const TROUS = /\[[^\]]{0,60}\]|\{[^}]{0,60}\}|x{3,}|_{3,}|\.{6,}|nom de l.{0,3}(etablissement|universite|ecole)|a completer/i;

export function verifierLettre(texte: string, cible: CibleDocument): Remarque[] {
  const n = compterMots(texte);
  if (n < 20) return [{ ok: false, texte: "Colle ou écris d'abord ton texte. Il n'y a presque rien à lire." }];
  const out: Remarque[] = [];
  if (n < 150) out.push({ ok: false, texte: `${n} mots, c'est court. Une lettre en compte souvent entre 200 et 400.` });
  else if (n > 500) out.push({ ok: false, texte: `${n} mots, c'est long. Vise une page, soit 400 mots environ, sauf consigne de l'école.` });
  else out.push({ ok: true, texte: `${n} mots, la longueur convient pour une page.` });
  const etab = citeNom(texte, cible.etablissement);
  out.push({ ok: etab, texte: etab ? "L'établissement est nommé." : `Le nom de l'établissement manque : ${cible.etablissement}.` });
  const form = citeNom(texte, cible.formation, true);
  out.push({ ok: form, texte: form ? "La formation est nommée." : `Le nom de la formation manque : ${cible.formation}.` });
  if (TROUS.test(texte)) out.push({ ok: false, texte: "Il reste un blanc à remplir, comme un crochet ou « à compléter »." });
  const chiffre = /\d/.test(texte);
  out.push({ ok: chiffre, texte: chiffre ? "Il y a au moins un fait chiffré ou daté." : "Aucun chiffre ni aucune date. Un fait précis de ton parcours rend le texte crédible." });
  const creux = passePartout(texte);
  if (creux.length) out.push({ ok: false, texte: `Formule que tout le monde écrit : « ${creux[0]} ». Remplace-la par une raison à toi.` });
  if (!/[\u00e0\u00e2\u00e7\u00e8-\u00eb\u00ee\u00ef\u00f4\u00f9\u00fb]/i.test(texte) && /\b(je|vous|une|des)\b/i.test(texte)) out.push({ ok: false, texte: "Le texte n'a aucun accent. Relis-le avec un correcteur." });
  return out;
}

export function verifierReponse(texte: string): Remarque[] {
  const n = compterMots(texte);
  if (n < 5) return [{ ok: false, texte: "Réponds d'abord, à voix haute ou au clavier." }];
  const out: Remarque[] = [];
  // Environ 140 mots par minute a l'oral.
  const s = Math.max(5, Math.round((n / 140) * 12) * 5);
  const duree = s < 60 ? `${s} secondes` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ""}`;
  if (s < 30) out.push({ ok: false, texte: `Environ ${duree} à l'oral. C'est bref : ajoute un exemple vécu.` });
  else if (s > 120) out.push({ ok: false, texte: `Environ ${duree} à l'oral. Garde l'essentiel, en moins de deux minutes.` });
  else out.push({ ok: true, texte: `Environ ${duree} à l'oral, c'est une bonne durée.` });
  const exemple = /\d/.test(texte) || /\b(stage|projet|memoire|association|travaille|emploi|enquete|benevol\w*|entreprise|cooperative)\b/.test(nu(texte));
  out.push({ ok: exemple, texte: exemple ? "Tu t'appuies sur un fait de ton parcours." : "Il manque un fait vécu : un stage, un projet, un cours, un résultat." });
  const lien = /\b(parce que|car|donc|pour|afin|ainsi|grace a|c est pourquoi)\b/.test(nu(texte));
  if (!lien) out.push({ ok: false, texte: "Dis pourquoi : relie ton exemple à la formation avec « parce que » ou « pour »." });
  const creux = passePartout(texte);
  if (creux.length) out.push({ ok: false, texte: `« ${creux[0][0].toUpperCase()}${creux[0].slice(1)} » vaut pour tout le monde. Cite un cours ou un projet précis.` });
  return out;
}

export function verifierCv(cv: CvAVerifier): Remarque[] {
  const out: Remarque[] = [];
  const contact = !!cv.nom.trim() && /^\S+@\S+\.\S+$/.test(cv.mail.trim()) && cv.tel.replace(/\D/g, "").length >= 6;
  out.push({ ok: contact, texte: contact ? "Le nom, le téléphone et l'e-mail sont là." : "Complète ton nom, ton téléphone et ton e-mail." });
  const etudes = cv.etudes.filter((e) => e.titre.trim());
  out.push(etudes.length ? { ok: true, texte: "Tes études sont indiquées." } : { ok: false, texte: "Ajoute ton diplôme ou ton année en cours." });
  const exp = cv.experiences.filter((e) => e.titre.trim());
  if (!exp.length) out.push({ ok: false, texte: "Ajoute au moins un stage, un projet ou une activité." });
  const sansDate = [...etudes, ...exp].filter((e) => !/\d{4}/.test(e.dates)).map((e) => e.titre.trim());
  if (sansDate.length) out.push({ ok: false, texte: `Il manque une année ici : ${sansDate.join(" ; ")}.` });
  else if (etudes.length) out.push({ ok: true, texte: "Chaque ligne a une date." });
  if (exp.length) {
    const chiffre = exp.some((e) => e.details.some((d) => /\d/.test(d)));
    out.push({ ok: chiffre, texte: chiffre ? "Tu montres au moins un résultat chiffré." : "Ajoute un nombre : combien de personnes, de pages ou de jours ?" });
  }
  return out;
}

/** Projet d'etudes : un seul texte pour tous les voeux en France. */
export function verifierProjet(texte: string): Remarque[] {
  const n = compterMots(texte);
  if (n < 20) return [{ ok: false, texte: "Colle ou écris d'abord ton projet. Il n'y a presque rien à lire." }];
  const t = nu(texte);
  const out: Remarque[] = [];
  const signes = texte.trim().length;
  if (signes < 900) out.push({ ok: false, texte: `${signes} signes, c'est court. Un projet clair en compte souvent entre 1 500 et 2 000.` });
  else if (signes > 2500) out.push({ ok: false, texte: `${signes} signes, c'est long. Vérifie la limite de la plateforme avant de coller ton texte.` });
  else out.push({ ok: true, texte: `${signes} signes, la longueur convient.` });
  const passe = /\b(licence|bac|master|etudes?|stage|memoire|cours|diplome)\b/.test(t);
  out.push({ ok: passe, texte: passe ? "Ton parcours est présent." : "Ton parcours manque : dis ce que tu as étudié." });
  const apres = /\b(metier|travailler|devenir|poste|carriere|emploi|exercer|entreprise)\b/.test(t);
  out.push({ ok: apres, texte: apres ? "Tu dis ce que tu feras après." : "Dis quel métier tu vises après la formation." });
  if (TROUS.test(texte)) out.push({ ok: false, texte: "Il reste un blanc à remplir, comme un crochet ou « à compléter »." });
  const chiffre = /\d/.test(texte);
  out.push({ ok: chiffre, texte: chiffre ? "Il y a au moins un fait chiffré ou daté." : "Aucun chiffre ni aucune date. Ajoute un fait précis." });
  const creux = passePartout(texte);
  if (creux.length) out.push({ ok: false, texte: `Formule que tout le monde écrit : « ${creux[0]} ». Remplace-la par une raison à toi.` });
  return out;
}
