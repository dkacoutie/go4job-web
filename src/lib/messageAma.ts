export type MessageAma = { number: string; text: string; code: string };

// Le code vaut 30 minutes. Il est gardé dans le navigateur : un deuxième appui, une autre page ou un retour depuis WhatsApp
// montrent le même, sinon le message déjà ouvert dans WhatsApp ne vaudrait plus rien (29/12/2026).
const CLE = "jr_message_ama";
const GARDE_MS = 20 * 60 * 1000;

export function garderMessageAma(userId: string, lien: MessageAma) {
  try {
    localStorage.setItem(CLE, JSON.stringify({ userId, lien, at: Date.now() }));
  } catch {
    // stockage indisponible : le code reste affiché tant que la page est ouverte
  }
}

export function lireMessageAma(userId: string | null): MessageAma | null {
  if (!userId) return null;
  try {
    const v = JSON.parse(localStorage.getItem(CLE) ?? "null") as { userId?: string; lien?: MessageAma; at?: number } | null;
    if (v?.userId !== userId || !v.lien?.number || !v.lien.text || !v.lien.code) return null;
    return Date.now() - (v.at ?? 0) < GARDE_MS ? v.lien : null;
  } catch {
    return null;
  }
}

export function oublierMessageAma() {
  try {
    localStorage.removeItem(CLE);
  } catch {
    // stockage indisponible
  }
}
