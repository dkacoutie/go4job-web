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
  /** Ancien inscrit de la liste validée le 13/12/2026 (ligne « requested » de jobradar_annonce_ama_envois). */
  whatsapp_liste?: boolean;
  /** WhatsApp déjà activé, annonce déjà traitée, ou e-mails coupés dans le profil. */
  whatsapp_exclu?: boolean;
  /** WhatsApp relié, pas de STOP, plus écrit à Ama depuis 48 h, aucune offre reçue par WhatsApp, 8 h-19 h chez lui. */
  whatsapp_a_reprendre?: boolean;
  /** Reprise WhatsApp due (Ama a des offres pour lui) mais pas encore partie : aucun autre e-mail d'Ama avant elle,
   *  pour qu'elle ne soit ni bloquée par l'écart de 20 h ni doublée par un autre e-mail le même jour. */
  whatsapp_reprise_attendue?: boolean;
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
  /** Service d'envoi des e-mails Ama : "resend" (par défaut) ou "brevo" une fois Brevo configuré. */
  fournisseur?: "resend" | "brevo";
  /** Si rempli, seuls ces messages peuvent partir (ex. ["ama_hebdo"]). */
  seulement?: string[] | null;
  /** Places du plafond du jour gardées pour les messages prioritaires (service, rappels datés, reprise). 5 par défaut. */
  reserve_prioritaire?: number;
  /** Reprise WhatsApp : aucun envoi avant cet instant (ISO), choisi par Dieudonné. */
  reprise_des?: string | null;
  /** Annonce d'Ama sur WhatsApp : e-mails par jour, à part de plafond_jour. Absent ou 0 : aucun envoi. */
  plafond_whatsapp?: number;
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

/** Clé d'email_logs de l'annonce WhatsApp. Volontairement sans le préfixe « ama_ » : l'annonce part par Brevo et a son
 *  propre plafond, elle ne doit compter ni dans plafond_jour ni dans le quota Resend (private.email_envois_autres). */
export const CLE_ANNONCE_WHATSAPP = "annonce_ama_whatsapp";

/** Messages qui ne comptent pas dans la limite mensuelle (mais gardent l'écart de 20 h). */
const HORS_LIMITE_MENSUELLE = new Set<ParcoursKey>(["ama_hebdo"]);

/** Rappels datés de fin de Pass : ils passent avant l'e-mail du matin et la limite mensuelle, sinon la date est manquée.
 *  L'écart de 20 h entre deux messages d'Ama reste respecté. */
const RAPPELS_DATES = new Set<ParcoursKey>(["ama_pass_fin_j2", "ama_pass_termine"]);

/** Ordre de passage quand le plafond du jour est serré : rappels datés d'abord, offres de la semaine en dernier. */
export function priorite(key: ParcoursKey): number {
  if (MESSAGES[key].service) return 0;
  if (RAPPELS_DATES.has(key)) return 1;
  if (key === "ama_hebdo") return 9;
  if (key === "ama_whatsapp") return 10;
  if (key === "ama_whatsapp_reprise") return 4;
  return 5;
}

export function choisir(c: Candidat, now: number, r: ParcoursReglages): Decision | null {
  if (c.blocked) return null;
  const sent = new Set(c.sent_keys ?? []);
  const deja = (k: string) => sent.has(k);
  const inscrit = age(now, c.created_at);
  const derniereVisite = age(now, c.last_sign_in_at);

  const candidats: Decision[] = [];
  const add = (key: ParcoursKey, emailKey: string, raison: string) => {
    if (r.seulement?.length && !r.seulement.includes(key)) return;
    if (c.whatsapp_reprise_attendue && key !== "ama_whatsapp_reprise" && !MESSAGES[key].service && !RAPPELS_DATES.has(key)) return;
    if (!deja(emailKey)) candidats.push({ key, emailKey, raison });
  };

  // 1. Bienvenue (seulement si elle remplace l'e-mail actuel).
  if (r.bienvenue && inscrit < 2 * J) add("ama_bienvenue", "ama_bienvenue", "inscrit depuis moins de 2 jours");

  // 2. Fin de pass et pass terminé (rappels validés le 19/12/2026).
  if (c.pass_active && c.pass_ends_at) {
    const reste = -age(now, c.pass_ends_at);
    if (reste > 0 && reste <= 2.5 * J) {
      add("ama_pass_fin_j2", `ama_pass_fin_j2:${c.pass_ends_at.slice(0, 10)}`, "pass qui se termine dans 2 jours");
    }
  }
  // Pass terminé depuis 3 jours (jusqu'à 7 jours pour rattraper un passage manqué), sans nouvel achat.
  if (!c.pass_active && c.last_pass_ended_at) {
    const depuis = age(now, c.last_pass_ended_at);
    if (depuis >= 3 * J && depuis < 7 * J) {
      add("ama_pass_termine", `ama_pass_termine:${c.last_pass_ended_at.slice(0, 10)}`, "pass terminé depuis 3 jours, pas de nouvel achat");
    }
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
    if (!c.has_alert && inscrit >= 2 * J) add("ama_alerte_j1", "ama_alerte_j1", "pas d'alerte après 48 h");
    if (!c.has_cv && inscrit >= 3 * J) add("ama_cv_j3", "ama_cv_j3", "pas de CV après 3 jours");
    if (c.has_alert && !c.telegram_chat_id && inscrit >= 4 * J) add("ama_telegram_j4", "ama_telegram_j4", "alerte active, Telegram pas relié");
    if (c.has_cv && c.ready_total === 0 && inscrit >= 5 * J) add("ama_candidature_j5", "ama_candidature_j5", "CV en place, aucune candidature préparée");
    if (!c.has_alert && !c.has_cv && inscrit >= 12 * J) add("ama_dernier_mot_j12", "ama_dernier_mot_j12", "ni alerte ni CV après 12 jours");
  }

  // 5 ter. Compte plus ancien, toujours sans alerte, alors que son métier est connu : même rappel validé, une seule fois.
  //        La page « Mes alertes » lui présente son alerte déjà remplie (25/12/2026).
  if (inscrit >= 30 * J && !c.has_alert && c.poste) {
    add("ama_alerte_j1", "ama_alerte_j1", "compte ancien sans alerte, métier connu");
  }

  // 5 bis. Inactif depuis 21 jours (rappel validé le 19/12/2026) : ni connexion depuis 21 jours, ni offre reçue
  //        le matin depuis 7 jours. Fenêtre de 21 à 35 jours : un rappel au bon moment, jamais une relance de
  //        vieux comptes endormis. Un seul envoi par période d'inactivité.
  //        L'activité prend la dernière connexion ou la dernière candidature préparée, la plus récente des deux.
  const inactivite = Math.min(derniereVisite, age(now, c.last_ready_at));
  if (inscrit >= 21 * J && inactivite >= 21 * J && inactivite < 35 * J && !c.digest_7j && c.last_sign_in_at) {
    add("ama_inactif_j21", `ama_inactif_j21:${c.last_sign_in_at.slice(0, 10)}`, "aucune visite depuis 21 jours");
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

  // 9. Ama sur WhatsApp, une seule fois par personne :
  //    - tout nouvel inscrit, à partir de son 4e jour (scénario permanent, demande de Dieudonné du 24/12/2026) ;
  //    - les anciens inscrits de la liste, par lots.
  //    Au moins deux jours après le dernier e-mail d'Ama, et après l'e-mail de la semaine s'il est dû.
  const nouvelInscrit = inscrit >= 4 * J && inscrit < 30 * J;
  if ((r.plafond_whatsapp ?? 0) > 0 && !c.whatsapp_exclu && (nouvelInscrit || c.whatsapp_liste) && age(now, c.last_ama_at) >= 44 * H) {
    add("ama_whatsapp", CLE_ANNONCE_WHATSAPP, nouvelInscrit ? "nouvel inscrit, 4e jour" : "ancien inscrit, annonce WhatsApp");
  }

  // 10. Reprise WhatsApp, une seule fois : relié, n'écrit plus à Ama, n'a jamais reçu d'offre par WhatsApp.
  //     Ne part que si « ama_whatsapp_reprise » figure dans reglages.seulement (éteint tant que Dieudonné n'a pas dit oui).
  if (c.whatsapp_a_reprendre && r.seulement?.includes("ama_whatsapp_reprise")) add("ama_whatsapp_reprise", "ama_whatsapp_reprise", "WhatsApp relié, aucune offre reçue, plus de message depuis 48 h");

  // Limites de fréquence (la bienvenue et le paiement passent toujours).
  // Le premier message qui les respecte est retenu.
  for (const choix of candidats) {
    if (MESSAGES[choix.key].service) return choix;
    if (age(now, c.last_ama_at) < 20 * H) return null;
    if (RAPPELS_DATES.has(choix.key)) return choix;
    if (HORS_LIMITE_MENSUELLE.has(choix.key)) return choix; // l'e-mail du matin donne la version courte
    if (c.ama_30d >= r.max_30j) continue;
    // L'annonce WhatsApp part une seule fois : elle atteint aussi ceux qui reçoivent leurs offres chaque matin.
    if (c.digest_12h && choix.key !== "ama_whatsapp" && choix.key !== "ama_whatsapp_reprise") continue;
    return choix;
  }
  return null;
}

/** Même règle que l'envoi réel : qui passerait sous le plafond du jour, si chaque envoi réussit (pour le mode plan). */
export function sousPlafond(keys: ParcoursKey[], dejaEnvoyes: number, r: ParcoursReglages, maxPassage: number): boolean[] {
  const reserve = Math.max(0, Math.min(r.reserve_prioritaire ?? 5, r.plafond_jour));
  let jour = dejaEnvoyes;
  let passage = 0;
  return keys.map((k) => {
    const ok = passage < maxPassage && jour < (priorite(k) <= 4 ? r.plafond_jour : r.plafond_jour - reserve);
    if (ok) { jour++; passage++; }
    return ok;
  });
}
