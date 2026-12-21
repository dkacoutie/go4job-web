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

export async function fetchFeaturedOffers(countries: string[]): Promise<FeaturedOffer[]> {
  const demo = demoFeatured();
  if (demo) return demo;
  const { data, error } = await supabase.rpc("jobradar_offres_a_la_une", { p_countries: countries });
  if (error || !Array.isArray(data)) return [];
  return data as FeaturedOffer[];
}

// APERÇU TEMPORAIRE (à retirer avant fusion) : exemples sur les aperçus Netlify seulement.
export function demoFeatured(): FeaturedOffer[] | null {
  if (typeof window === "undefined") return null;
  if (!window.location.hostname.includes("deploy-preview")) return null;
  if (!new URLSearchParams(window.location.search).has("demo_une")) return null;
  return [
    { id: "00000000-0000-0000-0000-000000000001", title: "Comptable confirmé (H/F)", company_name: "Cabinet Exemple", location: "Abidjan", contract_type: "CDI", posted_at: null, fin: null },
    { id: "00000000-0000-0000-0000-000000000002", title: "Chargé de recrutement", company_name: "Entreprise Exemple", location: "San-Pédro", contract_type: "CDD", posted_at: null, fin: null },
  ];
}
