import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";

// Référentiel de tous les métiers (France Travail ROME 4.0 + ESCO fr/en),
// chargé en base (table jobradar_metiers) et rechargé chaque mois.
// La recherche ignore accents, féminin, pluriel et petites fautes de frappe.

const cache = new Map<string, { suggestions: string[]; keywords: string[] }>();

async function fetchReferentiel(text: string) {
  const key = text.trim().toLowerCase();
  const hit = cache.get(key);
  if (hit) return hit;
  const [sugg, kw] = await Promise.all([
    supabase.rpc("jobradar_metiers_suggerer", { p_q: text, p_limit: 8 }),
    supabase.rpc("jobradar_metiers_mots_cles", { p_titre: text, p_limit: 6 }),
  ]);
  const value = {
    suggestions: Array.isArray(sugg.data) ? sugg.data.map((row: { libelle: string }) => row.libelle).filter(Boolean) : [],
    keywords: Array.isArray(kw.data) ? kw.data.map((row: { mot: string }) => row.mot).filter(Boolean) : [],
  };
  if (!sugg.error && !kw.error) cache.set(key, value);
  return value;
}

/** Suggestions de métiers (autocomplétion) et mots-clés proches pour un intitulé saisi. */
export function useMetierReferentiel(text: string, delayMs = 250) {
  const [state, setState] = useState<{ suggestions: string[]; keywords: string[] }>({ suggestions: [], keywords: [] });

  useEffect(() => {
    const value = text.trim();
    if (value.length < 2) {
      setState({ suggestions: [], keywords: [] });
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      fetchReferentiel(value)
        .then((res) => {
          if (!cancelled) setState(res);
        })
        .catch(() => {
          if (!cancelled) setState({ suggestions: [], keywords: [] });
        });
    }, delayMs);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [text, delayMs]);

  return state;
}
