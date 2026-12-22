// Lecture du texte d'un fichier PDF ou Word dans le navigateur (copie des
// fonctions de MyCvPage, 12/12/2026), pour importer des TDR dans l'espace recruteur.

// ESLint le recommande (@typescript-eslint/ban-ts-comment) mais tsc -b ne
// considere pas ces lignes en erreur dans cet environnement de build (types
// absents seulement en dev local) : @ts-expect-error y echoue avec
// TS2578 "Unused '@ts-expect-error' directive" et casse le build Netlify.
// Deja tente et revert en production le 09/08/2026 (commits 95d327c/01cb380).
async function loadPdfjs() {
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore: external module has no types in build environment
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf");
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore: worker url module has no types
  const worker = await import("pdfjs-dist/legacy/build/pdf.worker?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjs;
}

async function loadMammoth() {
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore: browser bundle has no types
  const m = await import("mammoth/mammoth.browser");
  return (m.extractRawText ? m : m.default) as { extractRawText: (o: { arrayBuffer: ArrayBuffer }) => Promise<{ value?: string }> };
}

export function isPdf(f: File) {
  return f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf");
}

export function isDocx(f: File) {
  return (
    f.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    f.name.toLowerCase().endsWith(".docx")
  );
}

async function extractTextFromPdf(f: File) {
  const buf = await f.arrayBuffer();
  const { getDocument } = await loadPdfjs();
  const pdf = await getDocument({ data: buf }).promise;
  let out = "";

  for (let i = 1; i <= pdf.numPages; i += 1) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();

    let lastY: number | null = null;
    let lastX: number | null = null;
    let line = "";
    const lines: string[] = [];

    for (const it of content.items as any[]) {
      const str = String(it?.str ?? "").trim();
      if (!str) continue;

      const x = typeof it?.transform?.[4] === "number" ? it.transform[4] : null;
      const y = typeof it?.transform?.[5] === "number" ? it.transform[5] : null;

      if (lastY !== null && y !== null && Math.abs(y - lastY) > 2) {
        if (line) lines.push(line.trim());
        line = "";
      }

      if (lastX !== null && x !== null && x < lastX && y !== null && lastY !== null && Math.abs(y - lastY) < 2) {
        if (line) lines.push(line.trim());
        line = "";
      }

      line += (line ? " " : "") + str;
      lastY = y ?? lastY;
      lastX = x ?? lastX;
    }

    if (line) lines.push(line.trim());
    out += lines.join("\n") + "\n";
  }

  return out.trim();
}

async function extractTextFromDocx(f: File) {
  const buf = await f.arrayBuffer();
  const mammoth = await loadMammoth();
  const res = await mammoth.extractRawText({ arrayBuffer: buf });
  return (res?.value ?? "").trim();
}

export async function extractTextFromFile(f: File) {
  if (isPdf(f)) return await extractTextFromPdf(f);
  if (isDocx(f)) return await extractTextFromDocx(f);
  return "";
}
