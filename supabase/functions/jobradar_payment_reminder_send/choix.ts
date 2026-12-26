// Qui reçoit le rappel de paiement, sans réseau ni base : testable seul (choix.test.ts).

export type PaiementLu = {
  id: string;
  user_id: string;
  amount_minor: number;
  currency: string | null;
  status: string;
  failure_reason: string | null;
  created_at: string;
  code: string;
  jours: number;
  plan_id?: string | null;
  provider_payment_id?: string | null;
};

const NON_ABOUTIS = ["abandoned", "failed"];
const JOUR = 24 * 3600 * 1000;

/** La dernière tentative de chaque personne, si c'est un Pass JobRadar que Paystack dit non payé. */
export function choisirRappels(lignes: PaiementLu[], maintenant: number): PaiementLu[] {
  const derniere = new Map<string, PaiementLu>();
  for (const p of lignes) {
    const vue = derniere.get(p.user_id);
    if (!vue || Date.parse(p.created_at) > Date.parse(vue.created_at)) derniere.set(p.user_id, p);
  }
  // Un paiement réussi ou encore en attente, même plus ancien, arrête tout : l'argent est peut-être là.
  const enCours = new Set(lignes.filter((p) => !NON_ABOUTIS.includes(p.status.toLowerCase())).map((p) => p.user_id));
  return [...derniere.values()].filter((p) =>
    NON_ABOUTIS.includes(p.status.toLowerCase()) &&
    !enCours.has(p.user_id) &&
    p.code.startsWith("pass_") &&
    // Montant ou devise différents : l'argent est arrivé, c'est un cas pour l'équipe.
    !/mismatch/i.test(p.failure_reason ?? "") &&
    maintenant - Date.parse(p.created_at) < JOUR &&
    // Paystack dit « abandonné » dès l'ouverture : on laisse d'abord le temps de payer.
    maintenant - Date.parse(p.created_at) > 45 * 60 * 1000
  );
}

const SANS_CENTIMES = ["XOF", "XAF"];

export function contextePaiement(p: PaiementLu) {
  const devise = (p.currency ?? "").toUpperCase();
  const entier = SANS_CENTIMES.includes(devise);
  const nombre = entier
    ? String(p.amount_minor).replace(/\B(?=(\d{3})+$)/g, "\u00a0")
    : (p.amount_minor / 100).toFixed(2).replace(".", ",");
  const jour = new Date(p.created_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });
  return {
    montant: devise ? `${nombre}\u00a0${entier ? "FCFA" : devise}` : null,
    passNom: `Pass ${p.jours} jours`,
    passCode: p.code,
    passDate: `du ${jour.replace(/^1 /, "1er ")}`,
  };
}
