// Nom d'expéditeur des e-mails JobRadar envoyés par Resend.
// Le secret RESEND_FROM porte encore l'ancien nom « Go4Job ». On n'en garde que l'adresse :
// le nom que voient les inscrits est écrit ici, une seule fois.
const NOM_EXPEDITEUR = "JobRadar";

/** « Go4Job <no-reply@exemple.com> » ou « no-reply@exemple.com » → « JobRadar <no-reply@exemple.com> ». Vide si non réglé. */
export function expediteurJobRadar(brut: string | null | undefined): string {
  const v = (brut ?? "").trim().replace(/^['"]|['"]$/g, "").trim();
  const adresse = (v.match(/<([^<>]+)>\s*$/)?.[1] ?? v).trim();
  return adresse ? `${NOM_EXPEDITEUR} <${adresse}>` : "";
}
