// Export du dossier CapCarriere en Word (.docx) et en PDF.
// Mise en page lisible par les logiciels de tri (ATS) : une seule colonne,
// du vrai texte, des titres de rubrique simples, ni tableau ni image.
import type { CcCv, CcLettre } from "../../supabase/functions/_shared/capcarriere/cvModel.ts";

export type CcLang = "fr" | "en";

export type CcBlock =
  | { kind: "name"; text: string }
  | { kind: "contact"; text: string }
  | { kind: "title"; text: string }
  | { kind: "heading"; text: string }
  | { kind: "entry"; lead: string; rest: string; sep?: string }
  | { kind: "para"; text: string }
  | { kind: "bullet"; text: string }
  | { kind: "space" };

const LABELS = {
  fr: { profil: "Profil", exp: "Expérience professionnelle", formation: "Formation", competences: "Compétences", langues: "Langues", certifications: "Certifications", objet: "Objet", a: "à" },
  en: { profil: "Summary", exp: "Professional Experience", formation: "Education", competences: "Skills", langues: "Languages", certifications: "Certifications", objet: "Subject", a: "to" },
};

type Key = "profil" | "exp" | "formation" | "competences" | "langues";

function keyOf(section: string): Key | null {
  const s = section.toLowerCase();
  if (s.includes("profil") || s.includes("summary")) return "profil";
  if (s.includes("exp")) return "exp";
  if (s.includes("formation") || s.includes("education") || s.includes("éducation")) return "formation";
  if (s.includes("lingu") || s.includes("langue") || s.includes("language")) return "langues";
  if (s.includes("compét") || s.includes("skill")) return "competences";
  return null;
}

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
  for (const c of contact) out.push({ kind: "contact", text: c });
  if (cv.titre) out.push({ kind: "title", text: cv.titre });

  const order: Key[] = [];
  for (const s of sections) {
    const k = keyOf(s);
    if (k && !order.includes(k)) order.push(k);
  }
  for (const k of ["profil", "exp", "formation", "competences", "langues"] as Key[]) if (!order.includes(k)) order.push(k);

  for (const k of order) {
    if (k === "profil" && cv.profil) {
      out.push({ kind: "heading", text: L.profil }, { kind: "para", text: cv.profil });
    }
    if (k === "exp" && cv.experiences.length) {
      out.push({ kind: "heading", text: L.exp });
      cv.experiences.forEach((e, i) => {
        if (i > 0) out.push({ kind: "space" });
        const dates = [e.debut, e.fin].filter(Boolean).join(` ${L.a} `);
        out.push({ kind: "entry", lead: e.poste, rest: [e.employeur, e.lieu, dates].filter(Boolean).join(", ") });
        for (const r of e.realisations) out.push({ kind: "bullet", text: r });
      });
    }
    if (k === "formation" && cv.formation.length) {
      out.push({ kind: "heading", text: L.formation });
      for (const f of cv.formation) out.push({ kind: "entry", lead: f.diplome, rest: [f.etablissement, f.lieu, f.annee].filter(Boolean).join(", ") });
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

export function lettreBlocks(entete: string[], lettre: CcLettre, lang: CcLang): CcBlock[] {
  const L = LABELS[lang];
  const out: CcBlock[] = [];
  const [nom, ...contact] = entete;
  if (nom) out.push({ kind: "name", text: nom });
  for (const c of contact) out.push({ kind: "contact", text: c });
  out.push({ kind: "space" });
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

function download(blob: Blob, name: string) {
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
  const { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, BorderStyle } = await import("docx");
  const FONT = "Calibri";
  const children = blocks.map((b) => {
    switch (b.kind) {
      case "name":
        return new Paragraph({ alignment: AlignmentType.LEFT, spacing: { after: 40 }, children: [new TextRun({ text: b.text, bold: true, size: 32, font: FONT })] });
      case "contact":
        return new Paragraph({ spacing: { after: 0 }, children: [new TextRun({ text: b.text, size: 20, font: FONT })] });
      case "title":
        return new Paragraph({ spacing: { before: 160, after: 80 }, children: [new TextRun({ text: b.text, bold: true, size: 26, font: FONT })] });
      case "heading":
        return new Paragraph({
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 220, after: 80 },
          border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "999999", space: 2 } },
          children: [new TextRun({ text: b.text.toUpperCase(), bold: true, size: 22, font: FONT, color: "000000" })],
        });
      case "entry":
        return new Paragraph({
          spacing: { after: 40 },
          children: [new TextRun({ text: b.lead, bold: true, size: 21, font: FONT }), new TextRun({ text: b.rest ? `${b.sep ?? ", "}${b.rest}` : "", size: 21, font: FONT })],
        });
      case "bullet":
        return new Paragraph({ bullet: { level: 0 }, spacing: { after: 20 }, children: [new TextRun({ text: b.text, size: 21, font: FONT })] });
      case "space":
        return new Paragraph({ spacing: { after: 60 }, children: [] });
      default:
        return new Paragraph({ spacing: { after: 100 }, children: [new TextRun({ text: b.text, size: 21, font: FONT })] });
    }
  });
  const doc = new Document({
    title,
    creator: "CapCarrière",
    sections: [{ properties: { page: { margin: { top: 1000, bottom: 1000, left: 1100, right: 1100 } } }, children }],
  });
  return Packer.toBlob(doc);
}

export async function saveDocx(blocks: CcBlock[], name: string, title: string) {
  download(await buildDocx(blocks, title), `${name}.docx`);
}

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
        write(b.rest ? `${b.lead}${b.sep ?? ", "}${b.rest}` : b.lead, 10.5, "bold", 0, 1);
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
  download(await buildPdf(blocks, title), `${name}.pdf`);
}
