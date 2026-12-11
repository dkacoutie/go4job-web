// Choix du prochain message du parcours Ama pour un inscrit.
// Fonction pure : elle ne lit ni n'écrit rien, elle décide seulement.
// Les données viennent de public.jobradar_parcours_candidats().

import { MESSAGES, type ParcoursKey } from "./messages.ts";

export type Candidat = {
  user_id: string;
  email: string;
  email_normalized: string;
  created_at: string;
  last_sign_in_at: string | null;
  full_name: string | null;
  poste: string | null;
  has_alert: boolean;
  has_cv: boolean;
  telegram_chat_id: string | null;
  telegram_on: boolean;
  ready_total: number;
  ready_free_week: number;
  last_ready_id: string | null;
  last_ready_at: string | null;
  last_ready_title: string | null;
  last_ready_company: string | null;
  last_ready_status: string | null;
  first_free_ready_at: string | null;
  pass_active: boolean;
  pass_ends_at: string | null;
  last_pass_ended_at: string | null;
  ever_paid: boolean;
  pending_payment_at: string | null;
  pending_payment_amount: number | null;
  pending_payment_currency: string | null;
  blocked: boolean;
  sent_keys: string[] | null;
  last_ama_at: string | null;
  ama_30d: number;
  digest_12h: boolean;
  /** A reçu au moins un e-mail d'offres du matin ces 7 derniers jours. */
  digest_7j: boolean;
  country_code: string | null;
};

export type ParcoursReglages = {
  /** Interrupteur général. Absent ou false : aucun envoi réel. */
  enabled: boolean;
  /** La bienvenue d'Ama remplace l'e-mail de bienvenue actuel. */
  bienvenue: boolean;
  /** Messages aux anciens inscrits ("JobRadar a changé"). À ouvrir après la mise en ligne du nouveau site. */
  retour_anciens: boolean;
  /** Plafond d'e-mails Ama par jour, tous inscrits confondus. */
  plafond_jour: number;
  /** Plafond par passage. */
  plafond_passage: number;
  /** Maximum de messages Ama par inscrit sur 30 jours (hors bienvenue). */
  max_30j: number;
  /** Envoyer aussi sur Telegram quand l'inscrit l'a relié. */
  telegram: boolean;
  /** E-mail hebdomadaire d'offres choisies pour chaque inscrit. */
  hebdo: boolean;
  /** Si rempli, seuls ces messages peuvent partir (ex. ["ama_hebdo"]). */
  seulement?: string[] | null;
};

export const REGLAGES_PAR_DEFAUT: ParcoursReglages = {
  enabled: false,
  bienvenue: false,
  retour_anciens: false,
  plafond_jour: 40,
  plafond_passage: 20,
  max_30j: 4,
  telegram: true,
  hebdo: false,
};

export type Decision = {
  key: ParcoursKey;
  /** Clé enregistrée dans email_logs (unique par adresse). */
  emailKey: string;
  raison: string;
};

const H = 3600 * 1000;
const J = 24 * H;

function age(now: number, iso: string | null | undefined) {
  if (!iso) return Infinity;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? now - t : Infinity;
}

function lundiAbidjan(now: number) {
  // Abidjan = UTC+0 toute l'année.
  const d = new Date(now);
  const jour = (d.getUTCDay() + 6) % 7; // 0 = lundi
  const lundi = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - jour));
  return lundi.toISOString().slice(0, 10);
}

export function semaine(now: number) {
  return lundiAbidjan(now);
}

/** Jour d'envoi de l'e-mail hebdomadaire (0 = lundi ... 4 = vendredi), stable pour chaque inscrit. */
export function jourHebdo(userId: string) {
  let h = 0;
  for (const ch of userId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % 5;
}

/** Messages qui ne comptent pas dans la limite mensuelle (mais gardent l'écart de 20 h). */
const HORS_LIMITE_MENSUELLE = new Set<ParcoursKey>(["ama_hebdo"]);

export function choisir(c: Candidat, now: number, r: ParcoursReglages): Decision | null {
  if (c.blocked) return null;
  const sent = new Set(c.sent_keys ?? []);
  const deja = (k: string) => sent.has(k);
  const inscrit = age(now, c.created_at);
  const derniereVisite = age(now, c.last_sign_in_at);

  const candidats: Decision[] = [];
  const add = (key: ParcoursKey, emailKey: string, raison: string) => {
    if (r.seulement?.length && !r.seulement.includes(key)) return;
    if (!deja(emailKey)) candidats.push({ key, emailKey, raison });
  };

  // 1. Bienvenue (seulement si elle remplace l'e-mail actuel).
  if (r.bienvenue && inscrit < 2 * J) add("ama_bienvenue", "ama_bienvenue", "inscrit depuis moins de 2 jours");

  // 2. Fin de pass et pass terminé.
  if (c.pass_active && c.pass_ends_at) {
    const reste = -age(now, c.pass_ends_at);
    if (reste > 0 && reste <= 2.5 * J) {
      add("ama_pass_fin_j2", `ama_pass_fin_j2:${c.pass_ends_at.slice(0, 10)}`, "pass qui se termine dans 2 jours");
    }
  }
  if (!c.pass_active && c.last_pass_ended_at && age(now, c.last_pass_ended_at) <= 3 * J) {
    add("ama_pass_termine", `ama_pass_termine:${c.last_pass_ended_at.slice(0, 10)}`, "pass terminé ces 3 derniers jours");
  }

  // 3. Relance du recruteur, 7 jours après une candidature prête.
  if (c.last_ready_id && c.last_ready_at) {
    const a = age(now, c.last_ready_at);
    const close = ["closed", "close", "rejected", "accepted", "hired", "archived"].includes((c.last_ready_status ?? "").toLowerCase());
    if (!close && a >= 7 * J && a < 10 * J) {
      add("ama_relance_j7", `ama_relance_j7:${c.last_ready_id}`, "candidature préparée il y a 7 jours");
    }
  }

  // 4. Candidature offerte utilisée : proposer le pass.
  if (!c.pass_active && c.ready_free_week >= 1 && c.first_free_ready_at && age(now, c.first_free_ready_at) <= 2 * J) {
    add("ama_offerte_utilisee", `ama_offerte_utilisee:${semaine(now)}`, "candidature offerte de la semaine utilisée");
  }

  // 5. Début de compte : alerte, CV, Telegram, première candidature.
  if (inscrit < 30 * J) {
    if (!c.has_alert && inscrit >= 1 * J) add("ama_alerte_j1", "ama_alerte_j1", "pas d'alerte après 1 jour");
    if (!c.has_cv && inscrit >= 3 * J) add("ama_cv_j3", "ama_cv_j3", "pas de CV après 3 jours");
    if (c.has_alert && !c.telegram_chat_id && inscrit >= 4 * J) add("ama_telegram_j4", "ama_telegram_j4", "alerte active, Telegram pas relié");
    if (c.has_cv && c.ready_total === 0 && inscrit >= 5 * J) add("ama_candidature_j5", "ama_candidature_j5", "CV en place, aucune candidature préparée");
    if (!c.has_alert && !c.has_cv && inscrit >= 12 * J) add("ama_dernier_mot_j12", "ama_dernier_mot_j12", "ni alerte ni CV après 12 jours");
  }

  // 6. Candidature offerte revenue (lundi ou mardi), pour qui s'en est déjà servi.
  const jour = new Date(now).getUTCDay();
  if (
    (jour === 1 || jour === 2) && !c.pass_active && c.has_cv && c.ready_total >= 1 && c.ready_free_week === 0 &&
    age(now, c.last_ready_at) < 45 * J && derniereVisite < 60 * J
  ) {
    add("ama_gratuite_revenue", `ama_gratuite_revenue:${semaine(now)}`, "nouvelle semaine, candidature offerte disponible");
  }

  // 7. Anciens inscrits : JobRadar a changé, puis un dernier mot 14 jours après.
  if (r.retour_anciens && inscrit >= 30 * J) {
    // Tout inscrit de plus de 30 jours apprend que les offres sont gratuites (accord du 11/12/2026).
    add("ama_jobradar_a_change", "ama_jobradar_a_change", "ancien inscrit, nouveau site");
    const envoiChange = sent.has("ama_jobradar_a_change");
    if (envoiChange && !c.has_alert && derniereVisite > 14 * J) {
      // L'écart de 14 jours est vérifié par last_ama_at plus bas (pas d'autre message Ama entre-temps).
      if (age(now, c.last_ama_at) >= 14 * J) add("ama_retour_j14", "ama_retour_j14", "pas d'alerte 14 jours après le message de retour");
    }
  }

  // 8. Offres de la semaine, du lundi au vendredi, à partir du jour propre à chaque inscrit.
  //    Seulement pour qui montre un signe de vie (alerte, CV, poste, ou visite récente),
  //    et jamais avant le message de retour pour un ancien inscrit concerné.
  const jourSemaine = (jour + 6) % 7; // 0 = lundi
  const vivant = c.has_alert || c.has_cv || !!c.poste || derniereVisite < 60 * J;
  const attendRetour = r.retour_anciens && inscrit >= 30 * J && !sent.has("ama_jobradar_a_change");
  if (r.hebdo && vivant && !attendRetour && inscrit >= 2 * J && jourSemaine <= 4 && jourSemaine >= jourHebdo(c.user_id)) {
    add("ama_hebdo", `ama_hebdo:${semaine(now)}`, "offres de la semaine");
  }

  // Limites de fréquence (la bienvenue et le paiement passent toujours).
  // Le premier message qui les respecte est retenu.
  for (const choix of candidats) {
    if (MESSAGES[choix.key].service) return choix;
    if (age(now, c.last_ama_at) < 20 * H) return null;
    if (HORS_LIMITE_MENSUELLE.has(choix.key)) return choix; // l'e-mail du matin donne la version courte
    if (c.ama_30d >= r.max_30j) continue;
    if (c.digest_12h) continue;
    return choix;
  }
  return null;
}
