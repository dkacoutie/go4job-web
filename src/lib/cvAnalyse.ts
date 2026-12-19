import { supabase } from "./supabaseClient";
import { extractTextFromFile } from "./extractFileText";

// Analyse du CV par l'IA (fonction cv_extract) et enregistrement au même endroit
// que la page Mon CV. Le profil est mis à jour pour que les offres proposées et
// les candidatures prêtes s'appuient sur le CV.

export type CvControle = { id: string; ok: boolean; titre: string; detail: string; points: number; max: number };

export type CvExperience = {
  poste: string;
  employeur: string | null;
  lieu: string | null;
  debut: string | null;
  fin: string | null;
  realisations: string[];
};

export type CvAnalysis = {
  version: number;
  ia: boolean;
  titre?: string | null;
  resume?: string | null;
  localisation?: string | null;
  niveau?: string | null;
  annees_experience?: number | null;
  experiences?: CvExperience[];
  formations?: Array<{ diplome: string; etablissement: string | null; fin: string | null }>;
  langues?: Array<{ langue: string; niveau: string | null }>;
  points_forts?: string[];
  a_ameliorer?: Array<{ point: string; conseil: string }>;
  note: number;
  controles: CvControle[];
};

export type CvExtractResult = {
  ok: boolean;
  ia?: boolean;
  error?: string;
  message?: string;
  contact?: { email?: string | null; phone?: string | null; name?: string | null };
  headline?: string | null;
  location?: string | null;
  experience_years_min?: number | null;
  experience_years_max?: number | null;
  skills?: string[];
  skills_by_category?: Record<string, string[]>;
  sections?: Record<string, string>;
  stats?: Record<string, unknown>;
  analysis?: CvAnalysis;
};

export async function runCvExtract(cvText: string): Promise<CvExtractResult> {
  const { data, error } = await supabase.functions.invoke<CvExtractResult>("cv_extract", { body: { cv_text: cvText } });
  if (error || !data) throw error ?? new Error("cv_extract_failed");
  if (data.ok === false) throw new Error(data.error || data.message || "cv_extract_failed");
  return data;
}

/** Enregistre l'analyse dans le CV actif (sans effacer le fichier joint) et complète le profil. */
export async function saveCvAnalysis(
  userId: string,
  cvText: string,
  parsed: CvExtractResult,
  opts: { label?: string; skills?: string[] } = {},
): Promise<void> {
  const { data: row } = await supabase
    .from("user_cvs")
    .select("label, file_path, file_name, file_size, mime_type")
    .eq("user_id", userId)
    .eq("is_active", true)
    .maybeSingle();

  const skills = opts.skills ?? parsed.skills ?? [];
  const { error } = await supabase.functions.invoke("cv_save", {
    body: {
      action: "upsert",
      payload: {
        label: opts.label ?? row?.label ?? "CV",
        cv_text: cvText,
        cv_json: {
          sections: parsed.sections ?? {},
          stats: parsed.stats ?? {},
          analysis: parsed.analysis ?? null,
          experience_years_min: parsed.experience_years_min ?? null,
          experience_years_max: parsed.experience_years_max ?? null,
        },
        skills,
        skills_by_category: parsed.skills_by_category ?? {},
        contact: parsed.contact ?? {},
        file_path: row?.file_path ?? null,
        file_name: row?.file_name ?? null,
        file_size: row?.file_size ?? null,
        mime_type: row?.mime_type ?? null,
      },
    },
  });
  if (error) throw error;
  await syncProfileFromCv(userId, parsed, skills);
}

/**
 * Le profil sert aux offres proposées et à la signature des messages. On remplit
 * ce qui est vide (titre, expérience, nom, téléphone) sans écraser ce que le
 * candidat a écrit lui-même ; les compétences du CV sont remplacées.
 */
async function syncProfileFromCv(userId: string, parsed: CvExtractResult, skills: string[]) {
  const { data: prof } = await supabase
    .from("profiles")
    .select("headline, experience_years, full_name, phone, location")
    .eq("user_id", userId)
    .maybeSingle();
  const a = parsed.analysis;
  const patch: Record<string, unknown> = {
    cv_skills: skills.slice(0, 40),
    cv_updated_at: new Date().toISOString(),
  };
  if (a?.titre) patch.cv_roles = [a.titre];
  if (!String(prof?.headline ?? "").trim() && a?.titre) patch.headline = a.titre;
  if (prof?.experience_years == null && typeof a?.annees_experience === "number") patch.experience_years = a.annees_experience;
  if (!String(prof?.full_name ?? "").trim() && parsed.contact?.name) patch.full_name = parsed.contact.name;
  if (!String(prof?.phone ?? "").trim() && parsed.contact?.phone) patch.phone = parsed.contact.phone;
  if (!String(prof?.location ?? "").trim() && a?.localisation) patch.location = a.localisation;
  await supabase.from("profiles").update(patch).eq("user_id", userId);
}

/** Lit un fichier PDF ou Word, l'analyse et l'enregistre. Renvoie null si le texte est illisible. */
export async function analyseCvFile(userId: string, file: File): Promise<CvExtractResult | null> {
  const text = ((await extractTextFromFile(file)) ?? "").replace(/\u0000/g, "").trim();
  if (text.length < 80) return null;
  const parsed = await runCvExtract(text);
  await saveCvAnalysis(userId, text, parsed);
  return parsed;
}
