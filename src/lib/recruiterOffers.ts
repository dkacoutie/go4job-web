import { supabase } from "./supabaseClient";

// Offres déposées par les recruteurs : compteur de vues et bloc « À la une ».

/** Compte une vue d'une offre de recruteur, une fois par offre et par visite. */
export function countRecruiterOfferView(jobId: string | undefined | null) {
  if (!jobId) return;
  const key = `jobradar.vue.${jobId}`;
  try {
    if (window.sessionStorage.getItem(key)) return;
    window.sessionStorage.setItem(key, "1");
  } catch {
    /* sans stockage, on compte quand même */
  }
  // Sans effet pour les offres qui ne viennent pas de l'espace recruteur.
  void supabase.rpc("jobradar_offre_vue", { p_job_id: jobId }).then(
    () => undefined,
    () => undefined,
  );
}

export type FeaturedOffer = {
  id: string;
  title: string;
  company_name: string | null;
  location: string | null;
  contract_type: string | null;
  posted_at: string | null;
  fin: string | null;
};

export async function fetchFeaturedOffers(countryCode: string): Promise<FeaturedOffer[]> {
  const { data, error } = await supabase.rpc("jobradar_offres_a_la_une", { p_countries: [countryCode] });
  if (error || !Array.isArray(data)) return [];
  return data as FeaturedOffer[];
}
