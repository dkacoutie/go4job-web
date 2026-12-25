// Modèle des messages aux recruteurs dont l'offre est déjà affichée sur JobRadar (25/12/2026).
// Le texte de chaque message est dans la table recruteur_messages (colonne contenu);
// ici, seulement l'habillage JobRadar : logo, bande aux 4 couleurs, violet #481c4b.

export type Contenu = {
  objet: string;
  apercu: string;
  intro: string[];
  carte: {
    surtitre: string;
    titre?: string;
    lignes: string[];
    postes?: { titre: string; url: string }[];
    bouton: string;
    url: string;
  };
  suite: { titre: string; paragraphes: string[]; bouton: string; url: string; sous_bouton: string };
  ps: string;
};

const SITE = "https://jobradar.go4jobapp.com";
const VIOLET = "#481c4b";
const BLEU = "#123f8c";

const esc = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Seuls les liens vers JobRadar sont acceptés dans ces messages. */
export function lienValide(u: string): boolean {
  try {
    const x = new URL(u);
    return x.protocol === "https:" && x.host === "jobradar.go4jobapp.com";
  } catch {
    return false;
  }
}

export function contenuValide(c: Contenu | null | undefined): c is Contenu {
  if (!c?.objet || !c.intro?.length || !c.carte?.url || !c.suite?.url) return false;
  const liens = [c.carte.url, c.suite.url, ...(c.carte.postes ?? []).map((p) => p.url)];
  return liens.every(lienValide);
}

const PIED = "Vous recevez ce message parce que votre offre est affichée sur JobRadar, un service de Global Dreams & Co, Abidjan.";
const STOP = "Répondez STOP si vous ne souhaitez plus recevoir de message.";

export function rendre(c: Contenu): { objet: string; html: string; texte: string } {
  const bande = ["#2dcf42", "#efd109", "#2bb1eb", "#e01d5b"]
    .map((k) => `<td width="25%" height="5" bgcolor="${k}" style="background:${k};font-size:0;line-height:0;">&nbsp;</td>`)
    .join("");
  const p = (t: string, s = "margin:0 0 14px;") => `<p style="${s}">${esc(t)}</p>`;
  const postes = (c.carte.postes ?? [])
    .map((x) =>
      `<p style="margin:0 0 8px;"><a href="${esc(x.url)}" style="color:${BLEU};font-weight:700;text-decoration:underline;">${esc(x.titre)}</a></p>`)
    .join("");

  const html =
    `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light only"><title>${esc(c.objet)}</title></head>` +
    `<body style="margin:0;padding:0;background:#f4f1f5;font-family:Arial,Helvetica,sans-serif;">` +
    `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(c.apercu)}</div>` +
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f4f1f5" style="background:#f4f1f5;"><tr><td align="center" style="padding:20px 12px;">` +
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:540px;"><tr><td bgcolor="#ffffff" style="background:#ffffff;border:1px solid #e6dfe8;border-radius:14px;overflow:hidden;">` +
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>${bande}</tr></table>` +
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td align="left" style="text-align:left;padding:22px 22px 26px;color:#1f2937;font-size:16px;line-height:1.55;">` +
    `<a href="${SITE}/" style="text-decoration:none;"><img src="${SITE}/global-dreams/jobradar.png" width="104" height="53" alt="JobRadar" style="display:block;border:0;width:104px;height:53px;margin:0 0 18px;"></a>` +
    c.intro.map((t) => p(t)).join("") +
    // La carte : l'offre du recruteur, telle qu'elle est en ligne.
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:4px 0 26px;"><tr><td bgcolor="#f8f4f9" style="background:#f8f4f9;border:1px solid #e6dfe8;border-left:5px solid ${VIOLET};border-radius:10px;padding:16px 16px 18px;">` +
    `<p style="margin:0 0 6px;font-size:13px;font-weight:700;color:${VIOLET};">${esc(c.carte.surtitre)}</p>` +
    (c.carte.titre ? `<p style="margin:0 0 4px;font-size:20px;line-height:1.3;font-weight:700;color:#111827;">${esc(c.carte.titre)}</p>` : "") +
    postes +
    c.carte.lignes.map((t) => `<p style="margin:0 0 2px;font-size:15px;color:#4b5563;">${esc(t)}</p>`).join("") +
    `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-top:14px;"><tr><td bgcolor="#ffffff" style="background:#ffffff;border:2px solid ${VIOLET};border-radius:8px;"><a href="${esc(c.carte.url)}" style="display:inline-block;padding:11px 16px;font-size:16px;font-weight:700;color:${VIOLET};text-decoration:none;">${esc(c.carte.bouton)}</a></td></tr></table>` +
    `</td></tr></table>` +
    // La suite : une seule action, publier soi-même.
    `<p style="margin:0 0 10px;font-size:19px;line-height:1.3;font-weight:700;color:${VIOLET};">${esc(c.suite.titre)}</p>` +
    c.suite.paragraphes.map((t) => p(t)).join("") +
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:18px 0 8px;"><tr><td align="center" bgcolor="${VIOLET}" style="background:${VIOLET};border-radius:8px;"><a href="${esc(c.suite.url)}" style="display:block;padding:15px 16px;font-size:17px;font-weight:700;color:#ffffff;text-decoration:none;">${esc(c.suite.bouton)}</a></td></tr></table>` +
    `<p style="margin:0 0 20px;font-size:14px;color:#4b5563;text-align:center;">${esc(c.suite.sous_bouton)}</p>` +
    `<p style="margin:0 0 18px;padding-top:16px;border-top:1px solid #eee8ef;font-size:15px;">${esc(c.ps)}</p>` +
    `<p style="margin:0;font-weight:700;color:${VIOLET};">L'équipe JobRadar</p>` +
    `</td></tr></table></td></tr>` +
    `<tr><td align="left" style="text-align:left;padding:14px 6px 0;font-size:12px;line-height:1.6;color:#6b5a6e;">${esc(PIED)}<br>${esc(STOP)}</td></tr>` +
    `</table></td></tr></table></body></html>`;

  const texte = [
    ...c.intro,
    [c.carte.titre, ...(c.carte.postes ?? []).map((x) => `- ${x.titre} : ${x.url}`), ...c.carte.lignes].filter(Boolean).join("\n"),
    `${c.carte.bouton} : ${c.carte.url}`,
    c.suite.titre,
    ...c.suite.paragraphes,
    `${c.suite.bouton} : ${c.suite.url}\n${c.suite.sous_bouton}`,
    c.ps,
    "L'équipe JobRadar",
    `${PIED}\n${STOP}`,
  ].join("\n\n");

  return { objet: c.objet, html, texte };
}
