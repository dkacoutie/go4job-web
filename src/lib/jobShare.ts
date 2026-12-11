import { supabase } from "./supabaseClient";

// Partage d'offres entre candidats (11/12/2026).
// Un candidat connecte partage une offre : le lien mene a la page publique de
// l'offre (/offres/:id), lisible sans compte, avec ?par=CODE. Le code est le
// debut de l'identifiant du compte qui partage : il permet de retrouver plus
// tard qui a fait venir qui (par exemple pour offrir une candidature prete).
// Le parametre "ref" est deja pris par le programme partenaires : on ne le
// reutilise pas.

export const SHARE_SITE_URL = "https://jobradar.go4jobapp.com";
const SHARE_PARAM = "par";
const STORAGE_KEY = "jobradar.partage.v1";
const MAX_AGE_MS = 30 * 24 * 3600 * 1000;

export type ShareableJob = {
  id: string;
  title: string | null;
  company_name: string | null;
  location: string | null;
};

export type StoredShareRef = {
  code: string;
  jobId: string | null;
  capturedAt: string;
};

export function sharerCodeFor(userId: string | null | undefined): string | null {
  const compact = (userId ?? "").replace(/[^a-f0-9]/gi, "").toLowerCase();
  return compact.length >= 12 ? compact.slice(0, 12) : null;
}

export function buildJobShareUrl(jobId: string, userId?: string | null): string {
  const code = sharerCodeFor(userId);
  const base = `${SHARE_SITE_URL}/offres/${jobId}`;
  return code ? `${base}?${SHARE_PARAM}=${code}` : base;
}

export function buildJobShareMessage(job: ShareableJob, url: string): string {
  const title = job.title?.trim() || "une offre d'emploi";
  const where = [job.company_name?.trim(), job.location?.trim()].filter(Boolean).join(", ");
  return (
    `J'ai vu cette offre et j'ai pensé à toi : ${title}${where ? ` (${where})` : ""}.\n` +
    `Tu peux la lire en entier et postuler, c'est gratuit : ${url}`
  );
}

function normalizeCode(raw: string | null): string | null {
  const code = (raw ?? "").replace(/[^a-f0-9]/gi, "").toLowerCase();
  return code.length === 12 ? code : null;
}

export function readShareRef(): StoredShareRef | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredShareRef;
    if (!normalizeCode(parsed.code)) return null;
    if (Date.now() - new Date(parsed.capturedAt).getTime() > MAX_AGE_MS) {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearShareRef() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

/** Garde le premier partage recu (30 jours) : c'est lui qui a fait venir la personne. */
export function captureShareRefFromLocation(search: string, pathname: string): StoredShareRef | null {
  const code = normalizeCode(new URLSearchParams(search).get(SHARE_PARAM));
  if (!code) return null;
  const existing = readShareRef();
  if (existing) return existing;
  const match = pathname.match(/^\/offres\/([0-9a-f-]{36})$/i);
  const next: StoredShareRef = { code, jobId: match?.[1] ?? null, capturedAt: new Date().toISOString() };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // navigation privee : sans consequence
  }
  return next;
}

/**
 * Une fois la personne inscrite, on range le partage dans les metadonnees de
 * son propre compte (aucune table nouvelle). Seulement pour un compte cree
 * apres le clic sur le lien, et jamais pour son propre lien.
 */
export async function attachShareRefToNewAccount(user: {
  id: string;
  created_at?: string;
  user_metadata?: Record<string, unknown> | null;
}): Promise<void> {
  const ref = readShareRef();
  if (!ref) return;
  if (user.user_metadata && typeof user.user_metadata.shared_by === "string") {
    clearShareRef();
    return;
  }
  if (sharerCodeFor(user.id) === ref.code) {
    clearShareRef();
    return;
  }
  const createdAt = user.created_at ? new Date(user.created_at).getTime() : 0;
  const capturedAt = new Date(ref.capturedAt).getTime();
  // Compte deja existant avant le clic : ce n'est pas une inscription due au partage.
  if (!createdAt || createdAt < capturedAt - 5 * 60 * 1000) {
    clearShareRef();
    return;
  }
  const { error } = await supabase.auth.updateUser({
    data: { shared_by: ref.code, shared_job_id: ref.jobId, shared_at: ref.capturedAt },
  });
  if (!error) clearShareRef();
}
