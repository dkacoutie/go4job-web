// Envois d'alertes déjà ouverts dans JobRadar, gardés sur l'appareil
// (localStorage). La base ne sait pas quels e-mails ont été lus : on ne
// marque donc « Nouveau » que ce qui n'a pas encore été ouvert ici.
const KEY = "jr_digests_seen_v1";
const MAX_IDS = 400;

type SeenState = { ids: string[]; allBefore: string | null };

function read(userId: string): SeenState {
  try {
    const raw = localStorage.getItem(`${KEY}:${userId}`);
    if (!raw) return { ids: [], allBefore: null };
    const parsed = JSON.parse(raw) as Partial<SeenState>;
    return {
      ids: Array.isArray(parsed.ids) ? parsed.ids.filter((v) => typeof v === "string") : [],
      allBefore: typeof parsed.allBefore === "string" ? parsed.allBefore : null,
    };
  } catch {
    return { ids: [], allBefore: null };
  }
}

function write(userId: string, state: SeenState) {
  try {
    localStorage.setItem(
      `${KEY}:${userId}`,
      JSON.stringify({ ids: state.ids.slice(-MAX_IDS), allBefore: state.allBefore }),
    );
  } catch {
    // stockage indisponible : on n'affiche simplement pas l'état lu
  }
}

export function isDigestSeen(userId: string, runId: string, createdAt: string) {
  const state = read(userId);
  if (state.allBefore && createdAt <= state.allBefore) return true;
  return state.ids.includes(runId);
}

export function markDigestSeen(userId: string, runId: string) {
  const state = read(userId);
  if (state.ids.includes(runId)) return;
  write(userId, { ...state, ids: [...state.ids, runId] });
}

/** Tout marquer comme lu : tout envoi créé jusqu'à cette date est considéré comme ouvert. */
export function markAllDigestsSeen(userId: string, newestCreatedAt: string) {
  const state = read(userId);
  write(userId, { ids: state.ids, allBefore: newestCreatedAt });
}

/** Premier passage sur l'appareil : seuls les envois des 3 derniers jours sont « Nouveau ». */
export function ensureDigestSeenBaseline(userId: string) {
  try {
    if (localStorage.getItem(`${KEY}:${userId}`)) return;
  } catch {
    return;
  }
  const threeDaysAgo = new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString();
  write(userId, { ids: [], allBefore: threeDaysAgo });
}
