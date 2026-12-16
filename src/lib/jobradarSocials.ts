import { WHATSAPP_CHANNEL_URL } from "./jobradarVoice";

export type Social = {
  label: string;
  href: string;
  icon: "linkedin" | "facebook" | "instagram" | "tiktok" | "whatsapp";
};

// Pages officielles de JobRadar, vérifiées le 16/12/2026 : la page Facebook
// et la chaîne WhatsApp (celle du 01 51). LinkedIn, Instagram et TikTok
// n'ont pas encore de page JobRadar : on n'affiche rien plutôt qu'un lien
// vide. Ajouter l'entrée ici dès qu'une page officielle existe (les icônes
// sont déjà prêtes dans SocialIcon).
export const JOBRADAR_SOCIALS: Social[] = [
  { label: "Facebook", href: "https://www.facebook.com/profile.php?id=61585633683227", icon: "facebook" },
  ...(WHATSAPP_CHANNEL_URL ? [{ label: "WhatsApp", href: WHATSAPP_CHANNEL_URL, icon: "whatsapp" as const }] : []),
];
