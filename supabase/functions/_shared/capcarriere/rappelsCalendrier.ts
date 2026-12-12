// Rappels des dates limites du calendrier CapCarriere dans l'alerte e-mail
// JobRadar deja envoyee : aucun e-mail en plus sur le quota Resend.
//
// Seules les dates certaines (annee ecrite sur la page officielle) des
// 14 prochains jours sont rappelees ; le lien mene a la page officielle.
// Fichier sans import Deno : il sert aussi aux tests sous Node.

export type CcRappel = { intitule: string; organisme: string; dateLimite: string; jours: number; lien: string };

const FORMAT = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });

export function rappelsAVenir(
  lignes: { intitule: string; organisme: string; date_limite: string | null; date_habituelle: boolean; lien: string }[],
  aujourdhui: string,
  horizon = 14,
  max = 3,
): CcRappel[] {
  const t0 = Date.parse(`${aujourdhui}T00:00:00Z`);
  return lignes
    .filter((l) => l.date_limite && !l.date_habituelle && /^https:\/\//.test(l.lien))
    .map((l) => ({
      intitule: l.intitule,
      organisme: l.organisme,
      dateLimite: l.date_limite as string,
      jours: Math.round((Date.parse(`${l.date_limite}T00:00:00Z`) - t0) / 86_400_000),
      lien: l.lien,
    }))
    .filter((r) => r.jours >= 0 && r.jours <= horizon)
    .sort((a, b) => a.jours - b.jours)
    .slice(0, max);
}

function quand(r: CcRappel): string {
  if (r.jours === 0) return "dernier jour aujourd'hui";
  if (r.jours === 1) return "dernier jour demain";
  return `jusqu'au ${FORMAT.format(new Date(`${r.dateLimite}T00:00:00Z`))}, dans ${r.jours} jours`;
}

function echapper(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function rappelsHtml(rappels: CcRappel[]): string {
  if (!rappels.length) return "";
  const items = rappels
    .map((r) => `<li style="margin:0 0 6px 0;"><a href="${echapper(r.lien)}" style="color:#0052cc;font-weight:700;text-decoration:none;">${echapper(r.intitule)}</a> <span style="color:#64748b;">(${echapper(r.organisme)}) : ${echapper(quand(r))}</span></li>`)
    .join("");
  return `<tr><td style="padding:8px 24px 20px 24px;color:#111827;"><div style="font-weight:800;margin-bottom:8px;">Concours et bourses : dates limites proches</div><ul style="margin:0;padding-left:18px;">${items}</ul><div style="color:#64748b;font-size:12px;margin-top:6px;">Vérifiez toujours sur la page officielle avant de candidater.</div></td></tr>`;
}

export function rappelsTexte(rappels: CcRappel[]): string[] {
  if (!rappels.length) return [];
  return ["", "Concours et bourses : dates limites proches", ...rappels.map((r) => `- ${r.intitule} (${r.organisme}) : ${quand(r)}\n  ${r.lien}`)];
}
