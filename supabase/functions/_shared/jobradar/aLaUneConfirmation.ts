// E-mail de confirmation « À la une » envoyé au recruteur une seule fois,
// au moment où la mise à la une devient active (la RPC jobradar_activer_a_la_une
// renvoie « activee » une seule fois : webhook Paystack ou retour du recruteur).
// Habillage JobRadar (logo, bande aux 4 couleurs, violet #481c4b), signé par l'équipe.
// deno-lint-ignore-file no-explicit-any

const SITE = "https://jobradar.go4jobapp.com";

function esc(v: string) {
  return v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function dateFr(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });
}

export async function envoyerConfirmationALaUne(admin: any, reference: string): Promise<boolean> {
  const key = (Deno.env.get("RESEND_API_KEY") ?? "").trim();
  const from = (Deno.env.get("RESEND_FROM") ?? "").trim();
  if (!key || !from) return false;

  const { data: u } = await admin
    .from("recruteur_a_la_une")
    .select("id, montant_xof, fin, offre_id, compte_id")
    .eq("paiement_reference", reference)
    .maybeSingle();
  if (!u) return false;
  const [{ data: o }, { data: c }] = await Promise.all([
    admin.from("recruteur_offres").select("titre, job_id").eq("id", u.offre_id).maybeSingle(),
    admin.from("recruteur_comptes").select("email").eq("id", u.compte_id).maybeSingle(),
  ]);
  const to = (c?.email ?? "").trim();
  if (!to) return false;

  const titre = (o?.titre ?? "votre offre").trim();
  const fin = dateFr(u.fin);
  const montant = `${Number(u.montant_xof ?? 0).toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ")} FCFA`;
  const lienOffre = o?.job_id ? `${SITE}/offres/${o.job_id}` : `${SITE}/recruteurs`;
  const lienEspace = `${SITE}/recruteurs`;
  const sujet = fin ? `Votre offre est à la une jusqu'au ${fin}` : "Votre offre est à la une";

  const text =
    `Bonjour,\n\nNous avons bien reçu votre paiement de ${montant}. Votre offre « ${titre} » est à la une` +
    (fin ? ` jusqu'au ${fin}` : "") + ".\n\n" +
    `Pendant ces 7 jours, elle s'affiche en tête de l'accueil de JobRadar, de la page des offres, des pages ville ` +
    `et du fil des candidats connectés, avec le badge « À la une ». À la fin, elle reste publiée gratuitement, ` +
    `à sa place habituelle.\n\nVoir votre offre : ${lienOffre}\nSuivre ses vues dans votre espace recruteur : ${lienEspace}\n\n` +
    `Référence du paiement : ${reference}\n\nL'équipe JobRadar`;

  const bande = ["#2dcf42", "#efd109", "#2bb1eb", "#e01d5b"]
    .map((col) => `<td width="25%" height="5" bgcolor="${col}" style="background:${col};font-size:0;line-height:0;">&nbsp;</td>`).join("");
  const bouton = (href: string, label: string, plein: boolean) =>
    `<a href="${href}" style="display:inline-block;margin:0 8px 10px 0;padding:12px 20px;border-radius:10px;font-weight:700;font-size:15px;text-decoration:none;` +
    (plein ? `background:#481c4b;color:#ffffff;` : `background:#ffffff;color:#481c4b;border:1px solid #481c4b;`) + `">${label}</a>`;
  const html =
    `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light only"></head>` +
    `<body style="margin:0;padding:0;background:#f4f1f5;font-family:Arial,Helvetica,sans-serif;">` +
    `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">Paiement reçu. Votre offre passe en tête pendant 7 jours.</div>` +
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f4f1f5" style="background:#f4f1f5;"><tr><td align="center" style="padding:24px 12px;">` +
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:520px;"><tr><td style="background:#ffffff;border:1px solid #e6dfe8;border-radius:14px;overflow:hidden;">` +
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>${bande}</tr></table>` +
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td style="padding:22px 28px 26px;color:#1f2937;font-size:16px;line-height:1.6;">` +
    `<a href="${lienEspace}" style="text-decoration:none;"><img src="https://nexorabid.app/assets/global-dreams/jobradar.png" width="104" height="53" alt="JobRadar" style="display:block;border:0;width:104px;height:53px;margin:0 0 18px;"></a>` +
    `<p style="margin:0 0 10px;"><span style="display:inline-block;padding:3px 10px;border-radius:999px;background:#efd109;color:#3d2c00;font-size:12px;font-weight:800;letter-spacing:0.04em;text-transform:uppercase;">À la une</span></p>` +
    `<p style="margin:0 0 14px;">Bonjour,</p>` +
    `<p style="margin:0 0 14px;">Nous avons bien reçu votre paiement de <strong>${esc(montant)}</strong>. Votre offre <strong>« ${esc(titre)} »</strong> est à la une${fin ? ` jusqu'au <strong>${esc(fin)}</strong>` : ""}.</p>` +
    `<p style="margin:0 0 18px;">Pendant ces 7 jours, elle s'affiche en tête de l'accueil de JobRadar, de la page des offres, des pages ville et du fil des candidats connectés, avec le badge « À la une ». À la fin, elle reste publiée gratuitement, à sa place habituelle.</p>` +
    `<p style="margin:0 0 8px;">${bouton(lienOffre, "Voir mon offre", true)}${bouton(lienEspace, "Suivre ses vues", false)}</p>` +
    `<p style="margin:6px 0 0;font-size:13px;color:#6b5a6e;">Référence du paiement : ${esc(reference)}</p>` +
    `<p style="margin:22px 0 0;padding-top:14px;border-top:1px solid #eee8ef;font-weight:700;color:#481c4b;">L'équipe JobRadar</p>` +
    `</td></tr></table></td></tr>` +
    `<tr><td style="padding:16px 6px 0;font-size:12px;line-height:1.6;color:#6b5a6e;"><a href="${lienEspace}" style="color:#6b5a6e;">Espace recruteur JobRadar</a>. JobRadar, un service de Global Dreams &amp; Co</td></tr>` +
    `</table></td></tr></table></body></html>`;

  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ from, to: [to], subject: sujet, text, html }),
    });
    if (!r.ok) console.error("a_la_une_confirmation: resend", r.status);
    return r.ok;
  } catch (e) {
    console.error("a_la_une_confirmation:", String(e));
    return false;
  }
}
