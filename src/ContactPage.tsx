import { useMemo, useState, type FormEvent } from "react";
import { supabase } from "./lib/supabaseClient";
import { usePageMeta } from "./lib/usePageMeta";
import "./ContactPage.css";

type SubjectOption = {
  value: string;
  label: string;
};

const CONTACT_EMAIL = "contact@go4jobapp.com";
const SUBJECTS: SubjectOption[] = [
  { value: "support", label: "Un problème sur le site" },
  { value: "feedback", label: "Une idée ou une suggestion" },
  { value: "partnership", label: "Partenariat" },
  { value: "other", label: "Autre" },
];

const WHATSAPP_LINK =
  "https://wa.me/2250151676767?text=" +
  encodeURIComponent("Bonjour, j’ai une question sur JobRadar : ");

type FormState = {
  name: string;
  email: string;
  subject: string;
  message: string;
  honey: string;
};

const INITIAL_STATE: FormState = {
  name: "",
  email: "",
  subject: SUBJECTS[0].value,
  message: "",
  honey: "",
};

function mapContactError(message: string) {
  const lower = message.toLowerCase();
  if (lower.includes("rate_limited")) {
    return "Trop de messages d’un coup. Réessaie dans une minute.";
  }
  if (lower.includes("invalid_email")) {
    return "Cette adresse e-mail ne semble pas complète. Vérifie-la.";
  }
  if (lower.includes("invalid_message")) {
    return "Ton message est un peu court. Ajoute quelques détails.";
  }
  if (lower.includes("subject_required")) {
    return "Sujet requis.";
  }
  if (lower.includes("spam_detected")) {
    return "L’envoi a été bloqué par sécurité. Réessaie dans un instant.";
  }
  return "Ton message n’est pas parti. Réessaie dans un instant.";
}

export default function ContactPage() {
  usePageMeta({
    title: "Contact",
    description: "Une question sur JobRadar, une offre ou ton compte ? Écris à l'équipe depuis ce formulaire.",
    path: "/contact",
  });
  const [form, setForm] = useState<FormState>(INITIAL_STATE);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<"idle" | "success" | "error">("idle");
  const [errors, setErrors] = useState<Record<keyof FormState, string | null>>({
    name: null,
    email: null,
    subject: null,
    message: null,
    honey: null,
  });
  const [serverError, setServerError] = useState<string | null>(null);

  const isEmailValid = useMemo(() => /\S+@\S+\.\S+/.test(form.email.trim()), [form.email]);

  const validate = () => {
    const trimmedMessage = form.message.trim();
    const nextErrors: Record<keyof FormState, string | null> = {
      name: null,
      email: form.email.trim()
        ? isEmailValid
          ? null
          : "Il manque quelque chose dans cette adresse, par exemple le @."
        : "Écris ton adresse, pour qu'on puisse te répondre.",
      subject: form.subject ? null : "Choisis un sujet.",
      message: trimmedMessage.length >= 10 ? null : "Écris une phrase de plus.",
      honey: null,
    };
    setErrors(nextErrors);
    return Object.values(nextErrors).every((e) => e === null);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setStatus("idle");
    setServerError(null);

    if (!validate()) return;
    setSubmitting(true);

    try {
      const payload = {
        name: form.name.trim() || null,
        email: form.email.trim(),
        subject: form.subject,
        message: form.message.trim(),
        honey: form.honey.trim(),
      };

      const { data, error } = await supabase.functions.invoke("contact_submit", {
        body: payload,
      });

      if (error) {
        let msg = error.message || "Erreur serveur";
        const anyErr = error as any;
        if (anyErr?.context instanceof Response) {
          const t = await anyErr.context.text();
          if (t) {
            try {
              const j = JSON.parse(t);
              msg = j?.message || j?.error || msg;
            } catch {
              msg = t;
            }
          }
        }
        throw new Error(mapContactError(msg));
      }

      if (!data?.ok) {
        throw new Error(mapContactError(data?.message || data?.error || ""));
      }

      setStatus("success");
      setForm(INITIAL_STATE);
      setErrors({
        name: null,
        email: null,
        subject: null,
        message: null,
        honey: null,
      });
    } catch (err: any) {
      setStatus("error");
      setServerError(err?.message || "Ton message n’est pas parti. Réessaie dans un instant.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="app-container contact-shell">
      <div className="contact-header">
        <h1>Écris-nous</h1>
        <p>L'équipe te répond sous 24 h, les jours ouvrés.</p>
        <span>Sur WhatsApp, c'est souvent plus rapide.</span>
      </div>

      <div className="contact-grid">
        <section className="contact-card contact-form" aria-labelledby="contact-form-title">
          <h2 id="contact-form-title">Envoyer un message</h2>
          <p className="contact-intro">
            Dis-nous ce qui se passe, avec le lien de la page si tu l'as.
          </p>
          <form className="contact-form__body" onSubmit={handleSubmit} aria-live="polite">
            <label className="contact-label">
              Ton nom <span className="contact-optional">(facultatif)</span>
              <input
                className="contact-input"
                type="text"
                name="name"
                autoComplete="name"
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              />
            </label>

            <label className="contact-label">
              Ton e-mail
              <input
                className={`contact-input ${errors.email ? "is-error" : ""}`}
                type="email"
                name="email"
                autoComplete="email"
                value={form.email}
                onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                required
              />
              {errors.email && <span className="contact-error">{errors.email}</span>}
            </label>

            <label className="contact-label">
              Sujet
              <select
                className={`contact-input ${errors.subject ? "is-error" : ""}`}
                name="subject"
                value={form.subject}
                onChange={(e) => setForm((prev) => ({ ...prev, subject: e.target.value }))}
                required
              >
                {SUBJECTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
              {errors.subject && <span className="contact-error">{errors.subject}</span>}
            </label>

            <label className="contact-label">
              Ton message
              <textarea
                className={`contact-input contact-textarea ${errors.message ? "is-error" : ""}`}
                name="message"
                value={form.message}
                onChange={(e) => setForm((prev) => ({ ...prev, message: e.target.value }))}
                rows={6}
                minLength={10}
                maxLength={4000}
                required
              />
              {errors.message && <span className="contact-error">{errors.message}</span>}
            </label>

            <input
              className="contact-honey"
              type="text"
              name="company"
              tabIndex={-1}
              autoComplete="off"
              value={form.honey}
              onChange={(e) => setForm((prev) => ({ ...prev, honey: e.target.value }))}
            />

            <button className="contact-btn" type="submit" disabled={submitting}>
              {submitting ? "Envoi…" : "Envoyer le message"}
            </button>

            {status === "success" && (
              <div className="contact-success" role="status">
                <div className="contact-success__title">Merci ! Ton message est bien parti.</div>
                <div className="contact-success__text">On te répond par e-mail sous 24 h, les jours ouvrés.</div>
                <a className="contact-whatsappBtn" href={WHATSAPP_LINK} target="_blank" rel="noreferrer">
                  Écrire sur WhatsApp
                </a>
              </div>
            )}

            {status === "error" && (
              <div className="contact-errorBox" role="status">
                <div className="contact-errorBox__title">Ton message n’est pas parti.</div>
                <div className="contact-errorBox__text">
                  {serverError || "Réessaie dans une minute."}
                </div>
                <div className="contact-errorBox__actions">
                  <button className="contact-btn" type="submit" disabled={submitting}>
                    Réessayer
                  </button>
                  <a className="contact-errorBox__link" href={`mailto:${CONTACT_EMAIL}`}>
                    Ou écris-nous à {CONTACT_EMAIL}
                  </a>
                </div>
              </div>
            )}
          </form>
        </section>

        <aside className="contact-side">
          <section className="contact-card contact-whatsapp">
            <div className="contact-whatsapp__badge">WhatsApp</div>
            <h2>Écris-nous sur WhatsApp</h2>
            <p>Pour une question courte ou pressée.</p>
            <a className="contact-whatsapp__cta" href={WHATSAPP_LINK} target="_blank" rel="noreferrer">
              Écrire sur WhatsApp
            </a>
            <span className="contact-whatsapp__note">Réponse sous 24 h, souvent plus tôt.</span>
          </section>

          <section className="contact-card contact-email">
            <h3>E-mail</h3>
            <p>Pour envoyer une pièce jointe.</p>
            <a className="contact-email__link" href={`mailto:${CONTACT_EMAIL}`}>
              {CONTACT_EMAIL}
            </a>
          </section>
        </aside>
      </div>
    </div>
  );
}
