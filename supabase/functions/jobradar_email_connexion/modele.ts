// E-mails de connexion JobRadar : textes et habillage. Aucun accès réseau ici, pour pouvoir les relire et les essayer seuls.

const SITE = "https://jobradar.go4jobapp.com";
const LOGO = `${SITE}/global-dreams/jobradar.png`;
const VIOLET = "#481c4b";

export type Demande = {
  user?: { email?: string | null; new_email?: string | null } | null;
  email_data?: {
    token?: string | null;
    token_new?: string | null;
    token_hash?: string | null;
    token_hash_new?: string | null;
    redirect_to?: string | null;
    email_action_type?: string | null;
  } | null;
};

export type Message = { a: string; type: string; objet: string; html: string; texte: string };

type Texte = { objet: string; titre: string; lignes: string[]; bouton?: string; apres: string };

const PAS_TOI = "Tu n'as rien demandé ? Ne touche pas au bouton, rien ne change sur ton compte.";

const TEXTES: Record<string, Texte> = {
  recovery: {
    objet: "Choisis ton nouveau mot de passe",
    titre: "Choisis ton nouveau mot de passe",
    lignes: ["Tu as demandé à changer ton mot de passe JobRadar. Touche le bouton pour en choisir un autre."],
    bouton: "Choisir mon mot de passe",
    apres: `Le bouton marche une seule fois : touche-le dès maintenant. ${PAS_TOI}`,
  },
  email_change: {
    objet: "Confirme ton adresse e-mail",
    titre: "Confirme ton adresse e-mail",
    lignes: [
      "Tu as ajouté cette adresse à ton compte JobRadar. Touche le bouton pour la confirmer.",
      "Ensuite, tu pourras recevoir tes offres ici et te connecter avec cette adresse.",
    ],
    bouton: "Confirmer mon adresse",
    apres: "Le bouton marche une seule fois : touche-le dès maintenant. Si ce n'est pas toi, ne touche pas au bouton : cette adresse ne sera reliée à aucun compte.",
  },
  email_change_ancienne: {
    objet: "Confirme le changement d'adresse e-mail",
    titre: "Tu changes d'adresse e-mail ?",
    lignes: ["On a demandé à remplacer cette adresse sur ton compte JobRadar. Si c'est toi, touche le bouton."],
    bouton: "Oui, changer d'adresse",
    apres: PAS_TOI,
  },
  connexion: {
    objet: "Ton lien pour entrer sur JobRadar",
    titre: "Entre sur JobRadar",
    lignes: ["Touche le bouton pour ouvrir ton compte."],
    bouton: "Ouvrir mon compte",
    apres: `Le bouton marche une seule fois : touche-le dès maintenant. ${PAS_TOI}`,
  },
  code: {
    objet: "Ton code JobRadar",
    titre: "Ton code JobRadar",
    lignes: ["Écris ce code sur JobRadar pour confirmer que c'est bien toi."],
    apres: "Ne donne ce code à personne. L'équipe JobRadar ne te le demandera jamais.",
  },
};

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

function habiller(t: Texte, action: { url?: string; code?: string }): { html: string; texte: string } {
  const bande = ["#2dcf42", "#efd109", "#2bb1eb", "#e01d5b"]
    .map((k) => `<td width="25%" height="5" bgcolor="${k}" style="background:${k};font-size:0;line-height:0;">&nbsp;</td>`)
    .join("");
  const centre = action.url
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:22px 0;"><tr><td align="center" bgcolor="${VIOLET}" style="background:${VIOLET};border-radius:10px;"><a href="${esc(action.url)}" style="display:block;padding:15px 16px;font-size:17px;font-weight:700;color:#ffffff;text-decoration:none;">${esc(t.bouton ?? "Continuer")}</a></td></tr></table>`
    : `<p style="margin:22px 0;padding:16px;background:#f7f3f8;border-radius:10px;text-align:center;font-size:30px;letter-spacing:6px;font-weight:700;color:${VIOLET};">${esc(action.code ?? "")}</p>`;
  const html =
    `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light only"><title>${esc(t.objet)}</title></head>` +
    `<body style="margin:0;padding:0;background:#f4f1f5;font-family:Arial,Helvetica,sans-serif;">` +
    `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(t.lignes[0])}</div>` +
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f4f1f5" style="background:#f4f1f5;"><tr><td align="center" style="padding:24px 12px;">` +
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:520px;"><tr><td bgcolor="#ffffff" style="background:#ffffff;border:1px solid #e6dfe8;border-radius:14px;overflow:hidden;">` +
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>${bande}</tr></table>` +
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td align="left" style="text-align:left;padding:24px 24px 26px;color:#1f2937;font-size:16px;line-height:1.55;">` +
    `<img src="${LOGO}" width="104" height="53" alt="JobRadar" style="display:block;border:0;width:104px;height:53px;margin:0 0 20px;">` +
    `<h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;color:${VIOLET};">${esc(t.titre)}</h1>` +
    t.lignes.map((l) => `<p style="margin:0 0 12px;">${esc(l)}</p>`).join("") +
    centre +
    `<p style="margin:0 0 20px;font-size:14px;line-height:1.55;color:#4b5563;">${esc(t.apres)}</p>` +
    `<p style="margin:0;padding-top:14px;border-top:1px solid #eee8ef;font-size:15px;font-weight:700;color:${VIOLET};">L'équipe JobRadar</p>` +
    `</td></tr></table></td></tr><tr><td style="padding:14px 6px 0;font-size:12px;line-height:1.6;color:#6b5a6e;">JobRadar, un service de Global Dreams &amp; Co</td></tr></table>` +
    `</td></tr></table></body></html>`;
  const texte = [t.titre, "", ...t.lignes, "", action.url ? `${t.bouton} : ${action.url}` : `Code : ${action.code}`, "", t.apres, "", "L'équipe JobRadar"].join("\n");
  return { html, texte };
}

const ADRESSE = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;

/** Un ou deux e-mails selon la demande. Tableau vide : rien à envoyer pour ce type. */
export function messages(d: Demande, baseSupabase: string): Message[] {
  const u = d.user ?? {};
  const e = d.email_data ?? {};
  const type = e.email_action_type ?? "";
  const lien = (jeton: string, t: string) =>
    `${baseSupabase.replace(/\/+$/, "")}/auth/v1/verify?` +
    new URLSearchParams({ token: jeton, type: t, redirect_to: e.redirect_to || SITE }).toString();
  const faire = (a: string | null | undefined, cle: string, action: { url?: string; code?: string }): Message[] => {
    const adresse = (a ?? "").trim();
    if (!ADRESSE.test(adresse) || (!action.url && !action.code)) return [];
    const t = TEXTES[cle];
    return [{ a: adresse, type: cle, objet: t.objet, ...habiller(t, action) }];
  };

  if (type === "email_change") {
    // Noms inversés chez Supabase : token_hash va avec la NOUVELLE adresse, token_hash_new avec l'ancienne.
    return [
      ...(e.token_hash ? faire(u.new_email, "email_change", { url: lien(e.token_hash, "email_change") }) : []),
      ...(e.token_hash_new ? faire(u.email, "email_change_ancienne", { url: lien(e.token_hash_new, "email_change") }) : []),
    ];
  }
  if (type === "reauthentication") return faire(u.email, "code", { code: e.token ?? "" });
  if (!e.token_hash) return [];
  if (type === "recovery") return faire(u.email, "recovery", { url: lien(e.token_hash, type) });
  if (["signup", "magiclink", "invite", "email"].includes(type)) return faire(u.email, "connexion", { url: lien(e.token_hash, type) });
  return [];
}
