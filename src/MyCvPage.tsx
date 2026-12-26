import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "./lib/supabaseClient";
import { useSession } from "./lib/useSession";
import { NextStepCard } from "./components/GuidedUI";
import { useToast } from "./components/useToast";
import OnboardingStepper from "./components/OnboardingStepper";
import "./MyCvPage.css";
import { runCvExtract, saveCvAnalysis, type CvAnalysis } from "./lib/cvAnalyse";
import { CvAnalysisReport } from "./components/cv/CvAnalysisReport";
// Lecture et creation de fichiers (PDF, Word) : ces bibliotheques pesent
// environ 1,6 Mo. Elles ne sont plus chargees a l'ouverture de la page, mais
// seulement au moment ou la personne envoie ou telecharge un CV, pour que la
// page "Mon CV" s'ouvre vite sur un telephone.
//
// JR-0026 (09/08/2026) : ne pas remplacer ces @ts-ignore par @ts-expect-error.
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

type CvExtractResponse = {
  ok: boolean;
  contact?: { email?: string | null; phone?: string | null };
  skills?: string[];
  skills_by_category?: {
    hard?: string[];
    soft?: string[];
    tools?: string[];
    languages?: string[];
    other?: string[];
  };
  sections?: Record<string, string>;
  stats?: { chars?: number; lines?: number };
  match?: { keyword_score?: number };
  error?: string;
  message?: string;
  analysis?: CvAnalysis | null;
  headline?: string | null;
  location?: string | null;
  experience_years_min?: number | null;
  experience_years_max?: number | null;
};

type CvSaveResponse = {
  ok: boolean;
  data?: any;
  error?: string;
  message?: string;
};

type FileMeta = {
  name: string;
  size: number;
  type: string;
};

const MAX_CV_MB = 8;
const ALLOWED_EXT = ["pdf", "docx"];

function safeFileName(name: string) {
  return name.replace(/[^a-z0-9._-]+/gi, "_");
}

function normalizeKey(s: string) {
  return (s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeSkillLabel(s: string) {
  return String(s ?? "").replace(/\s+/g, " ").trim();
}

function normalizeSkillsList(list: string[]) {
  const seen = new Set<string>();
  const out: string[] = [];

  for (const raw of list || []) {
    const label = normalizeSkillLabel(raw);
    if (!label) continue;
    if (label.length > 45) continue;
    const words = label.split(" ").filter(Boolean).length;
    if (words >= 7) continue;

    const key = normalizeKey(label);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(label);
  }

  return out.slice(0, 60);
}

function clampText(text: string, maxChars: number) {
  if (!text) return "";
  const t = text.trim();
  if (t.length <= maxChars) return t;
  return `${t.slice(0, maxChars - 3).trim()}...`;
}

function pickSection(sections: Record<string, string> | undefined, keys: string[]) {
  if (!sections) return "";
  for (const [k, v] of Object.entries(sections)) {
    const nk = normalizeKey(k);
    if (keys.includes(nk)) return String(v ?? "").trim();
  }
  return "";
}

function guessLocationFromContact(text: string) {
  const lines = String(text ?? "")
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    const lower = line.toLowerCase();
    if (line.includes("@")) continue;
    if (lower.includes("linkedin") || lower.includes("github") || lower.includes("http")) continue;
    if (/\d{2,}/.test(line)) continue;
    if (line.length > 80) continue;
    return line;
  }
  return "";
}

function extractHeadline(profileText: string, fallbackText: string) {
  const source = profileText || fallbackText;
  const lines = String(source ?? "")
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return "";
  return clampText(lines[0], 90);
}

function formatCvResultAsText(payload: {
  headline?: string;
  profile?: string;
  experience?: string;
  skills?: string[];
  languages?: string[];
  contact?: { email?: string | null; phone?: string | null };
  location?: string;
}) {
  const lines: string[] = [];
  if (payload.headline) lines.push(`Titre de profil: ${payload.headline}`);
  if (payload.contact?.email) lines.push(`Email: ${payload.contact.email}`);
  if (payload.contact?.phone) lines.push(`Téléphone: ${payload.contact.phone}`);
  if (payload.location) lines.push(`Ville: ${payload.location}`);
  if (payload.profile) lines.push(`\nProfil:\n${payload.profile}`);
  if (payload.experience) lines.push(`\nExpérience:\n${payload.experience}`);
  if (payload.skills?.length) lines.push(`\nCompétences:\n- ${payload.skills.join("\n- ")}`);
  if (payload.languages?.length) lines.push(`\nLangues:\n- ${payload.languages.join("\n- ")}`);
  return lines.join("\n");
}

function improveReadableText(raw: string) {
  let t = String(raw ?? "").replace(/\r/g, "\n").replace(/\u00a0/g, " ");
  t = t.replace(/\s{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (!t) return "";

  const lines = t.split(/\r\n|\r|\n/).length;
  const density = t.length / Math.max(1, lines);
  if (lines >= 10 && density < 180) return t;

  t = t.replace(/\s*[\u2022\u00b7]\s*/g, "\n- ");
  t = t.replace(
    /\b(PROFIL|EXPERIENCE PROFESSIONNELLE|EXP[\u00C9E]RIENCE PROFESSIONNELLE|EXPERIENCE|EXP[\u00C9E]RIENCE|FORMATION|EDUCATION|COMP[\u00C9E]TENCES|COMPETENCES|SKILLS|LANGUES|LANGUAGES|CONTACT|OBJECTIF|POSTE VISE|POSTE VIS[\u00C9E])\b\s*[:\uFF1A-]?\s*/gi,
    "\n\n$1\n",
  );
  t = t.replace(/([.!?])\s+(?=[A-Z])/g, "$1\n");
  t = t.replace(/\n{3,}/g, "\n\n");
  return t.trim();
}

function stripDangerousChars(input: string) {
  return String(input ?? "")
    .replace(/\uFEFF/g, "")
    .replace(/\u0000/g, "")
    .replace(/[\uD800-\uDFFF]/g, "")
    .replace(/[\u{10000}-\u{10FFFF}]/gu, "");
}

function isPdf(f: File) {
  return f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf");
}

function isDocx(f: File) {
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

async function extractTextFromFile(f: File) {
  if (isPdf(f)) return await extractTextFromPdf(f);
  if (isDocx(f)) return await extractTextFromDocx(f);
  return "";
}

export default function MyCvPage() {
  const navigate = useNavigate();
  const { session, loading } = useSession();
  const [searchParams] = useSearchParams();
  const onboardingFlow = searchParams.get("flow") === "onboarding";

  const [label, setLabel] = useState("CV");
  const [cvText, setCvText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<CvExtractResponse | null>(null);
  const [phase, setPhase] = useState<"idle" | "upload" | "analyze" | "saving">("idle");
  const [nextStep, setNextStep] = useState<{
    title: string;
    message: string;
    primary: { label: string; to?: string; onClick?: () => void };
    secondary?: { label: string; to?: string; onClick?: () => void };
    tertiary?: { label: string; to?: string; onClick?: () => void };
    tone?: "info" | "success";
  } | null>(null);
  const [needsReview, setNeedsReview] = useState(false);
  const [editableSkills, setEditableSkills] = useState<string[]>([]);
  const [skillInput, setSkillInput] = useState("");
  const [lastParsed, setLastParsed] = useState<CvExtractResponse | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [file, setFile] = useState<File | null>(null);
  const [fileMeta, setFileMeta] = useState<FileMeta | null>(null);

  const [cvFilePath, setCvFilePath] = useState<string | null>(null);
  const [cvFilename, setCvFilename] = useState<string | null>(null);
  const [cvUpdatedAt, setCvUpdatedAt] = useState<string | null>(null);
  const [cvUploading, setCvUploading] = useState(false);
  const [cvError, setCvError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const userId = session?.user?.id ?? null;
  const { pushToast } = useToast();
  const GENERIC_SERVER_ERROR = "Ça n'a pas marché cette fois. Réessaie dans une minute.";

  useEffect(() => {
    if (!loading && !session) navigate("/auth");
  }, [loading, session, navigate]);

  const chars = useMemo(() => cvText.length, [cvText]);

  const lines = useMemo(() => {
    const t = cvText.trim();
    if (!t) return 0;
    return t.split(/\r\n|\r|\n/).length;
  }, [cvText]);

  const extracted = useMemo(() => {
    const sections = result?.sections ?? {};
    const profileSection = pickSection(sections, ["profil", "resume", "summary", "objective", "objectif", "body"]);
    const experienceSection = pickSection(sections, ["experience", "experience professionnelle", "experiences"]);
    const contactSection = pickSection(sections, ["contact"]);
    const languagesSection = pickSection(sections, ["langues", "languages"]);

    const a = result?.analysis;
    const headline = a?.titre || extractHeadline(profileSection, cvText);
    const profile = a?.resume || clampText(profileSection || cvText, 680);
    const contact = result?.contact ?? {};
    const location = a?.localisation || guessLocationFromContact(contactSection);

    const skills = normalizeSkillsList(editableSkills);
    let languages = normalizeSkillsList(result?.skills_by_category?.languages ?? []);
    if (!languages.length && languagesSection) {
      languages = normalizeSkillsList(
        languagesSection
          .split(/[,;\n]/)
          .map((s) => s.trim())
          .filter(Boolean),
      );
    }

    return {
      headline,
      profile,
      experience: a?.experiences?.length
        ? a.experiences
            .map((e) =>
              [
                [e.poste, e.employeur].filter(Boolean).join(", ") +
                  (e.debut || e.fin ? ` (${[e.debut, e.fin].filter(Boolean).join(" à ")})` : ""),
                ...e.realisations.map((r) => `- ${r}`),
              ].join("\n"),
            )
            .join("\n\n")
        : clampText(experienceSection, 900),
      contact,
      location,
      skills,
      languages,
    };
  }, [result, cvText, editableSkills]);

  const resultText = useMemo(() => formatCvResultAsText(extracted), [extracted]);

  async function invokeCvSave(action: "get_active" | "upsert" | "archive", payload?: any) {
    const { data, error } = await supabase.functions.invoke("cv_save", {
      body: { action, payload },
    });

    if (error) {
      let msg = error.message ?? "Ça ne répond pas. Réessaie dans une minute.";
      const anyErr = error as any;
      if (anyErr?.context instanceof Response) {
        const t = await anyErr.context.text();
        if (t) {
          try {
            const j = JSON.parse(t);
            msg = j?.error || j?.message || t;
          } catch {
            msg = t;
          }
        }
      }
      if (msg.includes("non-2xx")) {
        msg = "Ton CV n'est pas enregistré. Réessaie dans une minute.";
      }
      throw new Error(msg);
    }

    return data as CvSaveResponse;
  }

  async function loadActiveCv() {
    if (!userId) return;
    setErr(null);

    const res = await invokeCvSave("get_active");
    if (!res?.ok) {
      setErr(GENERIC_SERVER_ERROR);
      return;
    }

    const data = res?.data ?? null;
    if (data) {
      setLabel((data as any).label ?? "CV");
      setCvText(improveReadableText((data as any).cv_text ?? ""));
      setEditableSkills(normalizeSkillsList((data as any).skills ?? []));
      setResult({
        ok: true,
        contact: (data as any).contact ?? {},
        skills: (data as any).skills ?? [],
        skills_by_category: (data as any).skills_by_category ?? undefined,
        sections: (data as any).cv_json?.sections ?? undefined,
        stats: (data as any).cv_json?.stats ?? undefined,
        analysis: (data as any).cv_json?.analysis ?? null,
      });
      setLastParsed({
        ok: true,
        contact: (data as any).contact ?? {},
        skills: (data as any).skills ?? [],
        skills_by_category: (data as any).skills_by_category ?? undefined,
        sections: (data as any).cv_json?.sections ?? undefined,
        stats: (data as any).cv_json?.stats ?? undefined,
        analysis: (data as any).cv_json?.analysis ?? null,
        experience_years_min: (data as any).cv_json?.experience_years_min ?? null,
        experience_years_max: (data as any).cv_json?.experience_years_max ?? null,
      });
      const existingSkills = normalizeSkillsList((data as any).skills ?? []);
      const existingEmail = (data as any).contact?.email;
      setNeedsReview(existingSkills.length < 4 || !existingEmail);
    }
  }

  async function loadProfileCv() {
    if (!userId) return;
    const { data, error } = await supabase
      .from("profiles")
      .select("cv_file_path, cv_filename, cv_updated_at")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) return;
    setCvFilePath(data?.cv_file_path ?? null);
    setCvFilename(data?.cv_filename ?? null);
    setCvUpdatedAt(data?.cv_updated_at ?? null);
  }

  useEffect(() => {
    if (userId) {
      loadActiveCv();
      loadProfileCv();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  async function uploadCvToProfile(f: File): Promise<boolean> {
    if (!userId) return false;
    setCvError(null);

    const ext = f.name.split(".").pop()?.toLowerCase() || "";
    if (!ALLOWED_EXT.includes(ext)) {
      setCvError("Ce fichier ne passe pas. Envoie ton CV en PDF ou en Word (.docx).");
      return false;
    }

    if (f.size > MAX_CV_MB * 1024 * 1024) {
      setCvError(`Ton fichier est trop lourd : ${MAX_CV_MB} Mo au plus.`);
      return false;
    }

    setCvUploading(true);
    const previousPath = cvFilePath;
    const path = `${userId}/cv-${Date.now()}.${ext}`;

    try {
      const { error: uploadErr } = await supabase.storage
        .from("cvs")
        .upload(path, f, { upsert: true, contentType: f.type || "application/octet-stream" });

      if (uploadErr) throw uploadErr;

      const updatedAt = new Date().toISOString();
      const { error: updateErr } = await supabase
        .from("profiles")
        .update({
          cv_file_path: path,
          cv_filename: f.name,
          cv_updated_at: updatedAt,
        })
        .eq("user_id", userId);

      if (updateErr) {
        await supabase.storage.from("cvs").remove([path]);
        throw updateErr;
      }

      if (previousPath && previousPath !== path) {
        await supabase.storage.from("cvs").remove([previousPath]);
      }

      setCvFilePath(path);
      setCvFilename(f.name);
      setCvUpdatedAt(updatedAt);
      pushToast({
        kind: "success",
        title: "CV enregistré",
        message: "Ton CV est enregistré. Je le lis maintenant…",
      });
      return true;
    } catch {
      setCvError("Ton CV n'est pas parti. Essaie avec un fichier plus léger.");
      pushToast({
        kind: "error",
        title: "Ton CV n'est pas parti",
        message: GENERIC_SERVER_ERROR,
      });
      return false;
    } finally {
      setCvUploading(false);
    }
  }

  async function handleViewCv() {
    if (!cvFilePath) return;

    const { data, error } = await supabase.storage.from("cvs").createSignedUrl(cvFilePath, 60);
    if (error || !data?.signedUrl) {
      pushToast({
        kind: "error",
        title: "Ton CV ne s'ouvre pas",
        message: "Réessaie dans une minute.",
      });
      return;
    }

    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  async function handleDeleteCv() {
    if (!userId || !cvFilePath) return;
    setCvError(null);
    setCvUploading(true);

    try {
      await supabase.storage.from("cvs").remove([cvFilePath]);
      const { error } = await supabase
        .from("profiles")
        .update({ cv_file_path: null, cv_filename: null, cv_updated_at: null })
        .eq("user_id", userId);

      if (error) throw error;

      setCvFilePath(null);
      setCvFilename(null);
      setCvUpdatedAt(null);
      pushToast({
        kind: "success",
        title: "CV supprimé",
        message: "Il n'est plus sur JobRadar.",
      });
    } catch {
      setCvError("Ton CV n'est pas supprimé. Réessaie dans une minute.");
      pushToast({
        kind: "error",
        title: "CV toujours là",
        message: GENERIC_SERVER_ERROR,
      });
    } finally {
      setCvUploading(false);
    }
  }

  // `newFile` : CV qui vient d'être envoyé. Son texte remplace celui de l'ancien
  // CV (avant le 25/12/2026, « Remplacer » relisait l'ancien texte).
  async function analyzeAndSave(newFile?: File) {
    if (!userId) return;

    setBusy(true);
    setErr(null);
    setNextStep(null);
    setPhase("upload");

    try {
      const existingText = newFile ? "" : cvText.trim();
      const source = newFile ?? file;
      let text = existingText;
      let fileText = "";

      if (source) {
        fileText = improveReadableText(stripDangerousChars((await extractTextFromFile(source)) ?? ""));
      }

      if ((!text || text.length < 50) && fileText.trim().length >= 50) {
        text = fileText.trim();
      }

      text = improveReadableText(stripDangerousChars(text));
      if ((!existingText || existingText.length < 50) && text && text !== cvText) {
        setCvText(text);
      }

      if (!text || text.length < 50) {
        throw new Error("Je n'arrive pas à lire ton CV. Si c'est une photo ou un scan, colle le texte à la main.");
      }

      setPhase("analyze");
      const parsed = (await runCvExtract(text)) as CvExtractResponse;

      const extractedSkills = normalizeSkillsList(Array.isArray(parsed?.skills) ? parsed.skills : []);
      setResult(parsed);
      setLastParsed(parsed);
      setEditableSkills(extractedSkills);

      setPhase("saving");
      await saveCvAnalysis(userId, text, parsed as Parameters<typeof saveCvAnalysis>[2], { label, skills: extractedSkills });

      const needsReviewFlag = extractedSkills.length < 4 || !parsed?.contact?.email;
      setNeedsReview(needsReviewFlag);
      pushToast({
        kind: "success",
        title: "J'ai lu ton CV",
        message: "Voici ce que j'y ai trouvé.",
      });

      setNextStep(
        needsReviewFlag
          ? {
              title: "J'ai lu ton CV, à vérifier",
              message: "Il manque peut-être des choses. Relis et corrige.",
              primary: onboardingFlow
                ? { label: "Passer à mon alerte", to: "/jobradar/alerts?flow=onboarding&prefill=onboarding" }
                : { label: "Relire mon profil", to: "/jobradar/profile" },
              secondary: onboardingFlow
                ? { label: "Relire mon profil", to: "/profile?flow=onboarding" }
                : { label: "Voir les offres pour moi", to: "/jobradar/feed" },
              tertiary: onboardingFlow ? undefined : { label: "Gérer mes alertes", to: "/jobradar/alerts" },
              tone: "info",
            }
          : {
              title: "Et maintenant ?",
              message: onboardingFlow
                ? "Ton CV est prêt. Il reste ton alerte, pour recevoir tes offres le matin."
                : "Relis ce que j'ai trouvé, puis va voir tes offres.",
              primary: onboardingFlow
                ? { label: "Passer à mon alerte", to: "/jobradar/alerts?flow=onboarding&prefill=onboarding" }
                : { label: "Voir les offres pour moi", to: "/jobradar/feed" },
              secondary: onboardingFlow
                ? { label: "Revenir à mes étapes", to: "/jobradar/onboarding?step=cv" }
                : { label: "Mettre à jour mon profil", to: "/jobradar/profile" },
              tertiary: onboardingFlow ? undefined : { label: "Gérer mes alertes", to: "/jobradar/alerts" },
              tone: "success",
            },
      );
    } catch {
      setErr(GENERIC_SERVER_ERROR);
      pushToast({
        kind: "error",
        title: "Je n'arrive pas à lire ce CV",
        message: "Essaie un autre fichier PDF ou Word, ou remplis ton profil toi-même.",
      });
      setNextStep({
        title: "Je n'arrive pas à lire ce CV",
        message: "Essaie un autre fichier PDF ou Word, ou remplis ton profil toi-même.",
        primary: { label: "Réessayer", to: onboardingFlow ? "/me/cv?flow=onboarding" : "/me/cv" },
        secondary: { label: "Compléter mon profil", to: onboardingFlow ? "/profile?flow=onboarding" : "/jobradar/profile" },
        tertiary: onboardingFlow ? undefined : { label: "Gérer mes alertes", to: "/jobradar/alerts" },
        tone: "info",
      });
    } finally {
      setBusy(false);
      setPhase("idle");
    }
  }

  async function handleCopy() {
    const content = resultText.trim();
    if (!content) {
      pushToast({
        kind: "info",
        title: "Rien à copier",
        message: "Ajoute d'abord ton CV.",
      });
      return;
    }

    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(content);
      } else {
        const helper = document.createElement("textarea");
        helper.value = content;
        helper.setAttribute("readonly", "true");
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        document.body.appendChild(helper);
        helper.select();
        document.execCommand("copy");
        helper.remove();
      }
      pushToast({
        kind: "success",
        title: "Copié",
        message: "Tu peux le coller où tu veux.",
      });
    } catch {
      pushToast({
        kind: "error",
        title: "La copie n'a pas marché",
        message: "Réessaie, ou télécharge le fichier.",
      });
    }
  }

  function handleDownloadTxt() {
    const content = resultText.trim();
    if (!content) {
      pushToast({
        kind: "info",
        title: "Rien à télécharger",
        message: "Ajoute d'abord ton CV.",
      });
      return;
    }

    const base = safeFileName(label || cvFilename || fileMeta?.name || "cv");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = `${base}_jobradar.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
    pushToast({
      kind: "success",
      title: "Fichier prêt",
      message: "Il est dans tes téléchargements.",
    });
  }

  async function handleDownloadDocx() {
    const content = resultText.trim();
    if (!content) {
      pushToast({
        kind: "info",
        title: "Rien à télécharger",
        message: "Ajoute d'abord ton CV.",
      });
      return;
    }

    try {
      const base = safeFileName(label || cvFilename || fileMeta?.name || "cv");
      const lines = content.split(/\r?\n/);
      const { Document, Packer, Paragraph } = await import("docx");
      const paragraphs = lines.map((line) => new Paragraph({ text: line || " " }));
      const doc = new Document({
        sections: [
          {
            children: paragraphs,
          },
        ],
      });
      const blob = await Packer.toBlob(doc);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${base}_jobradar.docx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      pushToast({
        kind: "success",
        title: "Fichier Word prêt",
        message: "Il est dans tes téléchargements.",
      });
    } catch {
      pushToast({
        kind: "error",
        title: "Le fichier Word n'est pas prêt",
        message: "Réessaie dans une minute.",
      });
    }
  }

  async function handleDownloadPdf() {
    const content = resultText.trim();
    if (!content) {
      pushToast({
        kind: "info",
        title: "Rien à télécharger",
        message: "Ajoute d'abord ton CV.",
      });
      return;
    }

    try {
      const base = safeFileName(label || cvFilename || fileMeta?.name || "cv");
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF({ unit: "pt", format: "a4" });
      doc.setFont("helvetica", "normal");
      doc.setFontSize(11);

      const margin = 48;
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const maxWidth = pageWidth - margin * 2;
      const lineHeight = 14;
      const lines = doc.splitTextToSize(content, maxWidth);

      let y = margin;
      for (const line of lines) {
        if (y > pageHeight - margin) {
          doc.addPage();
          y = margin;
        }
        doc.text(String(line), margin, y);
        y += lineHeight;
      }

      doc.save(`${base}_jobradar.pdf`);
      pushToast({
        kind: "success",
        title: "PDF prêt",
        message: "Il est dans tes téléchargements.",
      });
    } catch {
      pushToast({
        kind: "error",
        title: "Le PDF n'est pas prêt",
        message: "Réessaie dans une minute.",
      });
    }
  }

  async function saveSkillsOnly() {
    if (!userId) return;
    if (!lastParsed) return;

    setBusy(true);
    setErr(null);

    try {
      const skills = normalizeSkillsList(editableSkills);
      const skillsByCategory = lastParsed?.skills_by_category ?? {};
      const contact = lastParsed?.contact ?? {};
      void skillsByCategory;
      void contact;
      await saveCvAnalysis(userId, cvText, lastParsed as Parameters<typeof saveCvAnalysis>[2], { label, skills });

      setResult((prev) => (prev ? { ...prev, skills } : prev));
      pushToast({
        kind: "success",
        title: "C'est enregistré",
        message: "J'en tiens compte pour choisir tes offres.",
      });
    } catch {
      setErr(GENERIC_SERVER_ERROR);
      pushToast({
        kind: "error",
        title: "Ce n'est pas enregistré",
        message: GENERIC_SERVER_ERROR,
      });
    } finally {
      setBusy(false);
    }
  }

  function onFileChange(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    setFile(f);
    if (f) {
      setFileMeta({ name: f.name, size: f.size, type: f.type || "" });
      // Un CV sur quatre était envoyé sans jamais être analysé : le second
      // bouton passait inaperçu. L'analyse suit maintenant l'envoi.
      void uploadCvToProfile(f).then((ok) => {
        if (ok) void analyzeAndSave(f);
      });
    } else {
      setFileMeta(null);
    }
    e.currentTarget.value = "";
  }

  const hasResult = Boolean(result && result.ok !== false);
  const isAnalyzing = busy && phase !== "idle";
  const canExport = hasResult && Boolean(resultText.trim());

  if (loading) return null;

  return (
    <div className="mycv-shell">
      <div className="mycv-top">
        <div className="mycv-title">
          <button
            className="btn btnGhost"
            type="button"
            onClick={() => navigate(onboardingFlow ? "/jobradar/onboarding?step=cv" : "/")}
          >
            Retour
          </button>
          <h1>Mon CV</h1>
        </div>
      </div>

      {onboardingFlow && (
        <div style={{ marginBottom: 18 }}>
          <OnboardingStepper
            currentStep="cv"
            completedSteps={["profile", "preferences", "preview", "unlock", "complete-profile"]}
            compact
          />
        </div>
      )}

      <div className="cv-guidance">
        <div className="cv-guidance__title">Ajoute ton CV une fois, il sert partout</div>
        <div className="cv-guidance__text">
          Je le lis pour choisir tes offres et préparer tes candidatures. Tu relis ce que j'ai compris, et tu corriges.
        </div>
      </div>

      <div className="cv-layout">
        <section className="cv-panel">
          <div className="cv-panelHeader">
            <div>
              <div className="cv-panelTitle">Ajouter mon CV</div>
              <div className="cv-panelSub">
                On garde un seul CV. Formats acceptés : PDF ou Word (.docx), {MAX_CV_MB} Mo au plus.
              </div>
            </div>
          </div>

          <div className="cv-fileCard">
            {!cvFilePath ? (
              <div className="cv-fileEmpty">
                <div className="cv-fileEmptyTitle">Pas encore de CV</div>
                <div className="cv-fileEmptyText">
                  Ajoute-le depuis ton téléphone ou ton ordinateur, en PDF ou en Word.
                </div>
                <button
                  className="btn btnPrimary"
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={cvUploading}
                >
                  Ajouter mon CV
                </button>
              </div>
            ) : (
              <div className="cv-fileFilled">
                <div>
                  <div className="cv-fileName">{cvFilename || "CV"}</div>
                  <div className="cv-fileMeta">
                    {cvUpdatedAt ? `Mis à jour le ${new Date(cvUpdatedAt).toLocaleDateString("fr-FR")}` : "Date d'envoi inconnue"}
                  </div>
                </div>
                <div className="cv-fileActions">
                  <button className="btn btnGhost" type="button" onClick={handleViewCv} disabled={cvUploading}>
                    Voir
                  </button>
                  <button
                    className="btn btnGhost"
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={cvUploading}
                  >
                    Remplacer
                  </button>
                  <button className="btn btnGhost" type="button" onClick={handleDeleteCv} disabled={cvUploading}>
                    Supprimer
                  </button>
                </div>
              </div>
            )}

            {cvUploading && <div className="cv-fileLoading">Envoi de ton CV en cours…</div>}
            {cvError && <div className="cv-fileError">{cvError}</div>}

            <input
              ref={fileInputRef}
              className="cv-fileInput"
              type="file"
              accept=".pdf,.docx"
              onChange={onFileChange}
            />
          </div>

          <div className="field">
            <label className="label">Nom du CV</label>
            <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} />
          </div>

          {(!onboardingFlow || showAdvanced) && (
            <div className="field">
              <label className="label">Texte du CV (optionnel)</label>
              <textarea
                className="textarea"
                value={cvText}
                onChange={(e) => setCvText(e.target.value)}
                placeholder="Tu peux aussi coller le texte de ton CV ici"
              />
            </div>
          )}

          {onboardingFlow && (
            <button className="btn btnGhost btnSm" type="button" onClick={() => setShowAdvanced((v) => !v)}>
              {showAdvanced ? "Masquer les options" : "Plus d'options"}
            </button>
          )}

          <div className="cv-actions">
            <div className="cv-actionsLeft">
              <span className="muted">
                {chars} caractères · {lines} lignes
              </span>
              <button className="btn btnGhost" type="button" onClick={loadActiveCv} disabled={busy}>
                Relire mon CV
              </button>
            </div>

            <div className="cv-actionsRight">
              <button className="btn btnPrimary" type="button" onClick={() => void analyzeAndSave()} disabled={busy}>
                {busy ? "Je lis ton CV…" : "Lire mon CV"}
              </button>
            </div>
          </div>

          {err && <div className="cv-alert">{err}</div>}
          <div className="cv-privacy">
            Ton CV sert à choisir tes offres et à préparer tes candidatures. Tu le supprimes quand tu veux.
          </div>
        </section>

        <section className="cv-panel cv-output">
          <div className="cv-outputHeader">
            <div>
              <div className="cv-panelTitle">Résultat</div>
              <div className="cv-panelSub">Ce que j'ai compris de ton CV.</div>
            </div>
            {needsReview && <span className="cv-badge">À vérifier</span>}
          </div>

          {(!onboardingFlow || showAdvanced) && (
            <div className="cv-outputActions">
              <button className="btn btnGhost" type="button" onClick={handleCopy} disabled={!canExport}>
                Copier
              </button>
              <button className="btn btnGhost" type="button" onClick={handleDownloadTxt} disabled={!canExport}>
                En texte
              </button>
              <button className="btn btnGhost" type="button" onClick={handleDownloadDocx} disabled={!canExport}>
                En Word
              </button>
              <button className="btn btnGhost" type="button" onClick={handleDownloadPdf} disabled={!canExport}>
                En PDF
              </button>
            </div>
          )}

          {isAnalyzing && (
            <div className="cv-progress" aria-live="polite">
              <div className="cv-progress__title">Je lis ton CV…</div>
              <div className="cv-progress__text">
                J'y cherche tes compétences et ton expérience.
              </div>
              <div className="cv-progress__steps">
                <span className={phase === "upload" || phase === "analyze" || phase === "saving" ? "done" : ""}>
                  Préparation
                </span>
                <span className={phase === "analyze" || phase === "saving" ? "done" : ""}>Lecture de ton CV</span>
                <span className={phase === "saving" ? "done" : ""}>Choix de tes offres</span>
              </div>
            </div>
          )}

          {!isAnalyzing && err && !hasResult && (
            <div className="cv-outputState cv-outputError">
              <div className="cv-outputStateTitle">Je n'arrive pas à lire ce CV</div>
              <div className="cv-outputStateText">
                Essaie un autre fichier PDF ou Word, ou remplis ton profil toi-même.
              </div>
              <div className="cv-outputStateActions">
                <button className="btn btnPrimary" type="button" onClick={() => void analyzeAndSave()} disabled={busy}>
                  Réessayer
                </button>
                <button
                  className="btn btnGhost"
                  type="button"
                  onClick={() => navigate(onboardingFlow ? "/profile?flow=onboarding" : "/jobradar/profile")}
                >
                  Compléter mon profil
                </button>
              </div>
            </div>
          )}

          {!isAnalyzing && !err && !hasResult && (
            <div className="cv-outputState cv-outputEmpty">
              <div className="cv-outputStateTitle">Ajoute ton CV pour commencer</div>
              <div className="cv-outputStateText">
                Tu verras ici ce que j'y ai lu : tes compétences, ton expérience, tes langues.
              </div>
            </div>
          )}

          {hasResult && (
            <div className="cv-outputBody">
              {needsReview && (
                <div className="cv-verify">
                  <div className="cv-verifyTitle">J'ai lu ton CV, à vérifier</div>
                  <div className="cv-verifyText">
                    Il manque peut-être des choses. Relis et corrige.
                  </div>
                  <button className="btn btnGhost btnSm" type="button" onClick={() => navigate(onboardingFlow ? "/profile?flow=onboarding" : "/jobradar/profile")}>
                    Relire mon profil
                  </button>
                </div>
              )}

              {extracted.headline && <div className="cv-headline">{extracted.headline}</div>}

              {result?.analysis && <CvAnalysisReport analysis={result.analysis} />}

              <div className="cv-meta">
                <div>
                  <div className="cv-metaLabel">Email</div>
                  <div className="cv-metaValue">{extracted.contact?.email || "À compléter"}</div>
                </div>
                <div>
                  <div className="cv-metaLabel">Téléphone</div>
                  <div className="cv-metaValue">{extracted.contact?.phone || "À compléter"}</div>
                </div>
                <div>
                  <div className="cv-metaLabel">Ville</div>
                  <div className="cv-metaValue">{extracted.location || "À compléter"}</div>
                </div>
              </div>

              <div className="cv-block">
                <div className="cv-blockTitle">Profil</div>
                <div className="cv-blockBody">
                  {extracted.profile ? extracted.profile : <span className="muted">À compléter</span>}
                </div>
              </div>

              <div className="cv-block">
                <div className="cv-blockTitle">Expérience</div>
                <div className="cv-blockBody cv-pre">
                  {extracted.experience ? extracted.experience : <span className="muted">À compléter</span>}
                </div>
              </div>

              <div className="cv-block">
                <div className="cv-blockTitle">Compétences</div>
                <div className="cv-blockBody">
                  <div className="pills">
                    {editableSkills.length === 0 && <span className="muted">À compléter</span>}
                    {editableSkills.map((s, i) => (
                      <span className="pill pill-edit" key={`${s}-${i}`}>
                        {s}
                        <button
                          className="pill-remove"
                          type="button"
                          onClick={() => setEditableSkills((prev) => prev.filter((_, idx) => idx !== i))}
                          aria-label={`Supprimer ${s}`}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>

                  <div className="cv-skillEdit">
                    <input
                      className="input"
                      value={skillInput}
                      onChange={(e) => setSkillInput(e.target.value)}
                      placeholder="Ajouter une compétence (ex: Budget, SAP, Power BI)"
                    />
                    <button
                      className="btn btnGhost"
                      type="button"
                      onClick={() => {
                        const v = normalizeSkillLabel(skillInput);
                        if (!v) return;
                        setEditableSkills((prev) => normalizeSkillsList([...prev, v]));
                        setSkillInput("");
                      }}
                      disabled={busy}
                    >
                      Ajouter
                    </button>
                    <button className="btn btnPrimary" type="button" onClick={saveSkillsOnly} disabled={busy || !lastParsed}>
                      Enregistrer
                    </button>
                  </div>
                  <div className="cv-blockHint">Ajoute ou retire des compétences : tes offres suivent.</div>
                </div>
              </div>

              <div className="cv-block">
                <div className="cv-blockTitle">Langues</div>
                <div className="cv-blockBody">
                  <div className="pills">
                    {extracted.languages.length === 0 && <span className="muted">À compléter</span>}
                    {extracted.languages.map((l, i) => (
                      <span className="pill" key={`${l}-${i}`}>
                        {l}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {onboardingFlow && cvFilePath && !nextStep && (
        <div className="cv-nextStep">
          <NextStepCard
            title="CV enregistré"
            message="Je peux le lire maintenant pour mieux choisir tes offres, ou tu passes à ton alerte."
            primaryAction={{ label: "Passer à mon alerte", to: "/jobradar/alerts?flow=onboarding&prefill=onboarding" }}
            secondaryAction={{ label: "Lire mon CV maintenant", onClick: () => void analyzeAndSave() }}
            tone="success"
          />
        </div>
      )}

      {nextStep && (
        <div className="cv-nextStep">
          <NextStepCard
            title={nextStep.title}
            message={nextStep.message}
            primaryAction={nextStep.primary}
            secondaryAction={nextStep.secondary}
            tone={nextStep.tone ?? "info"}
          />
          {nextStep.tertiary && (
            <button
              className="cv-tertiary"
              type="button"
              onClick={() => {
                if (nextStep.tertiary?.onClick) nextStep.tertiary.onClick();
                else if (nextStep.tertiary?.to) navigate(nextStep.tertiary.to);
              }}
            >
              {nextStep.tertiary.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
