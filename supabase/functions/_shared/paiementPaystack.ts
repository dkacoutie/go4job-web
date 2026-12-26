// Un paiement confirmé par Paystack ouvre l'accès acheté, une seule fois, même quand la
// confirmation arrive après « abandonné » (26/12/2026).
//
// Le défaut corrigé : Paystack répond « abandonné » tant que rien n'est payé, parfois quelques
// secondes après l'ouverture de la page. Nos quatre fonctions n'acceptaient ensuite une
// confirmation que depuis « pending » ou « ongoing » : l'argent arrivait, l'accès restait fermé.
//
// Servi par paystack_webhook, paystack_verify, paystack_reconcile_pending, paystack_initialize et
// jobradar_payment_reminder_send. Vaut pour les Pass JobRadar et les packs CapCarrière : même
// table, et c'est la ligne d'abonnement qui ouvre le pack. Aucun prix n'est lu ni changé ici.

// deno-lint-ignore no-explicit-any
type Base = any;
type Tx = Record<string, unknown> | null | undefined;

export type Paiement = {
  id: string;
  user_id: string;
  plan_id?: string | null;
  amount_minor: number;
  currency: string;
  status: string;
  provider_payment_id?: string | null;
};

/** États d'où une confirmation reste acceptée. « cancelled », « reversed » et « refunded » n'y sont pas. */
export const CONFIRMABLES = ["pending", "ongoing", "queued", "processing", "unknown", "abandoned", "failed"];
const PAYES = ["paid", "paid_test"];

export type Lecture = { lu: true; statut: string; tx: Record<string, unknown> } | { lu: false };

/** La réponse de Paystack, jamais celle de l'appelant. */
export async function lirePaystack(reference: string, secret: string): Promise<Lecture> {
  try {
    const r = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secret}` },
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d?.status || !d?.data) return { lu: false };
    return { lu: true, statut: String(d.data.status ?? "").toLowerCase() || "unknown", tx: d.data };
  } catch {
    return { lu: false };
  }
}

export function montantPaystack(montant: number, devise: string) {
  return ["XOF", "XAF"].includes((devise || "").toUpperCase()) ? montant * 100 : montant;
}

/** L'argent reçu ne correspond pas au prix : null si tout va bien. */
export function ecart(p: Paiement, tx: Tx): "amount_mismatch" | "currency_mismatch" | null {
  const montant = typeof tx?.amount === "number" ? tx.amount : null;
  const devise = String(tx?.currency ?? "");
  if (montant !== null && montant !== montantPaystack(p.amount_minor, p.currency)) return "amount_mismatch";
  if (devise && devise.toUpperCase() !== p.currency.toUpperCase()) return "currency_mismatch";
  return null;
}

/** Ce paiement a-t-il déjà ouvert un accès ? La ligne d'abonnement passe au paiement suivant quand un
 *  Pass est prolongé : on lit donc aussi le journal, écrit dans la même transaction que l'ouverture. */
export async function dejaOuvert(admin: Base, paiementId: string): Promise<boolean> {
  const [sub, evt] = await Promise.all([
    admin.from("billing_subscriptions").select("id").eq("source_payment_id", paiementId).limit(1),
    admin.from("billing_events").select("id").in("event_type", ["pass_activated", "pass_extended"]).eq("payload->>payment_id", paiementId).limit(1),
  ]);
  if (sub.error || evt.error) throw new Error(`lecture_ouverture:${(sub.error ?? evt.error).message}`);
  return (sub.data?.length ?? 0) > 0 || (evt.data?.length ?? 0) > 0;
}

async function signaler(admin: Base, code: string, details: Record<string, unknown>) {
  const { error } = await admin.from("jobradar_health_events").insert({ level: "critical", code, details });
  if (error) console.error(`paiement: signal ${code} non noté`, error.message);
}

/** Un autre paiement réussi pour la même offre, à moins d'une durée d'offre d'écart : un accès déjà ouvert
 *  ne se rachète pas, donc la personne a payé deux fois. On le signale, l'équipe décide du remboursement. */
async function signalerDouble(admin: Base, p: Paiement, payeLe: string): Promise<boolean> {
  if (!p.plan_id) return false;
  const { data: plan } = await admin.from("billing_plans").select("code,duration_days").eq("id", p.plan_id).maybeSingle();
  if (!plan) return false;
  const ecartMax = Number(plan.duration_days) * 24 * 3600 * 1000;
  const { data: autres } = await admin.from("billing_payments").select("id,paid_at")
    .eq("user_id", p.user_id).eq("plan_id", p.plan_id).in("status", PAYES).neq("id", p.id).limit(50);
  const autre = ((autres ?? []) as { id: string; paid_at: string | null }[])
    .find((a) => a.paid_at && Math.abs(Date.parse(a.paid_at) - Date.parse(payeLe)) < ecartMax);
  if (!autre) return false;
  await signaler(admin, "paiement_en_double", { payment_id: p.id, autre_paiement: autre.id, offre: plan.code, montant: p.amount_minor, devise: p.currency });
  return true;
}

export type Resultat =
  | { etat: "ouvert"; abonnement: unknown; tardif: boolean; double: boolean }
  | { etat: "deja_ouvert" }
  | { etat: "ecart"; motif: "amount_mismatch" | "currency_mismatch" }
  | { etat: "refuse"; motif: string }
  | { etat: "ouverture_en_echec"; motif: string };

/**
 * À appeler seulement quand Paystack dit « success » (webhook signé, ou lirePaystack).
 * Sans effet la deuxième fois.
 */
export async function confirmerPaiement(
  admin: Base,
  p: Paiement,
  tx: Tx,
  o: { chemin: string; test: boolean },
): Promise<Resultat> {
  if (await dejaOuvert(admin, p.id)) return { etat: "deja_ouvert" };
  const payeLe = String(tx?.paid_at ?? "") || new Date().toISOString();
  const tardif = ["abandoned", "failed"].includes(p.status.toLowerCase());

  if (!PAYES.includes(p.status)) {
    const motif = ecart(p, tx);
    if (motif) {
      await admin.rpc("billing_apply_payment_update", {
        p_payment_id: p.id, p_status: "failed", p_failure_reason: motif, p_paid_at: null,
        p_payload_patch: { [o.chemin]: tx }, p_only_if_statuses: CONFIRMABLES,
      });
      // L'argent est arrivé, mais pas le bon montant : un humain doit regarder.
      await signaler(admin, "paiement_montant_different", { payment_id: p.id, motif, attendu: p.amount_minor, devise: p.currency });
      return { etat: "ecart", motif };
    }
    const { data: maj, error } = await admin.rpc("billing_apply_payment_update", {
      p_payment_id: p.id, p_status: o.test ? "paid_test" : "paid", p_failure_reason: null, p_paid_at: payeLe,
      p_payload_patch: { [o.chemin]: tx, confirmation_path: o.chemin, ...(tardif ? { confirme_apres: p.status } : {}), ...(o.test ? { test_mode: true } : {}) },
      p_only_if_statuses: CONFIRMABLES,
    });
    if (error) return { etat: "ouverture_en_echec", motif: error.message };
    const ligne = Array.isArray(maj) ? maj[0] : maj;
    if (!PAYES.includes(ligne?.status)) {
      await signaler(admin, "paystack_pass_activation_failed", { payment_id: p.id, error: `confirmé chez Paystack, mais ${ligne?.status ?? "état inconnu"} chez nous` });
      return { etat: "refuse", motif: String(ligne?.status ?? "inconnu") };
    }
  }

  const { data: abonnement, error: e } = await admin.rpc("activate_pass_from_payment", { p_payment_id: p.id });
  if (e) {
    await signaler(admin, "paystack_pass_activation_failed", { payment_id: p.id, error: e.message });
    return { etat: "ouverture_en_echec", motif: e.message };
  }
  if (tardif) {
    await admin.from("billing_events").insert({ user_id: p.user_id, event_type: "paiement_confirme_tard", payload: { payment_id: p.id, avant: p.status, chemin: o.chemin } });
  }
  const double = await signalerDouble(admin, p, payeLe);
  return { etat: "ouvert", abonnement, tardif, double };
}

/** Paystack ne dit pas « success » : on garde sa réponse, sans jamais effacer un paiement confirmé. */
export async function noterNonPaye(admin: Base, p: Paiement, statut: string, tx: Tx, chemin: string) {
  return await admin.rpc("billing_apply_payment_update", {
    p_payment_id: p.id, p_status: statut || "failed", p_failure_reason: statut || "payment_not_successful", p_paid_at: null,
    p_payload_patch: { [chemin]: tx }, p_only_if_statuses: CONFIRMABLES,
  });
}
