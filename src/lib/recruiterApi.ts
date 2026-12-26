// Appels à la fonction edge jobradar_recruteur (espace recruteur).
// La session recruteur est un jeton gardé dans le navigateur, séparé du
// compte candidat : un recruteur n'a pas besoin de mot de passe.

const URL_BASE = (import.meta.env.VITE_SUPABASE_URL ?? "").trim();
const ANON = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? "").trim();
const TOKEN_KEY = "jobradar.recruteur.token";

export type RecruteurCompte = {
  id: string;
  email: string;
  structure: string | null;
  contact_nom: string | null;
  telephone: string | null;
  statut: string;
};

export type OffreChamps = {
  titre: string;
  entreprise: string;
  ville: string;
  modalite: string;
  contrat: string;
  presentation: string;
  objectif: string;
  missions: string;
  profil: string;
  date_limite: string;
  candidature_email: string;
  candidature_url: string;
  candidature_consignes: string;
  candidature_objet: string;
};

export type RecruteurOffre = Partial<Record<keyof OffreChamps, string | null>> & {
  id: string;
  statut: "brouillon" | "refusee" | "publiee" | "publiee_essai" | "fermee";
  vues?: number;
  job_id?: string | null;
  refus_raisons?: string[] | null;
  texte_source?: string | null;
  created_at?: string;
  published_at?: string | null;
};

export type QuotaIa = {
  offres_ce_mois: number;
  offres_par_mois: number;
  essais_aujourdhui: number;
  essais_par_jour: number;
};

export type QuestionAma = { champ: "contrat" | "ville" | "modalite" | "experience" | "date_limite" | "candidature"; libelle: string; question: string };

export type RedactionResponse = {
  offre: RecruteurOffre;
  suggestions?: { missions: string[]; profil: string[] };
  questions?: QuestionAma[];
  references?: number;
  manque?: string[];
  quota: QuotaIa;
};

export type ALaUne = { offre_id: string; statut: string; debut: string | null; fin: string | null; formule: string };

export type MoiResponse = {
  compte: RecruteurCompte;
  offres: RecruteurOffre[];
  a_la_une: ALaUne[];
  reglages: { publication_ouverte: boolean; paiement_a_la_une: boolean };
  prix: { une: number; pack5: number };
  quota: QuotaIa;
};

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; error: string; data?: Record<string, unknown> };

export function getRecruiterToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setRecruiterToken(token: string | null) {
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* navigation privée : la session dure le temps de la page */
  }
}

export async function recruiterCall<T>(action: string, payload: Record<string, unknown> = {}): Promise<ApiResult<T>> {
  const token = getRecruiterToken();
  try {
    const res = await fetch(`${URL_BASE}/functions/v1/jobradar_recruteur`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: ANON, Authorization: `Bearer ${ANON}` },
      body: JSON.stringify({ action, token, ...payload }),
    });
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      if (res.status === 401) setRecruiterToken(null);
      return { ok: false, status: res.status, error: String(body.error ?? "ERREUR"), data: body };
    }
    return { ok: true, data: body as T };
  } catch {
    return { ok: false, status: 0, error: "RESEAU" };
  }
}

const MESSAGES: Record<string, string> = {
  OFFRE_EN_VERIFICATION: "Votre offre est encore en vérification. Vous pourrez la mettre à la une dès qu'elle sera publiée.",
  PAIEMENT_INDISPONIBLE: "Le paiement en ligne ne répond pas pour le moment. Réessayez dans quelques minutes.",
  PAIEMENT_INTROUVABLE: "Ce paiement est introuvable. Si vous avez été débité, écrivez-nous, nous réglons ça.",
  ACTIVATION_ECHOUEE: "Votre paiement est reçu, la mise à la une se fait dans quelques minutes.",
  EMAIL_INVALIDE: "Cette adresse e-mail ne semble pas valide.",
  TROP_DE_CODES: "Trop de codes demandés. Réessayez dans une heure.",
  COMPTE_BLOQUE: "Ce compte recruteur est bloqué. Écrivez-nous depuis la page Contact.",
  ENVOI_IMPOSSIBLE: "Le code n'a pas pu partir. Réessayez dans quelques minutes.",
  CODE_INVALIDE: "Ce code n'est pas le bon. Vérifiez le dernier e-mail reçu.",
  CODE_EXPIRE: "Ce code a expiré. Demandez un nouveau code.",
  SESSION_EXPIREE: "Votre session a expiré. Reconnectez-vous avec un nouveau code.",
  SESSION_REQUISE: "Connectez-vous pour continuer.",
  TEXTE_TROP_COURT: "Collez un peu plus de texte : au moins quelques lignes sur le poste.",
  LIMITE_JOUR: "Vous avez utilisé vos 5 essais de rédaction d'aujourd'hui. Vous pouvez remplir l'offre vous-même ou revenir demain.",
  LIMITE_MOIS: "Vous avez utilisé vos 3 offres rédigées par Ama ce mois-ci. La publication reste gratuite si vous remplissez l'offre vous-même.",
  IA_INDISPONIBLE: "Ama ne répond pas pour l'instant. Réessayez dans une minute, ou remplissez l'offre vous-même.",
  DEJA_PUBLIEE: "Cette offre est déjà publiée.",
  OFFRE_INTROUVABLE: "Offre introuvable.",
  PUBLICATION_IMPOSSIBLE: "La publication n'a pas abouti. Réessayez dans un instant.",
  RESEAU: "Pas de connexion. Vérifiez votre accès à internet.",
};

export function recruiterErrorText(code: string): string {
  return MESSAGES[code] ?? "Ça n'a pas marché cette fois. Réessayez dans une minute.";
}
