// Alerte de panne envoyée à l'équipe (jamais aux inscrits), une fois par jour au plus.
//
// Avant le 26/12/2026, la fonction SQL jobradar_monitor_alert_email passait par send_email, qui refusait
// l'appel (401), et le journal notait « envoyé » sans lire la réponse. Ici, l'envoi se fait directement et
// le journal porte la vraie réponse du service d'e-mail. send_email n'est pas touchée : le rappel de
// paiement, qui passe par elle, ne repart donc pas.

export type Signal = { code: string; level: string; details?: Record<string, unknown> | null };
export type AlertePrete = { subject: string; html: string; text: string; codes: string[] };

export const CODE_ENVOYEE = "alerte_technique_envoyee";
export const CODE_REFUSEE = "alerte_technique_refusee";
/** Une panne déjà signalée n'est redite qu'après ce délai, sauf si elle est grave. */
export const JOURS_AVANT_RAPPEL = 7;
const NOS_CODES = new Set([CODE_ENVOYEE, CODE_REFUSEE, "alert_email_sent"]);

const PHRASES: Record<string, (n: number) => string> = {
  source_no_ingest_24h: (n) => `${n} source${n > 1 ? "s" : ""} d'offres sans nouveau passage depuis 24 heures`,
  source_zero_fetch_5: (n) => `${n} source${n > 1 ? "s" : ""} d'offres qui ne rapporte${n > 1 ? "nt" : ""} plus rien`,
  source_coverage_low: () => "Trop peu de sources d'offres ont été lues en 24 heures",
  ingest_rotation_starving: () => "La lecture des sources d'offres prend du retard",
  enrich_zero_24h: () => "Aucune fiche d'offre complétée automatiquement depuis 24 heures",
  job_alert_digest_starving: () => "Des inscrits attendent leur alerte du matin",
  paiement_en_double: (n) => `${n} client${n > 1 ? "s ont" : " a"} payé deux fois la même offre : remboursement à décider`,
  paiement_montant_different: (n) => `${n} paiement${n > 1 ? "s" : ""} reçu${n > 1 ? "s" : ""} avec un montant différent du prix`,
  paystack_pass_activation_failed: (n) => `${n} paiement${n > 1 ? "s" : ""} reçu${n > 1 ? "s" : ""} sans ouverture de l'accès`,
  nettoyage_retenu: (n) => `Nettoyage des offres arrêté pour ${n} source${n > 1 ? "s" : ""} : bien plus d'offres à fermer que prévu, rien n'a été fermé`,
  nettoyage_lecture_suspendue: (n) => `Lecture des dates limites suspendue pour ${n} source${n > 1 ? "s" : ""} : trop de nouvelles offres déjà passées`,
  emails_refuses: (n) => `${n} e-mail${n > 1 ? "s" : ""} refusé${n > 1 ? "s" : ""} par le service d'envoi en 24 heures`,
};

function echapper(t: string) {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** null : rien à dire aujourd'hui (aucun signal, ou seulement des pannes déjà signalées). */
export function preparerAlerte(signaux: Signal[], dejaDits: Iterable<string>, refuses: number): AlertePrete | null {
  const groupes = new Map<string, { grave: boolean; sujets: Set<string>; fois: number }>();
  for (const s of signaux) {
    if (NOS_CODES.has(s.code) || !["warning", "critical"].includes(s.level)) continue;
    const g = groupes.get(s.code) ?? { grave: false, sujets: new Set<string>(), fois: 0 };
    g.grave ||= s.level === "critical";
    g.fois += 1;
    if (typeof s.details?.code === "string") g.sujets.add(s.details.code);
    groupes.set(s.code, g);
  }
  if (refuses > 0) groupes.set("emails_refuses", { grave: true, sujets: new Set(), fois: refuses });
  const dits = new Set(dejaDits);
  if (![...groupes].some(([code, g]) => g.grave || !dits.has(code))) return null;

  const lignes = [...groupes]
    .sort((a, b) => Number(b[1].grave) - Number(a[1].grave))
    .map(([code, g]) => {
      const phrase = PHRASES[code]?.(g.sujets.size || g.fois) ?? `Signal « ${code} » vu ${g.fois} fois`;
      return `${g.grave ? "À traiter vite : " : ""}${phrase}.`;
    });
  const grave = [...groupes.values()].some((g) => g.grave);
  const intro = "Le contrôle automatique de JobRadar a relevé ceci depuis 24 heures :";
  const fin = `Le contrôle qualité les traite, tu n'as rien à faire. La même panne n'est redite qu'après ${JOURS_AVANT_RAPPEL} jours, sauf si elle est grave.`;
  return {
    subject: grave ? "JobRadar : une panne à traiter vite" : "JobRadar : point technique du jour",
    text: [intro, "", ...lignes.map((l) => `- ${l}`), "", fin].join("\n"),
    html: `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#111;max-width:520px;margin:0 auto">` +
      `<p style="font-weight:700;font-size:18px;margin:0 0 12px">JobRadar</p><p>${intro}</p><ul style="padding-left:20px">` +
      lignes.map((l) => `<li style="margin-bottom:6px">${echapper(l)}</li>`).join("") +
      `</ul><p style="color:#555">${fin}</p></div>`,
    codes: [...groupes.keys()],
  };
}
