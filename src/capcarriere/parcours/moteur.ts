// Compare les reponses du candidat aux conditions publiees de chaque fiche.
// Trois resultats :
//   correspond : toutes les conditions comparables sont remplies ;
//   verifier   : une condition reste ouverte ;
//   non        : une condition publiee n'est pas remplie, avec la raison.
// L'ecole decide toujours : aucune phrase ne promet une admission.
import { CAMPUS_FRANCE, FICHES, NIVEAU_ENTREE, REGLES_PAYS } from "./donnees.ts";
import type { EntreePays, EspaceCampusFrance } from "./donnees.ts";
import { DOMAINE, listeDomaines, voisinsDe } from "./domaines.ts";
import { PAYS } from "./pays.ts";
import { normaliser } from "./comprendre.ts";
import type { Avis, CodeBlocage, Fiche, PaysEtude, Reponses } from "./types.ts";

// ---------------------------------------------------------------- niveau

const VALEUR_FICHE: Record<string, number> = { baccalauréat: 0, "bac+2": 2, licence: 3, "bac+4": 4, "bac+5": 5 };
const NOM_ACQUIS = ["le bac", "un bac+1", "un bac+2", "une licence ou un bac+3", "un bac+4", "un bac+5"];

/** Annees d'etudes apres le bac, validees ou en passe de l'etre. */
export function acquis(r: Reponses): number | undefined {
  if (!r.niveau) return undefined;
  if (r.niveau === "lycee" || r.niveau === "bac") return 0;
  const n = Number(r.niveau);
  return r.etat === "arretee" ? n - 1 : n;
}
export function sousReserve(r: Reponses): boolean {
  return r.niveau === "lycee" || (r.niveau !== undefined && r.niveau !== "bac" && r.etat !== "reussie" && r.etat !== "arretee");
}
export function nomAcquis(n: number): string {
  return NOM_ACQUIS[Math.max(0, Math.min(5, n))];
}

/** Nom du niveau dans niveauEntree.json. */
function cleNiveau(r: Reponses): string[] {
  const n = acquis(r);
  if (n === undefined) return [];
  if (r.niveau === "lycee") return ["terminale"];
  if (n === 0) return ["bac"];
  const encours = sousReserve(r);
  if (n >= 5) return ["bac5_valide"];
  if (n === 4) return ["bac4_valide"];
  if (n === 3) return encours ? ["licence3_en_cours", "licence_validee"] : ["licence_validee"];
  return encours ? [`bac${n}_en_cours`, `bac${n}_valide`] : [`bac${n}_valide`];
}

/** L'entree a demander dans un pays, selon les regles publiees. */
export function conseilEntree(pays: keyof typeof NIVEAU_ENTREE.pays, r: Reponses): { entree: string; message?: string; decide: string } | null {
  const p: EntreePays = NIVEAU_ENTREE.pays[pays];
  for (const cle of cleNiveau(r)) {
    const regle = p.regles.find((x) => x.si.includes(cle));
    if (regle) return { entree: regle.entree[0], message: regle.message, decide: p.qui_decide };
  }
  return null;
}

// ---------------------------------------------------------------- pays

const NOMS = new Map<string, string>();
for (const [code, nom, ...autres] of PAYS) for (const n of [nom, ...autres]) NOMS.set(normaliser(n), code);
/** Code d'un pays a partir de son nom courant. */
export function codePays(nom: string): string | undefined {
  return NOMS.get(normaliser(nom));
}
export function nomPays(code: string): string {
  return PAYS.find((p) => p[0] === code)?.[1] ?? code;
}
export function chercherPays(texte: string, max = 6): { code: string; nom: string }[] {
  const q = normaliser(texte);
  if (!q) return [];
  return PAYS.map(([code, ...noms]) => {
    const n = noms.map(normaliser);
    const p = n.some((x) => x === q) ? 3 : n.some((x) => x.startsWith(q)) ? 2 : n.some((x) => x.split(" ").some((m) => m.startsWith(q))) ? 1 : 0;
    return { code, nom: noms[0], p };
  })
    .filter((x) => x.p)
    .sort((a, b) => b.p - a.p)
    .slice(0, max)
    .map(({ code, nom }) => ({ code, nom }));
}

const PREP: Record<PaysEtude, string> = { France: "en France", Canada: "au Canada", Belgique: "en Belgique" };
export const enPays = (p: PaysEtude) => PREP[p];

// ---------------------------------------------------------------- prix, dates

const euros = (n: number) => `${n.toLocaleString("fr-FR").replace(/\u202f/g, " ")} €`;

/** Prix court. En Belgique, il depend de la nationalite et du type d'ecole. */
export function prixDe(f: Fiche, r: Reponses): { texte: string; tri: number | null } {
  if (f.prix) return f.prix;
  if (f.pays !== "Belgique") return { texte: "montant sur la page officielle", tri: null };
  const b = REGLES_PAYS.belgique;
  if (!r.nationalite) return { texte: `${euros(b.minerval)} ou ${euros(b.plein)} par an, selon ta nationalité`, tri: b.plein };
  const haute = /haute [ée]cole/i.test(f.etablissement);
  const reduit = REGLES_PAYS.europe.includes(r.nationalite) || b.exemptes_partout.includes(r.nationalite) || (!haute && b.exemptes_universite.includes(r.nationalite));
  return reduit ? { texte: `${euros(b.minerval)} par an avec ta nationalité`, tri: b.minerval } : { texte: `${euros(b.plein)} par an avec ta nationalité`, tri: b.plein };
}

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
export function dateLongue(iso: string): string {
  const [a, m, j] = iso.split("-").map(Number);
  return `${j === 1 ? "1er" : j} ${MOIS[m - 1]} ${a}`;
}
function joursEntre(iso: string, aujourdhui: string): number {
  return Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${aujourdhui}T00:00:00Z`)) / 86_400_000);
}
export function dateDuJour(): string {
  return new Date().toISOString().slice(0, 10);
}

// ---------------------------------------------------------------- langues

const CECR = ["aucun", "A1", "A2", "B1", "B2", "C1", "C2"];
const niveauLangue = (s: string | null | undefined) => (s ? CECR.indexOf(/\b([ABC][12])\b/.exec(s)?.[1] ?? "") : -1);

// ---------------------------------------------------------------- domaines

/**
 * Domaines vises. S'il hesite, on part de ses etudes et de leurs voisins.
 * Tant que la question n'est pas posee, aucun domaine n'est ecarte.
 */
export function domainesVises(r: Reponses): string[] | undefined {
  if (r.cible === undefined) return undefined;
  if (Array.isArray(r.cible) && r.cible.length) return r.cible;
  if (r.domaines?.length) return r.domaines;
  return undefined;
}

// ---------------------------------------------------------------- comparaison

const point = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const minuscule = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const virgule = (n: number) => String(n).replace(".", ",");

const REFAIRE = "Tu referais une 3e année, utile si tu veux changer de domaine";

export function comparer(f: Fiche, r: Reponses, aujourdhui: string): Avis {
  const raisons: string[] = [];
  const aVerifier: string[] = [];
  const aPrevoir: string[] = [];
  const blocages: Avis["blocages"] = [];
  const non = (code: CodeBlocage, texte: string, issue?: string) => blocages.push({ code, texte, issue });
  const g = f.regles;
  let voisin = false;
  let refaire = false;
  let entree: Avis["entree"] = null;

  if (r.pays?.length && !r.pays.includes(f.pays)) non("pays", `C'est ${enPays(f.pays)}`);

  // Niveau d'entree
  const a = acquis(r);
  const demandes = [g.niveau_entree, ...g.niveau_entree_aussi].map((x) => VALEUR_FICHE[x ?? ""]).filter((x) => x !== undefined);
  const mini = Math.min(...demandes);
  if (a !== undefined && demandes.length) {
    const reserve = !sousReserve(r) ? "" : r.niveau === "lycee" ? ", si tu l'obtiens cette année" : ", si tu valides ton année";
    if (mini > a) {
      non("niveau", `Il faut ${nomAcquis(mini)} pour l'entrée`, mini - a === 1 ? "Possible dans un an, avec une année de plus validée" : undefined);
    } else if (f.type === "bourse") {
      raisons.push(`Ouverte avec ${nomAcquis(mini)}${reserve}`);
      if (r.entree === "reprise" && mini >= 3) non("entree", "Elle finance un master, tu préfères reprendre une licence");
    } else {
      // Avec un bac+4 ou un bac+5, un master commence normalement en 1re annee.
      const juste = demandes.some((d) => d === a) || (a >= 3 && mini >= 3);
      entree = juste ? "suite" : "reprise";
      const deja = a >= 3 && mini < 3;
      const prepa = estPreparatoire(f);
      // Une licence en poche, une troisieme annee a refaire : utile pour changer de domaine.
      if (a === 3 && mini === 2 && !r.entree) {
        voisin = true;
        refaire = true;
        raisons.push(REFAIRE);
      } else if (entree === "reprise") {
        if (deja && r.entree !== "reprise" && r.entree !== "tout") non("deja", "Tu as déjà ce niveau", "Dis-nous que tu veux changer de domaine pour la voir");
        else if (r.entree === "suite") non("entree", "Tu recommencerais le programme au début");
        else if (a >= 3 && mini === 2) raisons.push(REFAIRE);
        else if (prepa) raisons.push("Une année pour te mettre à niveau avant le programme choisi");
        else raisons.push(a === 0 ? `Ouverte avec ${nomAcquis(mini)}` : "Tu pars du début, et tu peux demander que tes cours réussis soient reconnus");
      } else {
        if (r.entree === "reprise") non("entree", "Elle continue tes études, tu préfères reprendre au début");
        else {
          raisons.push(`Ouverte avec ${nomAcquis(demandes.includes(a) ? a : mini)}${reserve}`);
          if (prepa) raisons.push("Une année pour te mettre à niveau avant le programme choisi");
        }
      }
    }
  } else if (a === undefined) aVerifier.push(`Diplôme demandé\u00a0: ${NOM_ACQUIS[mini] ?? "à lire sur la page officielle"}`);

  // Domaine
  const vises = domainesVises(r);
  if (vises && !g.domaines.includes("*")) {
    const communs = vises.filter((d) => g.domaines.includes(d));
    if (communs.length) raisons.unshift(`Dans le domaine que tu vises, ${listeDomaines(communs)}`);
    else {
      const proches = voisinsDe(vises).filter((d) => g.domaines.includes(d));
      if (proches.length && !refaire) {
        voisin = true;
        raisons.unshift(`Domaine voisin\u00a0: ${listeDomaines(proches.slice(0, 2))}`);
      } else non("domaine", `C'est en ${listeDomaines(g.domaines.slice(0, 2))}`);
    }
    if (r.domaines?.length && entree === "suite" && a !== undefined && a >= 2 && !blocages.length) {
      const proche = [...r.domaines, ...voisinsDe(r.domaines)].some((d) => g.domaines.includes(d));
      if (!proche) aVerifier.push(`Tes études en ${listeDomaines(r.domaines)} sont loin de ce domaine\u00a0: explique ce changement`);
    }
  } else if (g.domaines.includes("*")) raisons.push(f.type === "bourse" ? "Ouverte à tous les domaines, dans les formations qui participent" : "Ouverte à tous les domaines");

  // Nationalite
  const dans = (l: string[]) => l.some((n) => codePays(n) === r.nationalite);
  if (g.nationalites_acceptees) {
    if (!r.nationalite) aVerifier.push("Réservée à certaines nationalités");
    else if (dans(g.nationalites_acceptees)) raisons.push(`Ouverte à ta nationalité`);
    else non("nationalite", "Ta nationalité n'est pas dans la liste publiée");
  }
  if (g.nationalites_exclues && r.nationalite && dans(g.nationalites_exclues)) non("nationalite", "Fermée à ta nationalité");

  // Moyenne : seulement dans la meme echelle, et pour le bon diplome
  const note = g.note_minimale_publiee;
  if (note) {
    const demande = `${virgule(note.seuil)} sur ${note.echelle}`;
    // Le candidat donne la moyenne de son dernier niveau : on ne la compare
    // qu'a un seuil qui porte sur ce meme niveau.
    if (g.note_porte_sur === "moyenne du bac" && a !== undefined && a > 0) aVerifier.push(`Moyenne demandée au bac\u00a0: ${demande}`);
    else if (g.note_porte_sur === "études supérieures" && a === 0) aVerifier.push(`Moyenne demandée pendant tes études supérieures\u00a0: ${demande}`);
    else if (!r.moyenne) aVerifier.push(`Moyenne demandée\u00a0: ${demande}`);
    else if (r.moyenne.echelle !== note.echelle) aVerifier.push(`Moyenne demandée\u00a0: ${demande}. L'école convertit elle-même ta note`);
    else if (r.moyenne.valeur >= note.seuil) raisons.push(`Moyenne demandée\u00a0: ${demande}, tu as ${virgule(r.moyenne.valeur)}`);
    else non("note", `Moyenne demandée\u00a0: ${demande}, tu as ${virgule(r.moyenne.valeur)}`, "Une année plus forte peut changer ce point");
  }

  // Langues : jamais eliminatoires, elles disent quoi preparer
  const fr = niveauLangue(g.francais);
  if (g.francais && /recommandé|pilote/.test(g.francais)) aPrevoir.push(/pilote/.test(g.francais) ? `Français ${CECR[fr]}, demandé seulement pour le programme pilote` : `Français ${CECR[fr]} recommandé`);
  else if (fr > 0) {
    if (!r.francais) aVerifier.push(`Français\u00a0: niveau ${CECR[fr]} demandé`);
    else if (r.francais === "etudes") aPrevoir.push(`Français ${CECR[fr]}\u00a0: demande à l'école si tes études en français suffisent, ou s'il faut un test`);
    else if (niveauLangue(r.francais) >= fr) aPrevoir.push(`Un test de français qui prouve ton niveau ${CECR[fr]}`);
    else aVerifier.push(`Français\u00a0: niveau ${CECR[fr]} demandé, tu as ${r.francais}`);
  }
  else if (g.francais) {
    if (r.francais === "etudes") aPrevoir.push("Une preuve de ton niveau de français : demande à l'école si tes études suffisent");
    else aVerifier.push("Français : une preuve de niveau est demandée");
  } else if (/^français/.test(f.langue) && (r.francais === "A2" || r.francais === "B1")) aVerifier.push("Les cours sont en français : demande le niveau attendu");
  const en = niveauLangue(g.anglais);
  if (g.anglais && /selon|si l'anglais|IELTS (?:Academic|5)|TOEFL/.test(g.anglais)) aVerifier.push(`Anglais demandé\u00a0: ${g.anglais}`);
  else if (en > 0) {
    if (!r.anglais) aVerifier.push(`Anglais\u00a0: niveau ${CECR[en]} demandé`);
    else if (CECR.indexOf(r.anglais) >= en) aPrevoir.push(`Un test d'anglais qui prouve ton niveau ${CECR[en]}`);
    else aVerifier.push(r.anglais === "aucun" ? `Anglais\u00a0: niveau ${CECR[en]} demandé` : `Anglais\u00a0: niveau ${CECR[en]} demandé, tu as ${r.anglais}`);
  } else if (g.anglais && /^lecture/.test(g.anglais)) {
    if (!r.anglais || r.anglais === "aucun" || r.anglais === "A2") aVerifier.push("Anglais : il faut pouvoir lire des textes en anglais");
  } else if (g.anglais) aVerifier.push(/nécessaire/.test(g.anglais) ? "Anglais : une preuve de niveau peut être demandée" : "Anglais : une preuve de niveau est demandée");
  else if (/^anglais/.test(f.langue) && (r.anglais === "aucun" || r.anglais === "A2")) aVerifier.push("Les cours sont en anglais");

  // Equivalence belge du bac
  if (g.equivalence_du_bac_deja_obtenue) {
    if (r.equivalence === true) raisons.push("Tu as déjà l'équivalence de ton bac");
    else if (r.equivalence === false && r.rentree !== "2028") non("equivalence", "L'équivalence de ton bac doit être obtenue avant le dépôt", "Demande-la dès maintenant pour la rentrée 2028");
    else if (r.equivalence === false) aPrevoir.push("L'équivalence belge de ton bac, à demander dès maintenant");
    else aVerifier.push("L'équivalence belge du bac doit être obtenue avant le dépôt");
  }

  // Age
  if (g.age_moins_de) {
    if (r.age === undefined) aVerifier.push(`Limite d'âge\u00a0: moins de ${g.age_moins_de} ans`);
    else if (r.age < g.age_moins_de) raisons.push(`Moins de ${g.age_moins_de} ans demandé`);
    else non("age", `Il faut avoir moins de ${g.age_moins_de} ans`);
  }

  // Date : celle de l'ecole, et celle de l'espace Campus France du pays de residence
  let jours: number | null = null;
  let limite: Avis["limite"] = null;
  const confirmee = f.statut_date === "2027 confirmée";
  if (r.rentree === "2028") {
    aPrevoir.push(g.date_limite_iso && confirmee ? `Repère pour 2028\u00a0: cette année, la date limite est le ${dateLongue(g.date_limite_iso)}` : "La date pour 2028 sera publiée par l'école");
  } else {
    if (g.date_limite_iso) limite = { iso: g.date_limite_iso, sure: confirmee, campusFrance: false };
    let doute: string | null = null;
    if (g.date_a_verifier_espace_campus_france && (!lieu(r) || enProcedure(r))) {
      const espace = espaceCampusFrance(r);
      const premiere = demandes.includes(0) && (a === undefined || a === 0 || !demandes.includes(a));
      const iso = espace ? (premiere ? espace.premiere_annee : espace.autres_niveaux) : null;
      if (espace && iso && espace.confirmee) {
        // Une date sure du pays : la plus proche des deux est celle a tenir.
        if (!limite || !limite.sure || iso <= limite.iso) limite = { iso, sure: true, campusFrance: true };
      } else if (espace && iso && joursEntre(iso, aujourdhui) < 0) doute = `Campus France avait annoncé le ${dateLongue(iso)} pour ton pays\u00a0: vérifie si le dépôt est encore ouvert`;
      else if (espace && iso) doute = `Campus France annonce le ${dateLongue(iso)} pour ton pays\u00a0: date à confirmer`;
      else if (espace) doute = "Campus France n'a pas encore publié de date sûre pour ton pays";
      else doute = lieu(r) ? "Campus France peut fermer avant l'école dans ton pays : vérifie sa date" : "La date dépend de ton pays de résidence";
    }
    if (limite) jours = joursEntre(limite.iso, aujourdhui);
    if (limite && jours !== null && jours < 0) non("date", limite.campusFrance ? `Campus France a fermé le dépôt le ${dateLongue(limite.iso)} dans ton pays` : `La date limite du ${dateLongue(limite.iso)} est passée`, "À préparer pour la rentrée 2028");
    else {
      if (doute) aVerifier.push(doute);
      if (limite ? !limite.sure : !doute) aVerifier.push("Date à confirmer sur la page officielle");
    }
  }

  for (const p of g.points_a_dire) aVerifier.push(point(p));
  if (f.pays === "France" && f.type === "formation" && enProcedure(r)) aPrevoir.push("La procédure Études en France, demandée dans ton pays de résidence");
  if (r.nationalite && REGLES_PAYS.europe.includes(r.nationalite) && f.type === "formation" && f.pays !== "Canada" && f.prix) aPrevoir.push("Avec ta nationalité, les droits peuvent être plus bas : demande le tarif à l'école");

  // Le depot en personne est deja dit par la consigne de l'ecole.
  const conseils = g.conseils.filter((p) => !(f.intermediaire_refuse === "oui" && /déposer soi-même|déposée par toi-même/.test(p))).map(point);
  const consignes: string[] = [];
  if (f.aide_ia === "interdite") consignes.push("La lettre doit être écrite sans IA. Ici, on te pose les questions et tu écris.");
  else if (f.mode_du_pack === "guidage seul") consignes.push("Pour cette école, on te guide et on vérifie les pièces, sans écrire à ta place.");
  if (f.intermediaire_refuse === "oui") consignes.push("Cette école veut que tu déposes ton dossier toi-même. Personne ne doit le faire à ta place.");

  return { fiche: f, etat: blocages.length ? "non" : aVerifier.length ? "verifier" : "correspond", voisin, entree, raisons, aVerifier, aPrevoir, conseils, consignes, blocages, prix: prixDe(f, r), limite, jours };
}

/** Pays ou il habite, celui de sa nationalite par defaut. */
export function lieu(r: Reponses): string | undefined {
  return r.residence ?? r.nationalite;
}
/** Son pays passe-t-il par la procedure Études en France ? */
export function enProcedure(r: Reponses): boolean {
  return lieu(r) !== undefined && REGLES_PAYS.etudes_en_france.includes(lieu(r)!);
}
const ESPACES = new Map(CAMPUS_FRANCE.map((e) => [codePays(e.pays), e]));
export function espaceCampusFrance(r: Reponses): EspaceCampusFrance | undefined {
  return ESPACES.get(lieu(r));
}

// ---------------------------------------------------------------- liste

export const estPreparatoire = (f: Fiche) => /préparatoire/.test(f.niveau);

export type Bilan = {
  tous: Avis[];
  formations: Avis[];
  /** Annees preparatoires : sans diplome a la fin, donc comptees a part. */
  preparatoires: Avis[];
  voisines: Avis[];
  bourses: Avis[];
  ecartees: Avis[];
};

function ordre(r: Reponses) {
  const rang = { correspond: 0, verifier: 1, non: 2 };
  const serre = r.budget === "bourse" || r.budget === "partie";
  return (x: Avis, y: Avis) =>
    rang[x.etat] - rang[y.etat] ||
    // La suite des etudes d'abord, puis ce qui demande de recommencer.
    Number(x.entree === "reprise") - Number(y.entree === "reprise") ||
    (serre ? (x.prix.tri ?? 99_999) - (y.prix.tri ?? 99_999) : 0) ||
    x.aVerifier.length - y.aVerifier.length ||
    (x.prix.tri ?? 99_999) - (y.prix.tri ?? 99_999) ||
    x.fiche.id.localeCompare(y.fiche.id);
}

/** La bourse depend d'une universite : elle va sous une formation de celle-ci. */
export function bourseDe(b: Fiche, f: Fiche): boolean {
  return b.regles.liee_a_ids?.includes(f.etablissement_id) ?? false;
}

/** Bourses que la liste montre vraiment : directes et utiles, ou liees a une formation retenue. */
function visibles(bourses: Avis[], formations: Avis[]): Avis[] {
  return bourses.filter((x) => {
    if (x.fiche.regles.liee_a_ids) return formations.some((f) => bourseDe(x.fiche, f.fiche));
    // Une aide generale demande une formation dans le meme pays. Les autres sont
    // deja attachees a un programme precis.
    return !x.fiche.regles.domaines.includes("*") || formations.some((f) => f.fiche.pays === x.fiche.pays);
  });
}

export function bilan(r: Reponses, aujourdhui = dateDuJour(), fiches: Fiche[] = FICHES): Bilan {
  const tous = fiches.map((f) => comparer(f, r, aujourdhui));
  const tri = ordre(r);
  const ouvertes = tous.filter((x) => x.etat !== "non");
  const f = ouvertes.filter((x) => x.fiche.type === "formation");
  const formations = f.filter((x) => !x.voisin && !estPreparatoire(x.fiche)).sort(tri);
  const preparatoires = f.filter((x) => !x.voisin && estPreparatoire(x.fiche)).sort(tri);
  const voisines = f.filter((x) => x.voisin && !estPreparatoire(x.fiche)).sort(tri);
  return {
    tous,
    formations,
    preparatoires,
    voisines,
    bourses: visibles(ouvertes.filter((x) => x.fiche.type === "bourse" && !x.voisin), [...formations, ...preparatoires, ...voisines]).sort(tri),
    ecartees: tous.filter((x) => x.etat === "non" && x.fiche.type === "formation"),
  };
}

/** Bourses directes, puis celles d'une universite presente dans la liste. */
export function boursesDirectes(b: Bilan): Avis[] {
  return b.bourses.filter((x) => !x.fiche.regles.liee_a_ids);
}
export function boursesLiees(b: Bilan, f: Fiche): Avis[] {
  return b.bourses.filter((x) => bourseDe(x.fiche, f));
}

// ---------------------------------------------------------------- effet d'une reponse

const PHRASE: Record<CodeBlocage, (n: number) => string> = {
  pays: (n) => `${n} ${n > 1 ? "sont" : "est"} dans un autre pays`,
  niveau: (n) => `${n} ${n > 1 ? "demandent" : "demande"} un diplôme plus avancé`,
  deja: (n) => `${n} ${n > 1 ? "correspondent" : "correspond"} à un niveau que tu as déjà`,
  entree: (n) => `${n} ne ${n > 1 ? "vont" : "va"} pas avec l'entrée choisie`,
  domaine: (n) => `${n} ${n > 1 ? "sont" : "est"} dans un autre domaine`,
  nationalite: (n) => `${n} ne ${n > 1 ? "prennent" : "prend"} pas ta nationalité`,
  note: (n) => `${n} ${n > 1 ? "demandent" : "demande"} une moyenne plus haute`,
  equivalence: (n) => `${n} ${n > 1 ? "exigent" : "exige"} l'équivalence du bac dès le dépôt`,
  age: (n) => `${n} ${n > 1 ? "ont" : "a"} une limite d'âge`,
  date: (n) => `${n} ${n > 1 ? "ont" : "a"} une date limite passée`,
};

export type Effet = { avant: number; apres: number; phrases: string[] };

/** Ce que la derniere reponse a change dans la liste, et pourquoi. */
export function effet(avant: Bilan, apres: Bilan): Effet {
  const vues = new Set(apres.formations.map((x) => x.fiche.id));
  const parties = avant.formations.filter((x) => !vues.has(x.fiche.id)).map((x) => apres.tous.find((y) => y.fiche.id === x.fiche.id)!);
  const phrases: string[] = [];
  const parCode = new Map<CodeBlocage, number>();
  for (const x of parties) if (x.blocages.length) parCode.set(x.blocages[0].code, (parCode.get(x.blocages[0].code) ?? 0) + 1);
  for (const [code, n] of [...parCode].sort((a, b) => b[1] - a[1])) phrases.push(PHRASE[code](n));
  const v = parties.filter((x) => !x.blocages.length && x.voisin).length;
  if (v) phrases.push(`${v} ${v > 1 ? "passent" : "passe"} dans les pistes proches`);
  const nouvelles = apres.formations.length - avant.formations.length;
  if (!phrases.length && nouvelles > 0) phrases.push(`${nouvelles} de plus dans ta liste`);
  // Le prix belge depend de la nationalite.
  const anciens = new Map(avant.formations.map((x) => [x.fiche.id, x.prix.texte]));
  const prix = apres.formations.find((x) => anciens.has(x.fiche.id) && anciens.get(x.fiche.id) !== x.prix.texte);
  if (prix) phrases.push(`Droits d'inscription en Belgique\u00a0: ${prix.prix.texte}`);
  const dB = apres.bourses.length - avant.bourses.length;
  if (dB) phrases.push(dB > 0 ? `${dB} bourse${dB > 1 ? "s" : ""} de plus` : `${-dB} bourse${dB < -1 ? "s" : ""} de moins`);
  const bien = (x: Bilan) => x.formations.filter((y) => y.etat === "correspond").length;
  const ouverts = (x: Bilan) => x.formations.reduce((t, y) => t + y.aVerifier.length, 0);
  const plus = bien(apres) - bien(avant);
  const points = ouverts(avant) - ouverts(apres);
  if (plus > 0) phrases.push(`${plus} ${plus > 1 ? "correspondent" : "correspond"} maintenant à ton profil`);
  else if (nouvelles === 0 && points > 0) phrases.push(`${points} point${points > 1 ? "s" : ""} de moins à vérifier`);
  else if (nouvelles === 0 && points < 0) phrases.push(`${-points} point${points < -1 ? "s" : ""} de plus à préparer, vois le détail dans ta liste`);
  if (phrases.length < 2) {
    // La condition nouvelle la plus frequente, par exemple un test de langue.
    const connus = new Map(avant.formations.map((x) => [x.fiche.id, new Set([...x.aVerifier, ...x.aPrevoir, ...x.raisons])]));
    const neufs = new Map<string, number>();
    for (const x of apres.formations) for (const t of [...x.aVerifier, ...x.aPrevoir, ...x.raisons]) if (connus.has(x.fiche.id) && !connus.get(x.fiche.id)!.has(t)) neufs.set(t, (neufs.get(t) ?? 0) + 1);
    const t = [...neufs].sort((x, y) => y[1] - x[1])[0];
    if (t && !phrases.length) phrases.push(t[1] === 1 ? `Pour une formation\u00a0: ${minuscule(t[0])}` : `Pour ${t[1]} formations\u00a0: ${minuscule(t[0])}`);
    const rangs = (x: Bilan) => x.formations.map((y) => y.fiche.id).join();
    if (!phrases.length && rangs(avant) !== rangs(apres)) phrases.push("Ta liste est reclassée");
  }
  if (!phrases.length && apres.formations.length) phrases.push("Cette réponse ne retire rien de ta liste");
  return { avant: avant.formations.length, apres: apres.formations.length, phrases: phrases.slice(0, 2) };
}

// ---------------------------------------------------------------- pistes quand la liste est courte

export type Piste = { id: string; texte: string; gain: number; patch: Partial<Reponses> };

/** Quelle reponse, une fois elargie, ouvre le plus de formations. */
export function pistes(r: Reponses, aujourdhui = dateDuJour(), fiches: Fiche[] = FICHES): Piste[] {
  const base = bilan(r, aujourdhui, fiches).formations.length;
  const essais: Omit<Piste, "gain">[] = [];
  if (r.pays?.length && r.pays.length < 3) essais.push({ id: "pays", texte: "Regarder aussi les autres pays", patch: { pays: [] } });
  const v = domainesVises(r);
  if (v) {
    const pr = voisinsDe(v);
    if (pr.length) essais.push({ id: "voisins", texte: `Ajouter les domaines voisins, comme ${listeDomaines(pr.slice(0, 2))}`, patch: { cible: [...v, ...pr] } });
  }
  if (r.entree && r.entree !== "tout") essais.push({ id: "entree", texte: r.entree === "suite" ? "Accepter de reprendre un programme au début" : "Regarder aussi la suite de tes études", patch: { entree: "tout" } });
  const a = acquis(r);
  if (a !== undefined && a >= 3 && !r.entree) essais.push({ id: "entree", texte: "Accepter de reprendre une licence dans un autre domaine", patch: { entree: "tout" } });
  if (r.rentree !== "2028") essais.push({ id: "2028", texte: "Viser la rentrée 2028", patch: { rentree: "2028" } });
  return essais
    .map((e) => ({ ...e, gain: bilan({ ...r, ...e.patch }, aujourdhui, fiches).formations.length - base }))
    .filter((e) => e.gain > 0)
    .sort((x, y) => y.gain - x.gain)
    .slice(0, 3);
}

/** La raison qui ecarte le plus de formations, pour l'ecran sans resultat. */
export function obstacle(b: Bilan): { code: CodeBlocage; n: number } | null {
  const parCode = new Map<CodeBlocage, number>();
  for (const x of b.ecartees) for (const k of x.blocages) if (k.code !== "pays") parCode.set(k.code, (parCode.get(k.code) ?? 0) + 1);
  const t = [...parCode].sort((x, y) => y[1] - x[1])[0];
  return t ? { code: t[0], n: t[1] } : null;
}

export function nomCible(r: Reponses): string {
  const v = domainesVises(r);
  return v ? listeDomaines(v.slice(0, 2)) : "tous les domaines";
}
export const existeDomaine = (id: string) => id in DOMAINE;
