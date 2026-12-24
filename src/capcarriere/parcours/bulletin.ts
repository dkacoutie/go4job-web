// Trouver la moyenne dans le texte d'un bulletin ou d'un releve. Rien n'est
// choisi a la place du candidat : on propose, il touche la bonne.
import type { EchelleNote } from "./types.ts";

export type NoteLue = { valeur: number; echelle: EchelleNote; ligne: string };

const SANS = /classe|groupe|promotion|promo\b|section|plus (?:haute|basse|forte|faible)|\bmin\b|\bmax\b|mini(?:mum|male)|maxi(?:mum|male)|\bclass\b|highest|lowest|requise|exig|éliminatoire|eliminatoire/i;
const MOT = /moyenne\s+(?:g[ée]n[ée]rale|annuelle|globale|finale|du\s+semestre|semestrielle|trimestrielle|du\s+trimestre|de\s+l['’]ann[ée]e|obtenue|pond[ée]r[ée]e)|\bmoy(?:enne)?\.?\s*(?:g[ée]n\.?|ann\.?)|\b(?:C?GPA|MGP|MPC)\b|overall\s+average|cumulative\s+average|\bmoyenne\b/i;

/** Au plus quatre moyennes, la plus generale d'abord. */
export function moyennesDuTexte(texte: string): NoteLue[] {
  const lues: (NoteLue & { rang: number })[] = [];
  const lignes = texte.split(/\n+/).map((l) => l.replace(/[\u00a0\u202f\s]+/g, " ").trim()).filter(Boolean);
  lignes.forEach((l, i) => {
    const m = MOT.exec(l);
    if (!m) return;
    // La note est apres le mot, sur la meme ligne ou seule sur la suivante.
    let apres = l.slice(m.index + m[0].length);
    if (!/\d/.test(apres) && /^[\d.,/ %]+$/.test(lignes[i + 1] ?? "")) apres += ` ${lignes[i + 1]}`;
    const n = /(\d{1,3}(?:[.,]\d{1,3})?)\s*(?:(?:\/|sur|out of)\s*(20|100|4(?:[.,]0+)?|5(?:[.,]0+)?|10)\b|(%))?/i.exec(apres);
    if (!n || SANS.test(l.slice(Math.max(0, m.index - 12), m.index + m[0].length + n.index))) return;
    const valeur = Number(n[1].replace(",", "."));
    const base = n[3] ? "100" : n[2]?.replace(/[.,]0+$/, "");
    if (base === "5" || base === "10") return;
    const gpa = /GPA|MGP|MPC/i.test(m[0]);
    const echelle = (base ?? (gpa && valeur <= 4 ? "4" : valeur <= 20 ? "20" : "100")) as EchelleNote;
    // Sans bareme ecrit, un nombre seul doit au moins ressembler a une note.
    if (valeur > Number(echelle) || valeur === 0 || (!base && !/[.,]/.test(n[1]) && !gpa && valeur < 5)) return;
    if (lues.some((x) => x.valeur === valeur && x.echelle === echelle)) return;
    const rang = /annuel|ann[ée]e|globale|finale|cumul|CGPA|\bann\b/i.test(l) ? 0 : /g[ée]n/i.test(m[0]) || gpa ? 1 : /moyenne\s+\S/i.test(m[0]) ? 2 : 3;
    lues.push({ valeur, echelle, ligne: l.slice(0, 90), rang });
  });
  return lues.sort((a, b) => a.rang - b.rang).slice(0, 4).map(({ valeur, echelle, ligne }) => ({ valeur, echelle, ligne }));
}
