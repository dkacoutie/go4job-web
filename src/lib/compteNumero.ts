import type { User } from "@supabase/supabase-js";
import { supabase } from "./supabaseClient";
import { indicatifDe } from "./telephone";

// Compte ouvert avec un numéro (28/12/2026) : pas d'adresse e-mail, WhatsApp est son canal.

/** Numéro d'Ama sur WhatsApp (envois de Silqua Labs), tel que WhatsApp l'enregistre. */
const AMA_WHATSAPP = "22595322239";
/** Le même, comme on le compose : dix chiffres depuis 2021, WhatsApp garde l'ancienne écriture. */
export const AMA_A_COMPOSER = "+225 05 95 32 22 39";

export function sansEmail(user: User | null | undefined): boolean {
  return Boolean(user && !user.email && user.phone);
}

/** « par e-mail » ou « sur WhatsApp », selon le compte. Sans compte : par e-mail. */
export function canalOffres(user: User | null | undefined): string {
  return sansEmail(user) ? "sur WhatsApp" : "par e-mail";
}

/** WhatsApp ouvert sur Ama avec la demande déjà écrite : elle répond avec un lien, au numéro du compte seulement. */
export const LIEN_MOT_DE_PASSE_WHATSAPP =
  `https://wa.me/${AMA_WHATSAPP}?text=${encodeURIComponent("Bonjour Ama, je veux un nouveau mot de passe JobRadar.")}`;

/** Le numéro sert aussi de téléphone dans les candidatures : la personne le change dans son profil si elle veut. */
export async function garderTelephoneDuProfil(userId: string, pays: string, numero: string) {
  const telephone = numero.replace(/^\+/, "").slice(indicatifDe(pays).length);
  await supabase.from("profiles").upsert({ user_id: userId, phone: telephone }, { onConflict: "user_id" }).then(
    () => undefined,
    () => undefined
  );
}

export type AjoutEmail = "ok" | "adresse" | "deja_prise" | "attendre" | "panne";

/**
 * Adresse e-mail ajoutée à un compte ouvert avec un numéro. Elle ne compte qu'une fois le lien reçu touché : personne ne
 * prend l'adresse d'un autre, et une faute de frappe ne coupe pas l'accès. Ensuite, les offres du matin partent par e-mail.
 */
export async function ajouterEmail(saisie: string, retour = "/jobradar/feed"): Promise<AjoutEmail> {
  const email = saisie.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return "adresse";
  const { error } = await supabase.auth.updateUser({ email }, { emailRedirectTo: `${window.location.origin}${retour}` });
  if (error) {
    if (error.code === "email_exists") return "deja_prise";
    if (error.status === 429) return "attendre";
    if (error.code === "email_address_invalid" || error.code === "validation_failed") return "adresse";
    return "panne";
  }
  return "ok";
}

export const TEXTE_AJOUT_EMAIL: Record<Exclude<AjoutEmail, "ok">, string> = {
  adresse: "Il manque quelque chose dans cette adresse. Vérifie-la.",
  deja_prise: "Cette adresse a déjà un compte JobRadar. Déconnecte-toi, puis connecte-toi avec elle.",
  attendre: "Je ne peux pas envoyer d'e-mail tout de suite. Réessaie dans une heure, ou choisis WhatsApp.",
  panne: "Ça n'a pas marché cette fois. Réessaie dans une minute.",
};
