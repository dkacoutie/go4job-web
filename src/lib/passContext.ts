import { createContext } from "react";

// Audit JobRadar du 11/12/2026 : les offres sont gratuites pour tous les
// candidats. Tant que ce drapeau est vrai, toute personne connectee a acces au
// fil complet, aux fiches completes et aux alertes (hasAccess). Le pass reste
// en vente : il debloque les candidatures pretes sans limite (hasActivePass,
// lu cote serveur, jamais force).
// Cote base, save_job et la politique d insertion des candidatures n exigent
// plus de pass depuis le 11/12/2026 : supabase/migrations/20261211170000_jobradar_gratuit_sans_pass.sql.
export const FREE_FOR_ALL = true;

export type PassStatus = "active" | "none";

export type PassState = {
  /** Vrai pass payant en cours (lu dans current_user_pass). */
  hasActivePass: boolean;
  /** Acces aux offres completes : tout le monde si FREE_FOR_ALL, sinon le pass. */
  hasAccess: boolean;
  passStatus: PassStatus;
  passEndsAt: string | null;
  isLoadingPass: boolean;
  refreshPass: () => Promise<void>;
};

export const PassContext = createContext<PassState | null>(null);
