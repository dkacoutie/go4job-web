// Export du dossier CapCarriere en Word (.docx) et en PDF.
// Mise en page lisible par les logiciels de tri (ATS) : une seule colonne,
// du vrai texte, des titres de rubrique simples, ni tableau ni image.
import type { CcCv, CcLettre } from "../../supabase/functions/_shared/capcarriere/cvModel.ts";
import { LABELS, ordreRubriques, titreExperience, type CcLang } from "./cvRubriques.ts";
import { dessinerCv, dessinerLettre, nouveauPdf, versCvDoc, type CvDoc } from "./cvPdf.ts";

export type { CcLang } from "./cvRubriques.ts";

export type CcBlock =
  | { kind: "name"; text: string }
  | { kind: "contact"; text: string }
  | { kind: "title"; text: string }
  | { kind: "heading"; text: string }
  | { kind: "entry"; lead: string; rest: string; sep?: string; dates?: string }
  | { kind: "para"; text: string }
  | { kind: "bullet"; text: string }
  | { kind: "space" };

/** Langue du document : anglais si la cible l'impose, ou si l'offre est en anglais. */
export function exportLang(targetLanguage: string, offre: string): CcLang {
  if (targetLanguage === "en") return "en";
  if (targetLanguage === "fr") return "fr";
  const t = ` ${offre.toLowerCase()} `;
  const en = (t.match(/ (the|and|with|you|we|of|for) /g) ?? []).length;
  const fr = (t.match(/ (le|la|les|et|des|avec|vous|pour|du) /g) ?? []).length;
  return en > fr ? "en" : "fr";
}

/** Texte sur que les polices standard du PDF savent afficher. */
export function pdfSafe(s: string): string {
  return s
    .replace(/[\u202f\u2009\u00a0\u2007]/g, " ")
    .replace(/[\u2010\u2011]/g, "-")
    .replace(/\u2212/g, "-")
    .replace(/[\u2018\u201b]/g, "'")
    .replace(/[^\x20-\x7e\u00a0-\u00ff\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02dc\u2013\u2014\u2019\u201a\u201c\u201d\u201e\u2020\u2021\u2022\u2026\u2030\u2039\u203a\u20ac\u2122]/g, "");
}

export function cvBlocks(entete: string[], cv: CcCv, sections: string[], lang: CcLang): CcBlock[] {
  const L = LABELS[lang];
  const out: CcBlock[] = [];
  const [nom, ...contact] = entete;
  if (nom) out.push({ kind: "name", text: nom });
  if (cv.titre) out.push({ kind: "title", text: cv.titre });
  for (const c of contact) out.push({ kind: "contact", text: c });

  for (const k of ordreRubriques(sections)) {
    if (k === "profil" && cv.profil) {
      out.push({ kind: "heading", text: L.profil }, { kind: "para", text: cv.profil });
    }
    if (k === "exp" && cv.experiences.length) {
      out.push({ kind: "heading", text: titreExperience(sections, lang) });
      cv.experiences.forEach((e, i) => {
        if (i > 0) out.push({ kind: "space" });
        const dates = [e.debut, e.fin].filter(Boolean).join(` ${L.a} `);
        out.push({ kind: "entry", lead: e.poste, rest: [e.employeur, e.lieu].filter(Boolean).join(", "), dates });
        for (const r of e.realisations) out.push({ kind: "bullet", text: r });
      });
    }
    if (k === "formation" && cv.formation.length) {
      out.push({ kind: "heading", text: L.formation });
      cv.formation.forEach((f, i) => {
        if (i > 0) out.push({ kind: "space" });
        out.push({ kind: "entry", lead: f.diplome, rest: [f.etablissement, f.lieu].filter(Boolean).join(", "), dates: f.annee });
        for (const d of f.details ?? []) out.push({ kind: "bullet", text: d });
      });
    }
    if (k === "competences" && cv.competences.length) {
      out.push({ kind: "heading", text: L.competences }, { kind: "para", text: cv.competences.join(", ") });
    }
    if (k === "langues" && cv.langues.length) {
      out.push({ kind: "heading", text: L.langues });
      for (const l of cv.langues) out.push({ kind: "bullet", text: l.niveau ? `${l.langue} : ${l.niveau}` : l.langue });
    }
  }
  if (cv.certifications.length) {
    out.push({ kind: "heading", text: L.certifications });
    for (const c of cv.certifications) out.push({ kind: "bullet", text: c });
  }
  for (const a of cv.autres) {
    if (!a.titre && !a.contenu) continue;
    out.push({ kind: "heading", text: a.titre }, { kind: "para", text: a.contenu });
  }
  return out;
}

/** Le CV de l'apercu, tel que le candidat l'a ecrit, sans passer par l'IA. */
export function cvDocBlocks(cv: CvDoc): CcBlock[] {
  const out: CcBlock[] = [{ kind: "name", text: cv.nom }];
  if (cv.vise) out.push({ kind: "title", text: cv.vise });
  if (cv.contact.length) out.push({ kind: "contact", text: cv.contact.join(" · ") });
  if (cv.profil) out.push({ kind: "heading", text: LABELS.fr.profil }, { kind: "para", text: cv.profil });
  for (const s of cv.sections) {
    out.push({ kind: "heading", text: s.titre });
    if (s.type === "entrees")
      s.entrees.forEach((e, i) => {
        if (i) out.push({ kind: "space" });
        out.push({ kind: "entry", lead: e.titre, rest: e.lieu, dates: e.dates }, ...e.details.map((text) => ({ kind: "bullet" as const, text })));
      });
    if (s.type === "lignes") s.lignes.forEach(([a, t]) => out.push({ kind: "bullet", text: a ? `${a} : ${t}` : t }));
    if (s.type === "puces") s.puces.forEach((text) => out.push({ kind: "bullet", text }));
    if (s.type === "texte") out.push({ kind: "para", text: s.texte });
  }
  return out;
}

export function lettreBlocks(entete: string[], lettre: CcLettre, lang: CcLang): CcBlock[] {
  const L = LABELS[lang];
  const out: CcBlock[] = [];
  const [nom, ...contact] = entete;
  if (nom) out.push({ kind: "name", text: nom });
  for (const c of contact) out.push({ kind: "contact", text: c });
  out.push({ kind: "space" }, { kind: "space" }, { kind: "space" });
  if (lettre.objet) out.push({ kind: "entry", lead: `${L.objet} :`, rest: lettre.objet, sep: " " });
  out.push({ kind: "space" });
  for (const p of lettre.paragraphes) out.push({ kind: "para", text: p });
  if (lettre.formule) out.push({ kind: "para", text: lettre.formule });
  if (nom) out.push({ kind: "space" }, { kind: "para", text: nom });
  return out;
}

export function fileBase(nom: string, what: string): string {
  const n = nom
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return [what, n].filter(Boolean).join("_") || what;
}

export function telecharger(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function buildDocx(blocks: CcBlock[], title: string): Promise<Blob> {
  const { Document, Packer, Paragraph, TextRun, HeadingLevel, BorderStyle, TabStopType, LevelFormat, AlignmentType } = await import("docx");
  // Calibri est presente sur la plupart des ordinateurs : le fichier s'ouvre
  // avec la meme mise en page chez le candidat et chez celui qui le lit.
  const FONT = "Calibri";
  const NAVY = "0D1F45";
  const BLUE = "144ED6";
  const GREY = "54617A";
  const INK = "1F2940";
  const MARGE = 1050;
  const DROITE = 11906 - MARGE * 2;
  const run = (text: string, size: number, color: string, bold = false) => new TextRun({ text, size, color, bold, font: FONT });
  const children = blocks.flatMap((b) => {
    switch (b.kind) {
      case "name":
        return [new Paragraph({ border: { top: { style: BorderStyle.SINGLE, size: 36, color: BLUE, space: 14 } }, spacing: { after: 20 }, children: [run(b.text, 52, NAVY, true)] })];
      case "contact":
        return [new Paragraph({ spacing: { after: 0 }, children: [run(b.text, 19, GREY)] })];
      case "title":
        return [new Paragraph({ spacing: { before: 100, after: 100 }, children: [run(b.text, 26, BLUE, true)] })];
      case "heading":
        return [
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            keepNext: true,
            spacing: { before: 240, after: 90 },
            border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "CDD7E8", space: 3 } },
            children: [run(b.text, 24, NAVY, true)],
          }),
        ];
      case "entry": {
        if (b.sep) return [new Paragraph({ spacing: { after: 60 }, children: [run(`${b.lead}${b.sep}${b.rest}`, 22, NAVY, true)] })];
        const titre = new Paragraph({
          keepNext: !!b.rest,
          spacing: { before: 60, after: 0 },
          tabStops: [{ type: TabStopType.RIGHT, position: DROITE }],
          children: [run(b.lead, 22, NAVY, true), ...(b.dates ? [new TextRun({ text: `\t${b.dates}`, size: 20, color: GREY, bold: true, font: FONT })] : [])],
        });
        return b.rest ? [titre, new Paragraph({ spacing: { after: 40 }, children: [run(b.rest, 21, GREY)] })] : [titre];
      }
      case "bullet":
        return [new Paragraph({ numbering: { reference: "cc-puces", level: 0 }, spacing: { after: 30 }, children: [run(b.text, 21, INK)] })];
      case "space":
        return [new Paragraph({ spacing: { after: 0, line: 120, lineRule: "exact" }, children: [] })];
      default:
        return [new Paragraph({ spacing: { after: 110, line: 269 }, children: [run(b.text, 21, INK)] })];
    }
  });
  const doc = new Document({
    title,
    creator: "CapCarrière",
    numbering: {
      config: [
        {
          reference: "cc-puces",
          levels: [{ level: 0, format: LevelFormat.BULLET, text: "\u2022", alignment: AlignmentType.LEFT, style: { run: { color: BLUE, font: FONT }, paragraph: { indent: { left: 260, hanging: 200 } } } }],
        },
      ],
    },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 900, bottom: 850, left: MARGE, right: MARGE } } }, children }],
  });
  return Packer.toBlob(doc);
}

export async function saveDocx(blocks: CcBlock[], name: string, title: string) {
  telecharger(await buildDocx(blocks, title), `${name}.docx`);
}

/** Secours en police standard, si les polices du site ne se chargent pas. */
export async function buildPdf(blocks: CcBlock[], title: string): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  doc.setProperties({ title, creator: "CapCarrière" });
  const margin = 54;
  const width = doc.internal.pageSize.getWidth() - margin * 2;
  const bottom = doc.internal.pageSize.getHeight() - margin;
  let y = margin;

  const write = (text: string, size: number, style: "normal" | "bold", indent = 0, after = 0) => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
    const lines = doc.splitTextToSize(pdfSafe(text), width - indent) as string[];
    const lh = size * 1.3;
    for (const line of lines) {
      if (y + lh > bottom) {
        doc.addPage();
        y = margin;
      }
      doc.text(line, margin + indent, y + size);
      y += lh;
    }
    y += after;
  };

  for (const b of blocks) {
    switch (b.kind) {
      case "name":
        write(b.text, 17, "bold", 0, 2);
        break;
      case "contact":
        write(b.text, 9.5, "normal");
        break;
      case "title":
        y += 8;
        write(b.text, 13, "bold", 0, 2);
        break;
      case "heading":
        y += 10;
        write(b.text.toUpperCase(), 11, "bold");
        doc.setDrawColor(150);
        doc.setLineWidth(0.6);
        doc.line(margin, y + 1, margin + width, y + 1);
        y += 6;
        break;
      case "entry":
        write([b.rest ? `${b.lead}${b.sep ?? ", "}${b.rest}` : b.lead, b.dates].filter(Boolean).join(", "), 10.5, "bold", 0, 1);
        break;
      case "bullet": {
        if (y + 10.5 * 1.3 > bottom) {
          doc.addPage();
          y = margin;
        }
        const start = y;
        write(b.text, 10.5, "normal", 12, 1);
        doc.setFont("helvetica", "normal");
        doc.text("\u2022", margin + 2, start + 10.5);
        break;
      }
      case "space":
        y += 10;
        break;
      default:
        write(b.text, 10.5, "normal", 0, 6);
    }
  }
  return doc.output("blob");
}

export async function savePdf(blocks: CcBlock[], name: string, title: string) {
  telecharger(await buildPdf(blocks, title), `${name}.pdf`);
}

export async function saveCvPdf(entete: string[], cv: CcCv, sections: string[], lang: CcLang, name: string, title: string) {
  const doc = await nouveauPdf(title, lang).catch(() => null);
  if (!doc) return savePdf(cvBlocks(entete, cv, sections, lang), name, title);
  dessinerCv(doc, versCvDoc(entete, cv, sections, lang));
  telecharger(doc.output("blob"), `${name}.pdf`);
}

export async function saveLettrePdf(entete: string[], lettre: CcLettre, lang: CcLang, name: string, title: string) {
  const doc = await nouveauPdf(title, lang).catch(() => null);
  if (!doc) return savePdf(lettreBlocks(entete, lettre, lang), name, title);
  dessinerLettre(doc, entete, lettre, lang);
  telecharger(doc.output("blob"), `${name}.pdf`);
}
