// Credit d'IA : ce qui reste, estime d'apres les preparations comptees en base
// (capcarriere_usage). OpenAI ne donne pas le solde a une cle d'application.
// Sans import Deno : teste avec node --test.

/** Dernier achat. A chaque recharge : remettre la date et le solde affiche par OpenAI. */
export const CREDIT_ACHETE = { depuis: "2026-12-25", dollars: 4.9 };

/** Cout haut d'une preparation, en dollars : mesure du 24 dec. 2026, arrondi au-dessus. */
export const COUT_PAR_PREPARATION: Record<string, number> = { analyse: 0.0009, dossier: 0.005, entretien: 0.0014, retour: 0.0007 };
/** Pack utilise a fond : 20 textes, 40 seances de 5 retours et les lectures de formation. */
export const COUT_PACK = 20 * (0.005 + 0.0009) + 40 * (0.0014 + 5 * 0.0007);

export const SEUIL_ALERTE = 1.5;
/** Marge gardee pour les essais gratuits, en plus de ce qui est du aux packs vendus. */
export const MARGE_VENTE = 0.5;

export type Usage = { user_id: string; day: string; kind: string; n: number };
export type EtatCredit = { reste: number; du: number; alerte: boolean; vente: boolean };

const cout = (u: Usage) => (COUT_PAR_PREPARATION[u.kind.replace(/^essai_/, "")] ?? COUT_PAR_PREPARATION.dossier) * Math.max(0, Number(u.n) || 0);

/**
 * actifs : comptes dont le pack est ouvert. Leur pack est du en entier : on ne
 * vend un pack de plus que si le credit couvre aussi ceux deja vendus.
 */
export function etatCredit(usages: Usage[], actifs: string[], achat = CREDIT_ACHETE): EtatCredit {
  const parCompte = new Map<string, number>();
  let depense = 0;
  for (const u of usages) {
    const c = cout(u);
    if (u.day >= achat.depuis) depense += c;
    if (!u.kind.startsWith("essai_")) parCompte.set(u.user_id, (parCompte.get(u.user_id) ?? 0) + c);
  }
  const du = [...new Set(actifs)].reduce((s, id) => s + Math.max(0, COUT_PACK - (parCompte.get(id) ?? 0)), 0);
  const reste = achat.dollars - depense;
  return { reste, du, alerte: reste - du <= SEUIL_ALERTE, vente: reste - du - COUT_PACK >= MARGE_VENTE };
}
