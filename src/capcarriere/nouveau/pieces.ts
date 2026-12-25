// Pieces a reunir pour une candidature. « Demandée par » seulement quand la
// page officielle lue la cite ; sinon « souvent demandée », a confirmer.
import donnees from "../parcours/donnees/pieces.json" with { type: "json" };
import { ecoleSansIa } from "../../../supabase/functions/_shared/capcarriere/guidageSeul.ts";
import { ficheDe, type Candidature, type Dossier } from "./dossier.ts";

export type EtatPiece = "demander" | "demandee" | "prete";
/** Une piece qu'il ecrit lui-meme se fait, les autres se demandent. */
const ECRITES = ["cv", "lettre", "projet_etudes", "portfolio"];
export const etatsPiece = (id: string): [EtatPiece, string][] =>
  ECRITES.includes(id)
    ? [["demander", "À faire"], ["demandee", "En cours"], ["prete", "Prête"]]
    : [["demander", "À demander"], ["demandee", "Demandée"], ["prete", "Prête"]];
type Donnee = { id: string; nom: string; explication: string; delai: string; cocher: boolean; habituelle_pour: string[] };
const PIECES = donnees.pieces as Donnee[];
const CITEES = donnees.citees as Record<string, string[]>;

export type Piece = Donnee & {
  /** Cle de l'etat : une piece commune n'en a qu'une pour tout le dossier. */
  cle: string;
  /** La page de l'ecole la cite. */
  citee: boolean;
  /** Les autres candidatures qui l'utilisent aussi. */
  aussi: string[];
};
/** Un CV et une lettre se refont pour chaque ecole. */
const PROPRES = ["cv", "lettre"];
/** Pieces qui perdent leur valeur : la date de fin se note. */
export const PERIME = ["test_francais", "test_anglais", "passeport"];

function idsDe(c: Candidature): { id: string; citee: boolean }[] {
  const f = ficheDe(c);
  const cites = new Set(CITEES[c.id] ?? []);
  if (f?.regles.francais) cites.add("test_francais");
  if (f?.regles.anglais) cites.add("test_anglais");
  const equivalence = c.pays === "Belgique" && !!f && /bachelier/i.test(`${f.niveau} ${f.nom}`);
  return PIECES.filter((p) => cites.has(p.id) || p.habituelle_pour.includes(c.type) || (p.id === "equivalence_belge" && equivalence)).map((p) => ({ id: p.id, citee: cites.has(p.id) }));
}
export function piecesDe(c: Candidature, toutes: Candidature[]): Piece[] {
  const autres = toutes.filter((x) => x.id !== c.id && enCours(x)).map((x) => ({ nom: x.etablissement, ids: idsDe(x).map((y) => y.id) }));
  return idsDe(c).map(({ id, citee }) => {
    const p = PIECES.find((x) => x.id === id)!;
    const propre = PROPRES.includes(id);
    return { ...p, citee, cle: propre ? `${c.id}:${id}` : id, aussi: propre ? [] : [...new Set(autres.filter((a) => a.ids.includes(id)).map((a) => a.nom))] };
  });
}
export const pretes = (d: Dossier, l: Piece[]) => l.filter((p) => d.pieces[p.cle] === "prete").length;
/** Une candidature refusee ou sans reponse libere sa place. */
export const enCours = (c: Candidature) => c.statut !== "refus" && c.statut !== "silence";
export { ecoleSansIa };

/** Nom d'une piece au milieu d'une phrase : les sigles comme « CV » gardent leurs capitales. */
export const minuscule = (nom: string) => (/^[A-Z]{2}/.test(nom) ? nom : nom.charAt(0).toLowerCase() + nom.slice(1));
