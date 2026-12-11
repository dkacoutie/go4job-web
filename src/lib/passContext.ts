import { createContext } from "react";

// Audit JobRadar du 11/12/2026 : les offres sont gratuites pour tous les
// candidats. Tant que ce drapeau est vrai, toute personne connectee a les memes
// droits qu'un ancien detenteur de pass (fil complet, fiches completes,
// alertes). Le paiement reste possible pour les services (relecture de CV,
// offres a la une) mais ne conditionne plus l'acces aux offres.
// Cote base, save_job et la politique d'insertion des candidatures exigent
// encore un pass : voir supabase/pending/20261211170000_jobradar_gratuit_sans_pass.sql,
// a appliquer a la mise en ligne.
export const FREE_FOR_ALL = true;

export type PassStatus = "active" | "none";

export type PassState = {
  hasActivePass: boolean;
  passStatus: PassStatus;
  passEndsAt: string | null;
  isLoadingPass: boolean;
  refreshPass: () => Promise<void>;
};

export const PassContext = createContext<PassState | null>(null);
