// Envoi d'un e-mail par Brevo (offre gratuite : 300 e-mails par jour).
// Prêt le 15/12/2026, pas encore branché en production : il faut d'abord le compte Brevo
// de Dieudonné, le domaine d'envoi validé chez Brevo, puis les secrets BREVO_API_KEY et BREVO_FROM.
// API : POST https://api.brevo.com/v3/smtp/email, en-tête « api-key ».

export type EmailBrevo = {
  fromName: string;
  to: string;
  subject: string;
  html: string;
  text?: string;
  replyTo?: string | null;
  headers?: Record<string, string>;
  tags?: string[];
};

export type ResultatEnvoi = { ok: boolean; id: string | null; status: number; fournisseur: "brevo" | "resend" };

const nettoyer = (v: string | undefined | null) => (v ?? "").trim().replace(/^['"]|['"]$/g, "");

export function brevoPret(): boolean {
  return !!nettoyer(Deno.env.get("BREVO_API_KEY")) && !!nettoyer(Deno.env.get("BREVO_FROM"));
}

export async function envoyerParBrevo(m: EmailBrevo): Promise<ResultatEnvoi> {
  const apiKey = nettoyer(Deno.env.get("BREVO_API_KEY"));
  const brut = nettoyer(Deno.env.get("BREVO_FROM"));
  if (!apiKey || !brut) throw new Error("brevo_not_configured");
  const adresse = brut.includes("<") ? brut.slice(brut.indexOf("<") + 1, brut.indexOf(">")) : brut;
  const payload: Record<string, unknown> = {
    sender: { name: m.fromName, email: adresse },
    to: [{ email: m.to }],
    subject: m.subject,
    htmlContent: m.html,
  };
  if (m.text) payload.textContent = m.text;
  if (m.replyTo) payload.replyTo = { email: m.replyTo };
  if (m.headers && Object.keys(m.headers).length) payload.headers = m.headers;
  if (m.tags?.length) payload.tags = m.tags;
  const resp = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": apiKey, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await resp.json().catch(() => ({}));
  return {
    ok: resp.ok,
    id: typeof data?.messageId === "string" ? data.messageId : null,
    status: resp.status,
    fournisseur: "brevo",
  };
}
