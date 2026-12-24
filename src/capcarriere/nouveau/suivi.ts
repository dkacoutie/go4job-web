// Lecture et ecriture du suivi dans le compte.
import { supabase } from "../../lib/supabaseClient";
import type { Dossier } from "./dossier.ts";
import { pourLeCompte, type Suivi } from "./suiviDonnees.ts";

const TABLE = "capcarriere_suivi";
/** Rend le suivi du compte, null s'il n'y en a pas, undefined si la lecture a echoue. */
export async function lireSuivi(): Promise<{ donnees: Suivi; maj: string } | null | undefined> {
  const { data, error } = await supabase.from(TABLE).select("donnees, maj").maybeSingle();
  return error ? undefined : ((data as { donnees: Suivi; maj: string } | null) ?? null);
}
export async function garderSuivi(user: string, d: Dossier): Promise<boolean> {
  const { error } = await supabase.from(TABLE).upsert({ user_id: user, donnees: pourLeCompte(d), maj: d.maj || new Date().toISOString() });
  return !error;
}
export async function effacerSuivi(user: string): Promise<boolean> {
  const { error } = await supabase.from(TABLE).delete().eq("user_id", user);
  return !error;
}
