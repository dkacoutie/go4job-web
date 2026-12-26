import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";

import capCarriereLogo from "./assets/capcarriere-logo.png";
import { supabase, supabaseConfigError } from "./lib/supabaseClient";
import { trackMetaCustomEvent, trackMetaEvent, trackMetaPageView } from "./lib/metaPixel";
import { usePageMeta } from "./lib/usePageMeta";
import "./CvAtsLandingPage.css";

type LeadResponse = {
  ok?: boolean;
  lead_id?: string | null;
  already_exists?: boolean;
  email_sent?: boolean;
  error?: string;
  message?: string;
};

type LeadFormState = {
  first_name: string;
  email: string;
};

type IconName = "eye" | "list" | "target" | "check";

const INITIAL_FORM: LeadFormState = {
  first_name: "",
  email: "",
};

const GUIDE_CONTENT_NAME = "capcarriere_cv_ats_guide";
const JOBRADAR_FEED_PATH = "/jobradar/feed";
const CVATS_BUILD_MARKER = "cv-ats-v2-1-whatsapp";
const WHATSAPP_PHONE = "2250151676767";
const WHATSAPP_MESSAGE =
  "Bonjour, je souhaite recevoir le guide gratuit « Votre CV mérite d’être lu ».";
const WHATSAPP_URL = `https://wa.me/${WHATSAPP_PHONE}?text=${encodeURIComponent(WHATSAPP_MESSAGE)}`;
const SUPABASE_REST_URL = (import.meta.env.VITE_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? "").trim();
const SUPABASE_FRONTEND_CONFIG_MESSAGE =
  "Le formulaire ne marche pas pour le moment. Réessaie dans quelques minutes, ou écris à contact@go4jobapp.com.";

const HERO_BULLETS: Array<{ icon: IconName; text: string }> = [
  {
    icon: "eye",
    text: "Pourquoi ton CV n'est pas lu",
  },
  {
    icon: "list",
    text: "Quoi corriger avant ta prochaine candidature",
  },
  {
    icon: "target",
    text: "Comment montrer ta valeur dès les premières lignes",
  },
];

const VALUE_CARDS: Array<{ icon: IconName; title: string; text: string }> = [
  {
    icon: "eye",
    title: "Lisibilité",
    text: "Trouve ce qui rend ton CV difficile à lire.",
  },
  {
    icon: "list",
    title: "Structure",
    text: "Mets tes expériences dans le bon ordre.",
  },
  {
    icon: "target",
    title: "Adaptation",
    text: "Adapte ton CV à une offre sans tout réécrire.",
  },
  {
    icon: "check",
    title: "Dernier contrôle",
    text: "Vérifie l'essentiel avant d'envoyer.",
  },
];

const GUIDE_CARDS = [
  {
    title: "Les erreurs qui font passer un CV inaperçu",
    text: "Les détails qui empêchent un recruteur de te comprendre vite.",
  },
  {
    title: "Rendre ton parcours plus clair",
    text: "Remets l'essentiel dans l'ordre, sans tout réécrire.",
  },
  {
    title: "Ce que le recruteur doit comprendre dès les premières secondes",
    text: "Ce qu'il faut mettre en haut pour donner envie de lire la suite.",
  },
  {
    title: "Une liste à cocher avant d'envoyer",
    text: "Tu coches, tu envoies.",
  },
];

const PROBLEM_ITEMS = [
  "Mise en page illisible",
  "Structure confuse",
  "Compétences difficiles à repérer",
  "CV peu adapté à l'offre",
];

const FAQ_ITEMS = [
  {
    question: "Est-ce vraiment gratuit ?",
    answer:
      "Oui. Le guide est gratuit et aucune carte bancaire n'est demandée.",
  },
  {
    question: "Comment vais-je recevoir le guide ?",
    answer:
      "Sur WhatsApp : le message est déjà écrit, tu l'envoies. Ou par e-mail, avec ton prénom et ton adresse.",
  },
  {
    question: "Qu'est-ce que vous faites de mon adresse ?",
    answer:
      "On t'envoie le guide, puis parfois un conseil. Tu te désinscris quand tu veux, en un clic.",
  },
  {
    question: "Ça marche pour mon métier ?",
    answer:
      "Oui. Les conseils portent sur la clarté, la structure et la lisibilité du CV, quel que soit ton métier.",
  },
];

function isEmailValid(email: string) {
  return /\S+@\S+\.\S+/.test(email);
}

function getCookie(name: string) {
  if (typeof document === "undefined") return null;
  const match = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

function collectAttribution() {
  const params = new URLSearchParams(window.location.search);

  return {
    utm_source: params.get("utm_source"),
    utm_medium: params.get("utm_medium"),
    utm_campaign: params.get("utm_campaign"),
    utm_content: params.get("utm_content"),
    utm_term: params.get("utm_term"),
    referrer: document.referrer || null,
    user_agent: navigator.userAgent || null,
    meta_fbp: getCookie("_fbp"),
    meta_fbc: getCookie("_fbc"),
  };
}

function buildWhatsappEventPayload(buttonLocation: string) {
  const collectedAttribution = collectAttribution();

  return {
    event_type: "whatsapp_cta_click",
    source: "cv_ats_landing",
    utm_source: collectedAttribution.utm_source,
    utm_medium: collectedAttribution.utm_medium,
    utm_campaign: collectedAttribution.utm_campaign,
    utm_content: collectedAttribution.utm_content,
    metadata: {
      button_location: buttonLocation,
      guide: GUIDE_CONTENT_NAME,
      page_path: window.location.pathname,
      page_url: window.location.href,
      clicked_at: new Date().toISOString(),
      utm_term: collectedAttribution.utm_term,
      referrer: collectedAttribution.referrer,
      user_agent: collectedAttribution.user_agent,
      meta_fbp: collectedAttribution.meta_fbp,
      meta_fbc: collectedAttribution.meta_fbc,
    },
  };
}

function logWhatsappTrackingFailure(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  console.warn("CV ATS WhatsApp event tracking failed", message);
}

function trackWhatsappEvent(buttonLocation: string) {
  if (supabaseConfigError || !SUPABASE_REST_URL || !SUPABASE_ANON_KEY) return;

  try {
    void fetch(`${SUPABASE_REST_URL}/rest/v1/cv_ats_events`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify(buildWhatsappEventPayload(buttonLocation)),
      keepalive: true,
    })
      .then((response) => {
        if (!response.ok) {
          logWhatsappTrackingFailure(`${response.status} ${response.statusText}`);
        }
      })
      .catch(logWhatsappTrackingFailure);
  } catch (error) {
    logWhatsappTrackingFailure(error);
  }
}

function mapLeadError(message: string) {
  const lower = message.toLowerCase();
  if (lower.includes("first_name")) return "Écris ton prénom pour recevoir le guide.";
  if (lower.includes("email")) return "Vérifie ton adresse e-mail.";
  if (lower.includes("rate")) return "Trop de demandes à la fois. Réessaie dans une minute.";
  return "Ta demande n'est pas partie. Réessaie dans une minute.";
}

function LogoMark() {
  return (
    <div className="cvats-brand" aria-label="CapCarrière par Go4Job">
      <img className="cvats-brand__logo" src={capCarriereLogo} alt="CapCarrière" />
      <span className="cvats-brand__fallback">CapCarrière</span>
      <span className="cvats-brand__by">par Go4Job</span>
    </div>
  );
}

function SvgIcon({ name, className = "" }: { name: IconName; className?: string }) {
  if (name === "eye") {
    return (
      <svg className={className} width="16" height="16" viewBox="0 0 14 14" aria-hidden="true">
        <path d="M1 7s2.5-5 6-5 6 5 6 5-2.5 5-6 5-6-5-6-5z" />
        <circle cx="7" cy="7" r="2" />
      </svg>
    );
  }

  if (name === "list") {
    return (
      <svg className={className} width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M3 4h1.5" />
        <path d="M7 4h6" />
        <path d="M3 8h1.5" />
        <path d="M7 8h6" />
        <path d="M3 12h1.5" />
        <path d="M7 12h6" />
      </svg>
    );
  }

  if (name === "target") {
    return (
      <svg className={className} width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="6" />
        <circle cx="8" cy="8" r="3" />
        <circle cx="8" cy="8" r="1" />
      </svg>
    );
  }

  return (
    <svg className={className} width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3 8.3 6.2 11.5 13 4.5" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg className="faq-chevron" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M6 4l4 4-4 4" />
    </svg>
  );
}

export default function CvAtsLandingPage() {
  // CapCarriere est en pause (decembre 2026) : la page reste en ligne pour
  // les liens deja partages, mais hors de l'index des moteurs.
  usePageMeta({
    title: "Guide gratuit : un CV lisible par les logiciels de recrutement",
    description: "Guide gratuit CapCarrière pour rendre ton CV lisible par les logiciels de recrutement.",
    path: "/cv-ats",
    noindex: true,
  });
  const navigate = useNavigate();
  const formRef = useRef<HTMLFormElement | null>(null);
  const [form, setForm] = useState<LeadFormState>(INITIAL_FORM);
  const [errors, setErrors] = useState<Partial<Record<keyof LeadFormState, string>>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const trimmedEmail = form.email.trim();
  const trimmedFirstName = form.first_name.trim();
  useEffect(() => {
    trackMetaPageView(window.location.pathname, window.location.search);
    trackMetaEvent("ViewContent", { content_name: GUIDE_CONTENT_NAME });
  }, []);

  const validate = () => {
    const nextErrors: Partial<Record<keyof LeadFormState, string>> = {};
    if (!trimmedFirstName) nextErrors.first_name = "Écris ton prénom.";
    if (!trimmedEmail) {
      nextErrors.email = "Écris ton adresse e-mail.";
    } else if (!isEmailValid(trimmedEmail)) {
      nextErrors.email = "Il manque quelque chose dans cette adresse.";
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setServerError(null);

    if (!validate()) return;
    setSubmitting(true);

    try {
      if (supabaseConfigError) {
        throw new Error(SUPABASE_FRONTEND_CONFIG_MESSAGE);
      }

      const { data, error } = await supabase.functions.invoke<LeadResponse>("submit-cv-ats-lead", {
        body: {
          first_name: trimmedFirstName,
          email: trimmedEmail,
          ...collectAttribution(),
        },
      });

      if (error) {
        let message = error.message || "server_error";
        const maybeError = error as { context?: unknown };
        if (maybeError.context instanceof Response) {
          const text = await maybeError.context.text();
          if (text) {
            try {
              const parsed = JSON.parse(text) as LeadResponse;
              message = parsed.message || parsed.error || message;
            } catch {
              message = text;
            }
          }
        }
        throw new Error(mapLeadError(message));
      }

      if (!data?.ok || !data.lead_id) {
        throw new Error(mapLeadError(data?.message || data?.error || "capture_failed"));
      }

      sessionStorage.setItem("cv_ats_lead_id", data.lead_id);
      trackMetaEvent("Lead", {
        content_name: GUIDE_CONTENT_NAME,
        email_sent: Boolean(data.email_sent),
        already_exists: Boolean(data.already_exists),
      });
      navigate("/cv-ats/merci");
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Ta demande n'est pas partie.");
    } finally {
      setSubmitting(false);
    }
  };

  const focusForm = () => {
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    const input = formRef.current?.querySelector<HTMLInputElement>("input[name='first_name']");
    window.setTimeout(() => input?.focus(), 360);
    trackMetaCustomEvent("CVATSFinalCtaClick", { content_name: GUIDE_CONTENT_NAME });
  };

  const trackWhatsappClick = (buttonLocation: string) => {
    try {
      trackMetaCustomEvent("whatsapp_cta_click", {
        content_name: GUIDE_CONTENT_NAME,
        button_location: buttonLocation,
      });
    } catch (error) {
      logWhatsappTrackingFailure(error);
    }

    trackWhatsappEvent(buttonLocation);
  };

  return (
    <div className="cvats-page" data-capcarriere-cvats-build={CVATS_BUILD_MARKER}>
      <header className="cvats-header">
        <LogoMark />
        <nav className="cvats-header__nav" aria-label="Navigation CapCarrière">
          <a href={WHATSAPP_URL} target="_blank" rel="noreferrer" onClick={() => trackWhatsappClick("header")}>
            Recevoir le guide
          </a>
        </nav>
      </header>

      <main>
        <section className="cvats-hero" aria-labelledby="cvats-title">
          <div className="cvats-hero__copy">
            <div className="cvats-eyebrow">Guide gratuit · WhatsApp ou e-mail</div>
            <h1 id="cvats-title">Tu envoies ton CV et personne ne répond ? Voici pourquoi, et quoi faire.</h1>
            <p className="cvats-guideName">Guide gratuit : « Votre CV mérite d'être lu »</p>
            <p className="cvats-hero__subtitle">
              Souvent, le problème vient du CV : le recruteur ou son logiciel n'y trouve pas ce qu'il cherche. Ce guide te montre ce qui bloque et comment le corriger.
            </p>
            <ul className="cvats-checklist" aria-label="Ce que le guide t'apprend">
              {HERO_BULLETS.map((item) => (
                <li key={item.text}>
                  <SvgIcon name={item.icon} />
                  <span>{item.text}</span>
                </li>
              ))}
            </ul>
            <div className="cvats-hero__actions">
              <a
                className="cvats-primaryBtn cvats-whatsappBtn"
                href={WHATSAPP_URL}
                target="_blank"
                rel="noreferrer"
                onClick={() => trackWhatsappClick("hero")}
              >
                Recevoir le guide sur WhatsApp
              </a>
              <button className="cvats-emailLink" type="button" onClick={focusForm}>
                Je préfère le recevoir par e-mail
              </button>
              <span>Gratuit. Tu te désinscris quand tu veux.</span>
            </div>
          </div>

          <div className="cvats-hero__visual">
            <picture>
              <source srcSet="/cv-ats-hero-positive.jpg" media="(max-width: 768px)" />
              <img
                src="/cv-ats-hero-positive.jpg"
                alt="Candidate souriante préparant sa candidature avec CapCarrière"
                width="720"
                height="900"
                loading="eager"
                fetchPriority="high"
              />
            </picture>
          </div>
        </section>

        <section className="cvats-emailSection" aria-labelledby="cvats-email-title">
          <div className="cvats-emailSection__copy">
            <span className="cvats-section__eyebrow">Par e-mail</span>
            <h2 id="cvats-email-title">Recevoir le guide par e-mail</h2>
            <p>Écris ton prénom et ton adresse, et ouvre ta boîte.</p>
          </div>

          <form id="cvats-guide-form" ref={formRef} className="cvats-form" onSubmit={handleSubmit} noValidate>
            <div className="cvats-form__badge">E-mail · Sans carte bancaire</div>
            <h2>Guide gratuit : « Votre CV mérite d'être lu »</h2>
            <label>
              Prénom
              <input
                className={errors.first_name ? "is-error" : ""}
                type="text"
                name="first_name"
                autoComplete="given-name"
                placeholder="Ton prénom"
                value={form.first_name}
                onChange={(event) => setForm((prev) => ({ ...prev, first_name: event.target.value }))}
                aria-invalid={Boolean(errors.first_name)}
              />
              {errors.first_name && <span className="cvats-field-error">{errors.first_name}</span>}
            </label>
            <label>
              Email
              <input
                className={errors.email ? "is-error" : ""}
                type="email"
                name="email"
                autoComplete="email"
                placeholder="ton@email.com"
                value={form.email}
                onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
                aria-invalid={Boolean(errors.email)}
              />
              {errors.email && <span className="cvats-field-error">{errors.email}</span>}
            </label>
            <button className="cvats-primaryBtn" type="submit" disabled={submitting || supabaseConfigError}>
              {submitting ? "Envoi en cours…" : "Recevoir le guide par e-mail"}
            </button>
            <p className="cvats-microcopy">
              Gratuit. Tu te désinscris quand tu veux.
            </p>
            {supabaseConfigError && (
              <div className="cvats-errorBox" role="status">
                {SUPABASE_FRONTEND_CONFIG_MESSAGE}
              </div>
            )}
            {serverError && (
              <div className="cvats-errorBox" role="status">
                {serverError}
              </div>
            )}
          </form>
        </section>

        <section className="cvats-section cvats-value" aria-labelledby="cvats-value-title">
          <div className="cvats-section__header">
            <span className="cvats-section__eyebrow">Ce que tu vas corriger</span>
            <h2 id="cvats-value-title">Trouve ce qui bloque et corrige l'essentiel</h2>
            <p>
              Le guide te montre ce qui gêne la lecture de ton CV, par une personne ou par un logiciel.
            </p>
          </div>
          <div className="cvats-value__grid">
            {VALUE_CARDS.map((card) => (
              <article className="cvats-valueCard" key={card.title}>
                <div className="cvats-valueCard__icon">
                  <SvgIcon name={card.icon} />
                </div>
                <h3>{card.title}</h3>
                <p>{card.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="cvats-section cvats-problem" aria-labelledby="cvats-problem-title">
          <div className="cvats-problem__copy">
            <span className="cvats-section__eyebrow">Le vrai problème</span>
            <h2 id="cvats-problem-title">Ton parcours n'est pas forcément en cause</h2>
            <p>
              Tu as peut-être ce qu'il faut pour le poste. Si ton CV est difficile à lire, le recruteur passe au suivant avant de l'avoir compris.
            </p>
            <blockquote>
              Beaucoup de candidatures envoyées, peu de réponses.
            </blockquote>
          </div>
          <aside className="cvats-problemCard" aria-label="Ce qui bloque souvent la lecture d'un CV">
            <h3>Ce qui bloque souvent la lecture d'un CV</h3>
            <ul>
              {PROBLEM_ITEMS.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </aside>
        </section>

        <section className="cvats-section cvats-guideContent" aria-labelledby="cvats-guide-content-title">
          <div className="cvats-section__header">
            <span className="cvats-section__eyebrow">Dans le guide</span>
            <h2 id="cvats-guide-content-title">Ce qu'il y a dans le guide</h2>
          </div>
          <div className="cvats-guide-grid">
            {GUIDE_CARDS.map((card) => (
              <article key={card.title}>
                <h3>{card.title}</h3>
                <p>{card.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="cvats-section cvats-different" aria-labelledby="cvats-different-title">
          <span className="cvats-section__eyebrow">Pour qui est ce guide</span>
          <h2 id="cvats-different-title">Pensé pour les candidats francophones</h2>
          <p>
            Tu postules à Abidjan, à Dakar, à Paris ou à Montréal ? Les conseils sont simples et servent partout.
          </p>
        </section>

        <section className="cvats-section cvats-ecosystem" aria-labelledby="cvats-ecosystem-title">
          <div className="cvats-ecosystem__copy">
            <h2 id="cvats-ecosystem-title">
              Le CV est prêt ? JobRadar te trouve les offres.
            </h2>
            <p>
              Les offres d'emploi de plusieurs pays, réunies chaque matin. Tu les lis et tu postules gratuitement.
            </p>
          </div>
          <aside className="cvats-jobradarCard">
            <h3>JobRadar</h3>
            <p>Les nouvelles offres de ton métier par e-mail, chaque matin</p>
            <a href={JOBRADAR_FEED_PATH}>Voir les offres →</a>
          </aside>
        </section>

        <section className="cvats-finalCta" aria-labelledby="cvats-final-title">
          <div>
            <h2 id="cvats-final-title">Avant ta prochaine candidature, vérifie ton CV.</h2>
            <p>Le guide est gratuit. Choisis WhatsApp ou l'e-mail.</p>
          </div>
          <a
            className="cvats-finalCta__button"
            href={WHATSAPP_URL}
            target="_blank"
            rel="noreferrer"
            onClick={() => trackWhatsappClick("final_cta")}
          >
            Recevoir le guide sur WhatsApp
          </a>
          <button type="button" className="cvats-finalCta__email" onClick={focusForm}>
            Je préfère le recevoir par e-mail
          </button>
          <span>Gratuit. Tu te désinscris quand tu veux.</span>
        </section>

        <section className="cvats-section cvats-faq" aria-label="Questions fréquentes">
          <h2>Questions fréquentes</h2>
          {FAQ_ITEMS.map((item, index) => (
            <details className="faq-item" key={item.question} open={index === 0}>
              <summary className="faq-question">
                {item.question}
                <ChevronIcon />
              </summary>
              <p className="faq-answer">{item.answer}</p>
            </details>
          ))}
        </section>
      </main>

      <footer className="cvats-footer">
        <div className="cvats-footer__inner">
          <LogoMark />
          <nav aria-label="Liens utiles">
            <a href="/privacy">Politique de confidentialité</a>
            <a href="mailto:contact@go4jobapp.com?subject=Désinscription">Se désinscrire</a>
          </nav>
          <p>© {new Date().getFullYear()} Global Dreams & Co. Tous droits réservés.</p>
        </div>
      </footer>
    </div>
  );
}

