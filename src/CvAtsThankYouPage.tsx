import { useMemo, useState, type FormEvent } from "react";

import capCarriereLogo from "./assets/capcarriere-logo.png";
import { supabase, supabaseConfigError } from "./lib/supabaseClient";
import { trackMetaCustomEvent } from "./lib/metaPixel";
import { usePageMeta } from "./lib/usePageMeta";
import "./CvAtsLandingPage.css";

type QualificationStatus =
  | "active_search"
  | "new_graduate"
  | "employed_better_opportunity"
  | "career_change"
  | "watching_opportunities";

type QualificationResponse = {
  ok?: boolean;
  error?: string;
  message?: string;
};

const OPTIONS: Array<{ value: QualificationStatus; label: string }> = [
  { value: "active_search", label: "Je cherche activement un emploi" },
  { value: "new_graduate", label: "Je suis jeune diplômé(e)" },
  { value: "employed_better_opportunity", label: "Je suis salarié(e) et je cherche une meilleure opportunité" },
  { value: "career_change", label: "Je suis en reconversion" },
  { value: "watching_opportunities", label: "Je regarde simplement les opportunités" },
];

const JOBRADAR_FEED_PATH = "/jobradar/feed";
const CVATS_BUILD_MARKER = "cv-ats-111d3c0-plus";
const SUPABASE_FRONTEND_CONFIG_MESSAGE =
  "Ta réponse ne peut pas être enregistrée pour le moment. Tu peux aller voir les offres.";

function getLeadId() {
  try {
    return sessionStorage.getItem("cv_ats_lead_id") || "";
  } catch {
    return "";
  }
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

export default function CvAtsThankYouPage() {
  // CapCarriere est en pause (decembre 2026) : la page reste en ligne pour
  // les liens deja partages, mais hors de l'index des moteurs.
  usePageMeta({
    title: "Merci",
    description: "Guide gratuit CapCarrière pour rendre ton CV lisible par les logiciels de recrutement.",
    path: "/cv-ats/merci",
    noindex: true,
  });
  const leadId = useMemo(() => getLeadId(), []);
  const [selected, setSelected] = useState<QualificationStatus | "">("");
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<"idle" | "success" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage(null);

    if (!leadId) {
      setStatus("error");
      setMessage("Ta réponse ne peut pas être enregistrée ici. Tu peux aller voir les offres.");
      return;
    }

    if (!selected) {
      setStatus("error");
      setMessage("Choisis une réponse, ou va voir les offres.");
      return;
    }

    if (supabaseConfigError) {
      setStatus("error");
      setMessage(SUPABASE_FRONTEND_CONFIG_MESSAGE);
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase.functions.invoke<QualificationResponse>(
        "update-cv-ats-lead-qualification",
        {
          body: {
            lead_id: leadId,
            job_search_status: selected,
          },
        },
      );

      if (error || !data?.ok) {
        throw new Error(data?.message || data?.error || error?.message || "qualification_failed");
      }

      setStatus("success");
      setMessage("Merci, c'est noté.");
      trackMetaCustomEvent("CVATSQualificationCompleted", { job_search_status: selected });
    } catch {
      setStatus("error");
      setMessage("Ta réponse n'est pas enregistrée. Tu peux aller voir les offres.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleJobRadarClick = () => {
    trackMetaCustomEvent("CVATSJobRadarClick", { destination: JOBRADAR_FEED_PATH });
  };

  return (
    <div className="cvats-page cvats-thanks" data-capcarriere-cvats-build={CVATS_BUILD_MARKER}>
      <header className="cvats-header">
        <LogoMark />
      </header>

      <main className="cvats-thanks__grid">
        <section className="cvats-thanks__intro">
          <div className="cvats-eyebrow">C'est fait</div>
          <h1>Ton guide est en route</h1>
          <p>Regarde ta boîte mail dans quelques minutes, et aussi dans les indésirables.</p>
        </section>

        <section className="cvats-qualification" aria-labelledby="cvats-qualification-title">
          <div className="cvats-section__header">
            <span className="cvats-section__eyebrow">Une dernière chose</span>
            <h2 id="cvats-qualification-title">Où en es-tu dans ta recherche ?</h2>
            <p>
              Ta réponse nous aide à t'envoyer les bons conseils.
            </p>
          </div>
          <form onSubmit={handleSubmit}>
            <div className="cvats-options">
              {OPTIONS.map((option) => (
                <label key={option.value} className="cvats-option">
                  <input
                    type="radio"
                    name="job_search_status"
                    value={option.value}
                    checked={selected === option.value}
                    onChange={() => setSelected(option.value)}
                    disabled={!leadId || status === "success"}
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>
            <button
              className="cvats-primaryBtn"
              type="submit"
              disabled={submitting || !leadId || status === "success" || supabaseConfigError}
            >
              {submitting ? "Validation..." : "Envoyer ma réponse"}
            </button>
            {supabaseConfigError && <div className="cvats-softNote">{SUPABASE_FRONTEND_CONFIG_MESSAGE}</div>}
            {!leadId && (
              <div className="cvats-softNote">
                On ne peut pas noter ta réponse ici, mais ton guide arrive.
              </div>
            )}
            {message && (
              <div className={status === "success" ? "cvats-successBox" : "cvats-errorBox"} role="status">
                {message}
              </div>
            )}
          </form>
        </section>

        <section className="cvats-nextStep">
          <h2>Et maintenant, les offres</h2>
          <p>
            JobRadar réunit chaque matin les offres de plusieurs pays. Tu les lis et tu postules gratuitement.
          </p>
          <a className="cvats-secondaryBtn" href={JOBRADAR_FEED_PATH} onClick={handleJobRadarClick}>
            Voir les offres
          </a>
          <div className="cvats-tip">
            En attendant, fais ce test : donne ton CV à quelqu'un pendant 30 secondes, et demande-lui ce que tu sais faire.
          </div>
        </section>
      </main>
    </div>
  );
}
