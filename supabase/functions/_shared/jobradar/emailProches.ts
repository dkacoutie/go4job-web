// E-mail « Postes proches de ton métier » (26/12/2026, accord de Dieudonné).
// Envoyé seulement quand une alerte n'a trouvé aucune offre exacte depuis trois
// matins, au plus une fois tous les 14 jours. Habillage JobRadar d'Ama, signé Ama.
// Chaque offre affiche le diplôme et l'expérience demandés tels qu'écrits dans
// l'annonce, et une raison qui parle du métier, jamais de la personne.

export type OffreProche = {
  id: string;
  title: string;
  ou: string; // employeur, lieu, contrat
  url: string;
  pasPourMoiUrl?: string | null;
  metierAlerte: string;
  raison: string;
  diplome: string | null;
  experience: string | null;
  limite: string | null; // AAAA-MM-JJ
};

const VIOLET = "#481c4b";
const LOGO_URL = "https://jobradar.go4jobapp.com/global-dreams/jobradar.png";
const AVATAR_URL = "https://jobradar.go4jobapp.com/ama/ama-avatar.png";
const TRUST_LINE =
  "JobRadar ne te demandera jamais d'argent pour obtenir un emploi. Si quelqu'un le fait en notre nom, réponds à cet e-mail pour nous prévenir.";

function esc(v: string) {
  return v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
function dateFr(iso: string) {
  const [, m, d] = iso.split("-").map(Number);
  return `${d === 1 ? "1er" : d} ${MOIS[m - 1]}`;
}

// « Dessinateur projeteur » dans une phrase : « dessinateur projeteur » (sigles gardés).
function enPhrase(m: string) {
  return /^[A-ZÀ-Ý][a-zà-ÿ]/.test(m) ? m.charAt(0).toLowerCase() + m.slice(1) : m;
}

// « de dessinateur », « d'agent commercial ».
function de(m: string) {
  const t = enPhrase(m);
  return /^[aeiouyhàâéèêëîïôûü]/i.test(t) ? `d'${t}` : `de ${t}`;
}

function demande(o: OffreProche) {
  const parts = [o.diplome, o.experience].filter(Boolean);
  return parts.length ? `Demandé : ${parts.join(", ")}.` : "Diplôme et expérience : non précisés dans l'annonce.";
}

export function sujetProches(prenom: string | null, metier: string, n: number) {
  const postes = n > 1 ? `${n} postes proches` : "un poste proche";
  return prenom ? `${prenom}, ${postes} ${de(metier)}` : `${postes.charAt(0).toUpperCase()}${postes.slice(1)} ${de(metier)}`;
}

export function preheaderProches(metier: string) {
  return `Pas encore d'offre ${de(metier)}. Voici des postes proches de ton métier.`;
}

export function htmlProches(p: { prenom: string | null; metier: string; nomAlerte?: string; offres: OffreProche[]; appUrl: string; unsubscribeUrl: string; subject: string; preheader: string }) {
  const intro = p.offres.length > 1
    ? `Je n'ai pas encore trouvé d'offre ${de(p.metier)}. ${p.offres.length} postes sont pourtant proches de ton métier.`
    : `Je n'ai pas encore trouvé d'offre ${de(p.metier)}. Un poste est pourtant proche de ton métier.`;
  const P = (t: string) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.6;color:#1f2937;">${esc(t)}</p>`;
  const cartes = p.offres.map((o) => `<tr><td style="padding:12px 14px;border:1px solid #dce6ec;border-radius:10px;background:#fbfdfe;">
  <a href="${esc(o.url)}" style="font-size:16px;font-weight:700;color:#0b1420;text-decoration:none;">${esc(o.title)}</a>
  ${o.ou ? `<div style="margin-top:4px;font-size:14px;color:#5b6877;">${esc(o.ou)}</div>` : ""}
  <div style="margin-top:6px;font-size:14px;line-height:1.5;color:#374151;"><b style="color:${VIOLET};">Pourquoi :</b> ${esc(`métier proche ${de(o.metierAlerte)}, ${o.raison}.`)}</div>
  <div style="margin-top:4px;font-size:14px;line-height:1.5;color:#374151;">${esc(demande(o))}${o.limite ? esc(` Tu peux postuler jusqu'au ${dateFr(o.limite)}.`) : ""}</div>
  <div style="margin-top:8px;font-size:13px;"><a href="${esc(o.url)}" style="color:${VIOLET};">Voir l'offre</a>${o.pasPourMoiUrl ? `&nbsp;&nbsp;·&nbsp;&nbsp;<a href="${esc(o.pasPourMoiUrl)}" style="color:#6b5a6e;">Pas pour moi</a>` : ""}</div>
</td></tr><tr><td height="10" style="font-size:0;line-height:0;">&nbsp;</td></tr>`).join("\n");
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light only"><title>${esc(p.subject)}</title>
<style>@media (max-width:600px){.jr-card{padding:22px 18px!important}.jr-btn a{display:block!important;text-align:center!important}}</style></head>
<body style="margin:0;padding:0;background:#f4f1f5;font-family:Arial,Helvetica,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(p.preheader)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f4f1f5" style="background:#f4f1f5;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;">
<tr><td style="background:#ffffff;border:1px solid #e6dfe8;border-radius:14px;overflow:hidden;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
<td width="25%" height="5" bgcolor="#2dcf42" style="background:#2dcf42;font-size:0;line-height:0;">&nbsp;</td><td width="25%" height="5" bgcolor="#efd109" style="background:#efd109;font-size:0;line-height:0;">&nbsp;</td><td width="25%" height="5" bgcolor="#2bb1eb" style="background:#2bb1eb;font-size:0;line-height:0;">&nbsp;</td><td width="25%" height="5" bgcolor="#e01d5b" style="background:#e01d5b;font-size:0;line-height:0;">&nbsp;</td>
</tr></table>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td class="jr-card" style="padding:22px 28px 26px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 18px;"><tr>
<td style="vertical-align:middle;"><a href="${esc(p.appUrl)}/" style="text-decoration:none;"><img src="${LOGO_URL}" width="104" height="53" alt="JobRadar" style="display:block;border:0;width:104px;height:53px;"></a></td>
<td align="right" style="vertical-align:middle;"><table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
<td style="padding-right:10px;text-align:right;"><div style="font-size:15px;font-weight:700;color:${VIOLET};">Ama</div><div style="font-size:12px;color:#6b5a6e;">assistante de JobRadar</div></td>
<td><img src="${AVATAR_URL}" width="44" height="44" alt="" style="display:block;width:44px;height:44px;border-radius:22px;border:0;"></td>
</tr></table></td></tr></table>
${P(p.prenom ? `Bonjour ${p.prenom},` : "Bonjour,")}
${P(intro)}
<p style="margin:6px 0 10px;font-size:13px;font-weight:700;letter-spacing:.04em;color:${VIOLET};">PROCHES DE TON MÉTIER</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 8px;">
${cartes}
</table>
${P(`Ton alerte « ${p.nomAlerte ?? p.metier} » reste active : dès qu'une offre exacte paraît, elle arrive en premier.`)}
<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:10px 0 6px;"><tr>
<td class="jr-btn" bgcolor="${VIOLET}" style="background:${VIOLET};border-radius:10px;"><a href="${esc(p.appUrl)}/jobradar/alerts?source=email_proches" style="display:inline-block;padding:14px 24px;color:#ffffff;font-size:16px;font-weight:700;text-decoration:none;border-radius:10px;">Régler mon alerte</a></td>
</tr></table>
<p style="margin:22px 0 0;padding-top:14px;border-top:1px solid #eee8ef;font-size:15px;line-height:1.5;color:${VIOLET};font-weight:700;">Ama</p>
</td></tr></table>
</td></tr>
<tr><td style="padding:16px 6px 0;font-size:12px;line-height:1.6;color:#6b5a6e;">
${esc(TRUST_LINE)}<br><br>
Tu reçois cet e-mail parce que tu as une alerte JobRadar. <a href="${esc(p.unsubscribeUrl)}" style="color:#6b5a6e;">Ne plus recevoir ces messages</a>.<br>
JobRadar, un service de Global Dreams &amp; Co
</td></tr>
</table></td></tr></table>
</body></html>`;
}

export function texteProches(p: { prenom: string | null; metier: string; nomAlerte?: string; offres: OffreProche[]; appUrl: string; unsubscribeUrl: string }) {
  const lignes = [
    p.prenom ? `Bonjour ${p.prenom},` : "Bonjour,",
    "",
    `Je n'ai pas encore trouvé d'offre ${de(p.metier)}. Voici des postes proches de ton métier.`,
    "",
  ];
  for (const o of p.offres) {
    lignes.push(`- ${o.title}${o.ou ? ` (${o.ou})` : ""}`);
    lignes.push(`  Pourquoi : métier proche ${de(o.metierAlerte)}, ${o.raison}.`);
    lignes.push(`  ${demande(o)}${o.limite ? ` Tu peux postuler jusqu'au ${dateFr(o.limite)}.` : ""}`);
    lignes.push(`  ${o.url}`);
  }
  lignes.push("", `Ton alerte « ${p.nomAlerte ?? p.metier} » reste active : dès qu'une offre exacte paraît, elle arrive en premier.`, "", "Ama", "", `Ne plus recevoir ces messages : ${p.unsubscribeUrl}`);
  return lignes.join("\n");
}

// ---------------------------------------------------------------- question d'Ama

// Quand aucune offre exacte ni proche n'existe et que le profil est vide, Ama pose
// une seule question en un clic (sa formation). Chaque bouton ouvre la page
// « Mon parcours », qui demande de confirmer : ouvrir le lien n'enregistre rien.
export const CHOIX_FORMATION = [
  { id: "sans", label: "Sans diplôme" },
  { id: "bac", label: "Bac" },
  { id: "bac2", label: "Bac+2" },
  { id: "bac3", label: "Bac+3" },
  { id: "bac5", label: "Bac+5 ou plus" },
];

export function sujetQuestion(prenom: string | null) {
  return prenom ? `${prenom}, une question pour trouver plus d'offres` : "Une question pour trouver plus d'offres";
}

export function preheaderQuestion(metier: string) {
  return `Pas encore d'offre ${de(metier)}. Un clic m'aide à chercher plus large.`;
}

export function htmlQuestion(p: { prenom: string | null; metier: string; lienParcours: string; appUrl: string; unsubscribeUrl: string; subject: string; preheader: string }) {
  const P = (t: string) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.6;color:#1f2937;">${esc(t)}</p>`;
  const chips = CHOIX_FORMATION.map((c) =>
    `<a href="${esc(`${p.lienParcours}&q=formation&v=${c.id}`)}" style="display:inline-block;margin:0 8px 8px 0;padding:10px 16px;border:1.5px solid ${VIOLET};border-radius:999px;color:${VIOLET};font-size:15px;font-weight:700;text-decoration:none;">${esc(c.label)}</a>`
  ).join("");
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light only"><title>${esc(p.subject)}</title></head>
<body style="margin:0;padding:0;background:#f4f1f5;font-family:Arial,Helvetica,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(p.preheader)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f4f1f5" style="background:#f4f1f5;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;">
<tr><td style="background:#ffffff;border:1px solid #e6dfe8;border-radius:14px;overflow:hidden;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
<td width="25%" height="5" bgcolor="#2dcf42" style="background:#2dcf42;font-size:0;line-height:0;">&nbsp;</td><td width="25%" height="5" bgcolor="#efd109" style="background:#efd109;font-size:0;line-height:0;">&nbsp;</td><td width="25%" height="5" bgcolor="#2bb1eb" style="background:#2bb1eb;font-size:0;line-height:0;">&nbsp;</td><td width="25%" height="5" bgcolor="#e01d5b" style="background:#e01d5b;font-size:0;line-height:0;">&nbsp;</td>
</tr></table>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td style="padding:22px 28px 26px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 18px;"><tr>
<td style="vertical-align:middle;"><a href="${esc(p.appUrl)}/" style="text-decoration:none;"><img src="${LOGO_URL}" width="104" height="53" alt="JobRadar" style="display:block;border:0;width:104px;height:53px;"></a></td>
<td align="right" style="vertical-align:middle;"><table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
<td style="padding-right:10px;text-align:right;"><div style="font-size:15px;font-weight:700;color:${VIOLET};">Ama</div><div style="font-size:12px;color:#6b5a6e;">assistante de JobRadar</div></td>
<td><img src="${AVATAR_URL}" width="44" height="44" alt="" style="display:block;width:44px;height:44px;border-radius:22px;border:0;"></td>
</tr></table></td></tr></table>
${P(p.prenom ? `Bonjour ${p.prenom},` : "Bonjour,")}
${P(`Je n'ai pas encore trouvé d'offre ${de(p.metier)}. Pour te proposer aussi des métiers proches, j'ai une seule question : quel est ton niveau de formation ?`)}
<div style="margin:4px 0 10px;">${chips}</div>
${P("Un clic suffit. Tu pourras changer ta réponse à tout moment.")}
<p style="margin:22px 0 0;padding-top:14px;border-top:1px solid #eee8ef;font-size:15px;line-height:1.5;color:${VIOLET};font-weight:700;">Ama</p>
</td></tr></table>
</td></tr>
<tr><td style="padding:16px 6px 0;font-size:12px;line-height:1.6;color:#6b5a6e;">
${esc(TRUST_LINE)}<br><br>
Tu reçois cet e-mail parce que tu as une alerte JobRadar. <a href="${esc(p.unsubscribeUrl)}" style="color:#6b5a6e;">Ne plus recevoir ces messages</a>.<br>
JobRadar, un service de Global Dreams &amp; Co
</td></tr>
</table></td></tr></table>
</body></html>`;
}

export function texteQuestion(p: { prenom: string | null; metier: string; lienParcours: string; unsubscribeUrl: string }) {
  return [
    p.prenom ? `Bonjour ${p.prenom},` : "Bonjour,",
    "",
    `Je n'ai pas encore trouvé d'offre ${de(p.metier)}. Pour te proposer aussi des métiers proches, j'ai une seule question : quel est ton niveau de formation ?`,
    "",
    `Réponds ici en un clic : ${p.lienParcours}`,
    "",
    "Ama",
    "",
    `Ne plus recevoir ces messages : ${p.unsubscribeUrl}`,
  ].join("\n");
}
