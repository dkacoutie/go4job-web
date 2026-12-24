// Ce qui part dans le compte : choix, pieces, dates, reponses des ecoles.
// Les textes, le CV, la moyenne et la nationalite restent sur l'appareil.
import { FICHES } from "../parcours/donnees.ts";
import { depuisFiche, lireBrut, type Candidature, type Dossier } from "./dossier.ts";

export type Suivi = Pick<Dossier, "ouverte" | "pieces" | "expire"> & { candidatures: Record<string, string | undefined>[] };

export const pourLeCompte = (d: Dossier): Suivi => ({
  ouverte: d.ouverte,
  pieces: d.pieces,
  expire: d.expire,
  candidatures: d.candidatures.map((c) => ({ id: c.id, statut: c.statut, deposeLe: c.deposeLe, ...(c.id.startsWith("perso-") ? { type: c.type, pays: c.pays, nom: c.nom, etablissement: c.etablissement } : {}) })),
});
/** Le suivi du compte repris dans le dossier : les textes de l'appareil ne bougent pas. */
export function reprendre(d: Dossier, s: Suivi, maj: string): Dossier {
  const candidatures = (Array.isArray(s.candidatures) ? s.candidatures : []).flatMap((x) => {
    const ici: Candidature | undefined = d.candidatures.find((c) => c.id === x.id);
    const f = FICHES.find((y) => y.id === x.id);
    const base: object | null = ici ?? (f ? depuisFiche(f) : x.nom ? x : null);
    return base ? [{ ...base, statut: x.statut, deposeLe: x.deposeLe ?? "" }] : [];
  });
  return lireBrut({ ...d, candidatures, ouverte: s.ouverte, pieces: s.pieces, expire: s.expire, maj }) ?? d;
}
