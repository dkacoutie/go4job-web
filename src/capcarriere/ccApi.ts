import { supabase } from "../lib/supabaseClient";

// Appels a la fonction capcarriere_outil depuis l'espace du candidat.
// Les etapes d'IA repondent avec le statut 200 et mettent l'erreur dans le
// corps (la reponse reste ouverte pendant que l'IA travaille).

export const CC_MESSAGES: Record<string, string> = {
  AI_BUSY: "Le service d'IA est très demandé en ce moment. Réessayez dans une minute.",
  AI_RATE_LIMITED: "Trop de demandes en peu de temps. Réessayez dans une minute.",
  LIMIT_REACHED: "Vous avez utilisé toutes les préparations prévues pour cette période du pack.",
  NO_PLAN: "Cette étape fait partie du pack Études en France.",
  TRIAL_USED: "Votre essai gratuit est terminé. Le pack Études en France donne accès à toutes les étapes pendant 30 jours.",
  AUTH_REQUIRED: "Connectez-vous pour continuer.",
  NOT_OPEN_YET: "CapCarrière ouvre très bientôt. Revenez dans quelques heures.",
  AI_UNREACHABLE: "Le service d'IA ne répond pas en ce moment. Réessayez dans une minute.",
  AI_ERROR: "La préparation n'a pas abouti. Réessayez dans une minute.",
  AI_EMPTY: "La préparation n'a pas abouti. Réessayez dans une minute.",
  AI_BAD_JSON: "La préparation n'a pas abouti. Réessayez dans une minute.",
  AI_REFUSED: "L'IA n'a pas pu traiter ce texte. Reformulez votre parcours ou vos vœux, puis réessayez.",
  INTERNAL: "Un problème est survenu de notre côté. Réessayez dans une minute.",
};

// Reponse coupee en route (connexion ou serveur) : message clair plutot que l'erreur technique.
const COUPEE = "La préparation n'a pas abouti. Réessayez dans une minute.";

/** messages : les textes de la page qui appelle, quand elle ne vouvoie pas. */
export async function ccCall<T>(fn: string, body: Record<string, unknown>, messages: Record<string, string> = CC_MESSAGES): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>(fn, { body });
  if (error) {
    let msg = error.message;
    const ctx = (error as { context?: unknown }).context;
    if (ctx instanceof Response) {
      try {
        const j = (await ctx.json()) as { error?: string; message?: string };
        msg = (j.error && messages[j.error]) || [j.error, j.message].filter(Boolean).join(" : ") || msg;
      } catch {
        // garde le message d'origine
      }
    }
    if (/JSON|Failed to fetch|NetworkError|Load failed/i.test(msg)) msg = messages.COUPEE ?? COUPEE;
    throw new Error(msg);
  }
  const err = (data as { error?: unknown; message?: unknown } | null)?.error;
  if (typeof err === "string") {
    const m = (data as { message?: unknown }).message;
    throw new Error(messages[err] ?? [err, typeof m === "string" ? m : ""].filter(Boolean).join(" : "));
  }
  return data as T;
}
