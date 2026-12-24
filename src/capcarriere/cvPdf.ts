// CV et lettre CapCarriere en PDF, mise en page « Une page ».
// Une seule colonne et du vrai texte, dans l'ordre de lecture : les logiciels
// de tri lisent le document de haut en bas. La taille s'ajuste pour remplir une
// page ; un parcours trop long passe sur une deuxieme page, sans rien couper.
import type { jsPDF as JsPdf } from "jspdf";
import type { CcCv, CcLettre } from "../../supabase/functions/_shared/capcarriere/cvModel.ts";
import { LABELS, ordreRubriques, titreExperience, type CcLang } from "./cvRubriques.ts";

type Entree = { titre: string; lieu: string; dates: string; details: string[] };
type Section = { titre: string } & (
  | { type: "entrees"; entrees: Entree[] }
  | { type: "lignes"; lignes: [string, string][] }
  | { type: "texte"; texte: string }
  | { type: "puces"; puces: string[] }
);
export type CvDoc = { nom: string; vise: string; contact: string[]; profil: string; sections: Section[] };

type Rgb = [number, number, number];
const NAVY: Rgb = [13, 31, 69];
const BLUE: Rgb = [20, 78, 214];
const INK: Rgb = [31, 41, 64];
const GREY: Rgb = [84, 97, 122];
const RULE: Rgb = [205, 215, 232];
const PALE: Rgb = [236, 242, 255];
export const FAMILLE = "CapCarriere";
const GRAISSES = [400, 500, 600, 700, 800] as const;
type Graisse = (typeof GRAISSES)[number];

/** Texte que la police sait afficher : apostrophes typographiques, ni emoji ni fleche. */
export function textePolice(s: string): string {
  return s
    .replace(/[\u202f\u2009\u00a0\u2007]/g, " ")
    .replace(/[\u2010\u2011\u2212]/g, "-")
    .replace(/['\u2018\u201b]/g, "\u2019")
    .replace(/[^\x20-\x7e\u00a1-\u017f\u0218-\u021b\u2013\u2014\u2019\u201c\u201d\u201e\u2022\u2026\u20ac]/g, "")
    .replace(/ {2,}/g, " ")
    .trim();
}

function contacts(entete: string[]): string[] {
  return entete.slice(1).flatMap((l) => l.split(" · ")).map((s) => s.trim()).filter(Boolean);
}

export function versCvDoc(entete: string[], cv: CcCv, sections: string[], lang: CcLang): CvDoc {
  const L = LABELS[lang];
  const out: Section[] = [];
  for (const k of ordreRubriques(sections)) {
    if (k === "exp" && cv.experiences.length) {
      out.push({
        titre: titreExperience(sections, lang),
        type: "entrees",
        entrees: cv.experiences.map((e) => ({
          titre: e.poste,
          lieu: [e.employeur, e.lieu].filter(Boolean).join(", "),
          dates: [e.debut, e.fin].filter(Boolean).join(" \u2013 "),
          details: e.realisations,
        })),
      });
    }
    if (k === "formation" && cv.formation.length) {
      out.push({
        titre: L.formation,
        type: "entrees",
        entrees: cv.formation.map((f) => ({ titre: f.diplome, lieu: [f.etablissement, f.lieu].filter(Boolean).join(", "), dates: f.annee, details: f.details ?? [] })),
      });
    }
    if (k === "competences" && cv.competences.length) out.push({ titre: L.competences, type: "texte", texte: cv.competences.join(", ") });
    if (k === "langues" && cv.langues.length) out.push({ titre: L.langues, type: "lignes", lignes: cv.langues.map((l) => [l.langue, l.niveau]) });
  }
  if (cv.certifications.length) out.push({ titre: L.certifications, type: "puces", puces: cv.certifications });
  for (const a of cv.autres) if (a.titre || a.contenu) out.push({ titre: a.titre, type: "texte", texte: a.contenu });
  return { nom: entete[0] ?? "", vise: cv.titre, contact: contacts(entete), profil: cv.profil, sections: out };
}

function pinceau(doc: JsPdf) {
  return (size: number, w: Graisse, c: Rgb) => {
    doc.setFont(FAMILLE, String(w));
    doc.setFontSize(size);
    doc.setTextColor(...c);
  };
}

const MARGE_X = 52;
const MARGE_Y = 40;

export function dessinerCv(doc: JsPdf, cv: CvDoc): { echelle: number; pages: number } {
  const W = doc.internal.pageSize.getWidth();
  const max = doc.internal.pageSize.getHeight() - MARGE_Y;
  const L = W - MARGE_X * 2;
  const police = pinceau(doc);

  // k : echelle du texte ; g : echelle des espaces. « mesure » ne dessine rien,
  // « page » dessine sur une page, « suite » passe a la page suivante au besoin.
  const passe = (k: number, g: number, mode: "mesure" | "page" | "suite"): number => {
    const draw = mode !== "mesure";
    const X = MARGE_X;
    let y = MARGE_Y;
    const place = (h: number) => {
      if (mode === "suite" && y + h > max) {
        doc.addPage();
        y = MARGE_Y;
      }
    };
    const couper = (brut: string, size: number, w: Graisse, width: number) => {
      police(size, w, INK);
      return doc.splitTextToSize(textePolice(brut), width) as string[];
    };
    const bloc = (brut: string, size: number, w: Graisse, c: Rgb, x: number, width: number, lh = 1.45) => {
      if (!brut) return;
      for (const l of couper(brut, size, w, width)) {
        place(size * lh);
        if (draw) {
          police(size, w, c);
          doc.text(l, x, y + size * 0.95);
        }
        y += size * lh;
      }
    };
    const puce = (t: string, size: number) => {
      y += 1.6 * g;
      place(size * 1.45);
      if (draw) {
        doc.setFillColor(...BLUE);
        doc.circle(X + 3.2, y + size * 0.62, 1.6, "F");
      }
      bloc(t, size, 400, INK, X + 12, L - 12);
    };
    const base = 9.6 * k;

    // Bandeau d'en-tete : une teinte claire, qui s'imprime sans vider la cartouche.
    // On mesure d'abord sa hauteur, car un titre long peut prendre deux lignes.
    const enTete = () => {
      bloc(cv.nom, 27 * k, 800, NAVY, X - 1, L, 1.16);
      y += 3 * g;
      bloc(cv.vise, 12.4 * k, 600, BLUE, X, L, 1.35);
      y += 5 * g;
      bloc(cv.contact.join("  |  "), 8.9 * k, 500, GREY, X, L, 1.4);
    };
    if (draw) {
      const lignes = (t: string, s: number, w: Graisse, lh: number) => (t ? couper(t, s, w, L).length * s * lh : 0);
      const h = lignes(cv.nom, 27 * k, 800, 1.16) + lignes(cv.vise, 12.4 * k, 600, 1.35) + lignes(cv.contact.join("  |  "), 8.9 * k, 500, 1.4) + 8 * g;
      doc.setFillColor(...PALE);
      doc.rect(0, 0, W, MARGE_Y + h + 20, "F");
      doc.setFillColor(...BLUE);
      doc.rect(0, 0, W, 5, "F");
    }
    enTete();
    y += 20 + 17 * g;
    bloc(cv.profil, base * 1.04, 400, INK, X, L, 1.55);

    for (const s of cv.sections) {
      y += 17 * g;
      // Un titre ne reste jamais seul en bas de page.
      place(14.5 * k + 6 * g + base * 4);
      const titre = textePolice(s.titre);
      if (draw) {
        police(10.6 * k, 800, NAVY);
        doc.text(titre, X, y + 10 * k);
        doc.setDrawColor(...RULE);
        doc.setLineWidth(0.8);
        doc.line(X + doc.getTextWidth(titre) + 10, y + 6.6 * k, X + L, y + 6.6 * k);
      }
      y += 14.5 * k + 6 * g;
      if (s.type === "entrees") {
        s.entrees.forEach((e, i) => {
          if (i) y += 8.5 * g;
          place(base * 3.2);
          const dates = textePolice(e.dates);
          police(base * 0.94, 600, GREY);
          const dw = dates ? doc.getTextWidth(dates) : 0;
          if (draw && dates) doc.text(dates, X + L - dw, y + base);
          bloc(e.titre, base * 1.06, 700, NAVY, X, L - dw - 18, 1.38);
          bloc(e.lieu, base, 500, GREY, X, L, 1.42);
          for (const d of e.details) puce(d, base);
        });
      } else if (s.type === "lignes") {
        const lw = 92 * k;
        for (const [a, b] of s.lignes) {
          place(base * 1.45);
          if (draw) {
            police(base, 700, NAVY);
            doc.text(textePolice(a), X, y + base * 0.95);
          }
          if (b) bloc(b, base, 400, INK, X + lw, L - lw);
          else y += base * 1.45;
          y += 2.6 * g;
        }
      } else if (s.type === "puces") {
        for (const p of s.puces) puce(p, base);
      } else bloc(s.texte, base, 400, INK, X, L, 1.5);
    }
    return y;
  };

  let k = 1.1;
  while (k > 0.86 && passe(k, 1, "mesure") > max) k -= 0.01;
  let g = 1;
  while (g > 0.7 && passe(k, g, "mesure") > max) g -= 0.02;
  if (passe(k, g, "mesure") > max) {
    passe(1, 1, "suite");
    return { echelle: 1, pages: doc.getNumberOfPages() };
  }
  while (g < 1.45 && passe(k, g + 0.02, "mesure") <= max) g += 0.02;
  passe(k, g, "page");
  return { echelle: k, pages: doc.getNumberOfPages() };
}

export function dessinerLettre(doc: JsPdf, entete: string[], lettre: CcLettre, lang: CcLang) {
  const W = doc.internal.pageSize.getWidth();
  const max = doc.internal.pageSize.getHeight() - MARGE_Y;
  const L = W - MARGE_X * 2;
  const police = pinceau(doc);
  let y = MARGE_Y;
  const bloc = (brut: string, size: number, w: Graisse, c: Rgb, lh: number) => {
    if (!brut) return;
    police(size, w, c);
    for (const l of doc.splitTextToSize(textePolice(brut), L) as string[]) {
      if (y + size * lh > max) {
        doc.addPage();
        y = MARGE_Y;
      }
      police(size, w, c);
      doc.text(l, MARGE_X, y + size * 0.95);
      y += size * lh;
    }
  };
  doc.setFillColor(...BLUE);
  doc.rect(0, 0, W, 5, "F");
  bloc(entete[0] ?? "", 20, 800, NAVY, 1.2);
  y += 3;
  bloc(contacts(entete).join("  |  "), 9, 500, GREY, 1.4);
  y += 26;
  if (lettre.objet) {
    bloc(`${LABELS[lang].objet} : ${lettre.objet}`, 10.6, 700, NAVY, 1.45);
    y += 14;
  }
  for (const p of [...lettre.paragraphes, lettre.formule].filter(Boolean)) {
    bloc(p, 10.4, 400, INK, 1.6);
    y += 9;
  }
  if (entete[0]) {
    y += 10;
    bloc(entete[0], 10.6, 700, NAVY, 1.45);
  }
}

export function ajouterPolices(doc: JsPdf, base64: Record<string, string>) {
  for (const [w, data] of Object.entries(base64)) {
    doc.addFileToVFS(`cc-${w}.ttf`, data);
    doc.addFont(`cc-${w}.ttf`, FAMILLE, w);
  }
}

let polices: Promise<Record<string, string>> | null = null;

function enBase64(buf: ArrayBuffer): string {
  const o = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < o.length; i += 0x8000) s += String.fromCharCode(...o.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Polices du site, chargees seulement au premier PDF. */
function chargerPolices() {
  polices ??= Promise.all(
    GRAISSES.map(async (w) => {
      const r = await fetch(`/capcarriere/polices/PJS-${w}.ttf`);
      const buf = r.ok ? await r.arrayBuffer() : null;
      // Une adresse inconnue renvoie la page d'accueil du site : on verifie que c'est bien une police.
      if (!buf || new DataView(buf).getUint32(0) !== 0x00010000) throw new Error("police absente");
      return [String(w), enBase64(buf)] as const;
    }),
  )
    .then((l) => Object.fromEntries(l))
    .catch((e) => {
      polices = null;
      throw e;
    });
  return polices;
}

export async function nouveauPdf(title: string, lang: CcLang, base64?: Record<string, string>): Promise<JsPdf> {
  const fontes = base64 ?? (await chargerPolices());
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4", compress: true });
  doc.setProperties({ title, creator: "CapCarrière" });
  doc.setLanguage(lang);
  ajouterPolices(doc, fontes);
  return doc;
}
