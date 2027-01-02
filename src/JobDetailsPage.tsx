import { useEffect, useMemo, useState, type MouseEvent } from "react";
import { cleanJobTitle } from "./lib/publicJobFormat";
import { codeDuPays } from "./lib/telephone";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { supabase } from "./lib/supabaseClient";
import { useSession } from "./lib/useSession";
import { usePass } from "./lib/usePass";
import { trackApplicationStarted } from "./lib/analytics";
import { findDirectApply, lierMotPostuler, sansLienPostuler, stripHtmlToText } from "./lib/jobDescriptionFormat";
import { formatJobDescription } from "./lib/jobDescriptionPolish";
import { CompanyAvatar } from "./components/CompanyAvatar";
import { ReadyApplicationPanel, VerifiedOfferBadge } from "./components/ready/ReadyApplicationPanel";
import ApplyBox from "./components/apply/ApplyBox";
import StickyApply from "./components/apply/StickyApply";
import OffresProches, { BandeauFermee } from "./components/apply/OffreFermee";
import ApresPostuler from "./components/apply/ApresPostuler";
import { useApresPostuler } from "./components/apply/useApresPostuler";
import { allerAPostuler, useCandidature } from "./components/apply/useCandidature";
import { etapesPostuler, oublierDepart } from "./lib/applySteps";
import { limitePassee, lireConsignes } from "./lib/applyGuide";
import { compterEssaiNumero } from "./lib/quickAlert";
import { siteLabel } from "./lib/sourceLabel";
import { RegionLockNotice } from "./components/job/RegionLockNotice";
import { getAccountRequired } from "./lib/accountRequired";
import { getRegionLock } from "./lib/regionLock";
import ShareJobButton from "./components/share/ShareJobButton";
import WhatsAppChannelButton from "./components/WhatsAppChannelButton";
import ReportJobButton from "./components/report/ReportJobButton";
import { isVerifiedOffer } from "./lib/readyApplication";
import "./JobDetailsPage.css";
import { countRecruiterOfferView } from "./lib/recruiterOffers";
import VerifiedRecruiterBadge from "./components/recruiter/VerifiedRecruiterBadge";

type ApplicationStatus =
  | "saved"
  | "queued"
  | "in_progress"
  | "submitted"
  | "sent"
  | "withdrawn"
  | "retired"
  | "expired"
  | "failed";

type JobRow = {
  id: string;
  title?: string | null;
  company_name?: string | null;
  location?: string | null;
  country?: string | null;
  remote_type?: string | null;

  apply_url?: string | null;
  source_url?: string | null;

  description_text?: string | null;
  description_html?: string | null;
  official_desc?: string | null;
  desc_source?: string | null;
  desc_quality?: number | null;
  desc_updated_at?: string | null;
  desc_last_error?: string | null;

  ai_description?: string | null;
  ai_description_model?: string | null;
  ai_description_updated_at?: string | null;
  ai_description_quality?: number | null;
  ai_description_status?: string | null;
  ai_description_error?: string | null;

  job_json?: Record<string, unknown> | null;

  sort_at?: string | null;
  published_at?: string | null;
  posted_at?: string | null;
  scraped_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
};

type AppRow = {
  id: number;
  job_id: string;
  status: ApplicationStatus;
  created_at: string | null;
  submitted_at?: string | null;
  error_message?: string | null;
};

const MIN_DESC_LEN = 400;
type ApplyOpenMode = "new-tab" | "same-tab";

function isUuid(v: unknown): v is string {
  return (
    typeof v === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v)
  );
}

function safeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("/") || trimmed.startsWith("\\") || trimmed.startsWith("#")) return null;

  const candidate = /^[a-z][a-z\d+\-.]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    const u = new URL(candidate);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.toString();
  } catch {
    return null;
  }
}

function safeHostLabel(raw: string | null): string | null {
  try {
    if (!raw) return null;
    const u = new URL(raw);
    return u.hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function statusLabel(s: ApplicationStatus) {
  switch (s) {
    case "saved":
    case "queued":
    case "in_progress":
    case "failed":
      return "Pas encore envoyée";
    case "submitted":
    case "sent":
      return "Envoyée par toi";
    case "withdrawn":
    case "retired":
      return "Retirée";
    case "expired":
      return "Expirée";
    default:
      return s;
  }
}

function statusClass(s: ApplicationStatus) {
  return s === "saved"
    ? "chipQueued"
    : s === "queued"
    ? "chipQueued"
    : s === "in_progress"
    ? "chipInProgress"
    : s === "submitted" || s === "sent"
    ? "chipSubmitted"
    : "chipFailed";
}

function firstDate(job: JobRow) {
  const candidates = [
    job.published_at,
    job.posted_at,
    job.sort_at,
    job.scraped_at,
    job.created_at,
    job.updated_at,
  ].filter(Boolean) as string[];

  for (const d of candidates) {
    const t = Date.parse(d);
    if (!Number.isNaN(t)) return new Date(t);
  }
  return null;
}

/**
 * Sanitizer pour le HTML de description d'offre, issu de sources scrapées
 * externes non fiables. Remplace un sanitizer maison (retrait de balises
 * script/style/iframe, attributs "on..." et schémas javascript:/data:
 * uniquement, qui ne couvrait pas des vecteurs XSS connus comme style avec
 * expression(), srcdoc, SVG/MathML,
 * <base>, xlink:href ou les entités encodées) par DOMPurify, une librairie
 * dédiée et maintenue. Liste blanche restreinte au balisage réellement utile
 * pour une description de poste (texte, listes, tableaux, liens).
 */
function pickFirstString(value: unknown, keys: string[]): string | null {
  if (!value || typeof value !== "object") return null;
  const obj = value as Record<string, unknown>;
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return null;
}

function extractDescFromJobJson(jobJson?: Record<string, unknown> | null) {
  if (!jobJson) return { html: "", text: "" };

  const direct = pickFirstString(jobJson, [
    "description_html",
    "description",
    "description_text",
    "content",
    "job_description",
    "details",
    "summary",
    "body",
  ]);

  const nestedJob = (jobJson as Record<string, unknown>)?.job;
  const nested = pickFirstString(nestedJob, [
    "description_html",
    "description",
    "description_text",
    "content",
    "job_description",
    "details",
    "summary",
    "body",
  ]);

  const raw = (direct ?? nested ?? "").trim();
  if (!raw) return { html: "", text: "" };

  const looksLikeHtml = /<[^>]+>/.test(raw);
  return looksLikeHtml ? { html: raw, text: "" } : { html: "", text: raw };
}

export default function JobDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { session, loading } = useSession();
  const { hasAccess, isLoadingPass } = usePass();
  const allowPremium = hasAccess && !isLoadingPass;
  const GENERIC_SERVER_ERROR = "Ça n'a pas marché cette fois. Réessaie dans une minute.";
  const DETAILS_GATE_MESSAGE = "Choisis un pass pour accéder à l’offre complète.";
  const userId = session?.user?.id ?? null;

  const [job, setJob] = useState<JobRow | null>(null);
  const [app, setApp] = useState<AppRow | null>(null);

  const [busy, setBusy] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [autoApplyKey, setAutoApplyKey] = useState<string | null>(null);

  const srcUrl = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return safeExternalUrl(params.get("src"));
  }, [location.search]);

  const shouldAutoApply = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return params.get("action") === "apply";
  }, [location.search]);

  const similarQuery = useMemo(() => {
    if (job?.title) return job.title;
    return safeHostLabel(srcUrl);
  }, [job, srcUrl]);

  useEffect(() => {
    if (!loading && !session) navigate("/auth", { replace: true });
  }, [loading, session, navigate]);

  // Vue comptée pour les offres déposées dans l'espace recruteur.
  useEffect(() => {
    if (id && isUuid(id)) countRecruiterOfferView(id);
  }, [id]);

  const load = async (isActive: () => boolean = () => true) => {
    if (!id) return;

    if (!isUuid(id)) {
      if (!isActive()) return;
      setJob(null);
      setApp(null);
      setBusy(false);
      setErrorMsg(null);
      return;
    }

    if (!isActive()) return;
    // Rechargement de la meme offre (le pass vient d'etre confirme) : on garde
    // l'offre affichee au lieu de repasser par "Chargement de l'offre".
    if (!job || job.id !== id) setBusy(true);
    setErrorMsg(null);

    try {
      // Finalisation activation/paiement (24/07/2026) : ces champs (lien de
      // candidature, description complète, IA) sont la valeur réservée au
      // pass. Avant ce correctif, ils étaient TOUJOURS récupérés du serveur
      // pour n'importe quel compte, y compris gratuit, et seul l'affichage
      // (allowPremium ? ... : ...) les cachait — un compte gratuit pouvait
      // les lire directement dans l'onglet réseau du navigateur. On ne
      // demande plus ces champs au serveur du tout pour un compte sans pass
      // actif, plutôt que de les recevoir et de juste ne pas les afficher.
      const premiumFields = allowPremium
        ? `,
          apply_url,
          source_url,
          description_text,
          description_html,
          official_desc,
          desc_source,
          desc_quality,
          desc_updated_at,
          desc_last_error,
          ai_description,
          ai_description_model,
          ai_description_updated_at,
          ai_description_quality,
          ai_description_status,
          ai_description_error,
          job_json`
        : "";
      // Les deux lectures partent en meme temps (avant : l'une apres l'autre),
      // pour que l'offre et le bloc "candidature prete" s'affichent plus vite.
      const jobQuery = supabase
        .from("jobs")
        .select(
          `
          id,
          title,
          company_name,
          location,
          country,
          remote_type,
          sort_at,
          published_at,
          posted_at,
          scraped_at,
          created_at,
          updated_at${premiumFields}
        `
        )
        .eq("id", id)
        .maybeSingle();
      const appQuery = userId
        ? supabase
            .from("applications")
            .select("id, job_id, status, created_at, submitted_at, error_message")
            .eq("user_id", userId)
            .eq("job_id", id)
            .maybeSingle()
        : null;

      const [jRes, aRes] = await Promise.all([jobQuery, appQuery]);
      if (jRes.error) throw jRes.error;
      if (aRes?.error) throw aRes.error;
      if (isActive()) {
        setJob((jRes.data ?? null) as JobRow | null);
        setApp(aRes ? ((aRes.data ?? null) as AppRow | null) : null);
      }
    } catch {
      if (isActive()) setErrorMsg(GENERIC_SERVER_ERROR);
    } finally {
      if (isActive()) setBusy(false);
    }
  };

  useEffect(() => {
    // On n'attend plus le statut du pass pour afficher l'offre (il pouvait
    // prendre plusieurs secondes) : on charge d'abord les champs publics, puis
    // les champs du pass une fois l'acces confirme (allowPremium passe a vrai
    // et relance ce chargement). Un compte gratuit ne recoit toujours jamais
    // les champs reserves au pass.
    if (loading || !id) return;
    let active = true;
    load(() => active);
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, id, userId, allowPremium]);

  const date = useMemo(() => (job ? firstDate(job) : null), [job]);

  const applyLink = useMemo(() => {
    if (!job) return null;
    return safeExternalUrl(job.apply_url) ?? safeExternalUrl(job.source_url);
  }, [job]);

  // Toujours visible, même quand le bouton écrit directement au recruteur.
  const annonceOrigine = safeExternalUrl(job?.source_url) ?? applyLink;

  const similarLink = useMemo(() => {
    if (!similarQuery) return "/jobradar/feed";
    return `/jobradar/feed?q=${encodeURIComponent(similarQuery)}`;
  }, [similarQuery]);

  const desc = useMemo(() => {
    const officialText = (job?.official_desc ?? "").trim();
    const text = officialText || (job?.description_text ?? "").trim();
    const htmlRaw = (job?.description_html ?? "").trim();
    const jsonDesc = extractDescFromJobJson(job?.job_json ?? null);

    // 20/12/2026 : même mise en forme que la fiche publique (bandeau de la
    // source et titre répété retirés, emojis et tableaux de mise en page rangés).
    const ctx = {
      title: job?.title ?? null,
      company: job?.company_name || cleanJobTitle(job?.title, job?.company_name).company,
      location: job?.location ?? null,
      contract: null,
      sourceName: safeHostLabel(job?.source_url ?? job?.apply_url ?? null) || null,
    };
    const htmlSource = htmlRaw || jsonDesc.html || "";
    const htmlFormatted = htmlSource ? formatJobDescription(htmlSource, ctx) : { html: "", truncated: false };
    const html = htmlFormatted.html;
    const htmlText = html ? stripHtmlToText(html) : "";
    const jsonText = (jsonDesc.text ?? "").trim();

    const baseText = text || htmlText || jsonText;
    const baseLen = baseText.trim().length;

    const scrapedOk = baseLen >= MIN_DESC_LEN;
    const aiText = (job?.ai_description ?? "").trim();
    const aiOk = job?.ai_description_status === "ok" && aiText.length > 0;

    // Le HTML fourni par la source prime toujours (déjà structuré, on ne le
    // retouche pas). A défaut, on reconstruit une structure sûre à partir du
    // texte brut, sans jamais inventer de contenu absent du texte source.
    const textFormatted = !html && baseText ? formatJobDescription(baseText, ctx) : { html: "", truncated: false };
    const formattedFromText = textFormatted.html;
    const truncated = html ? htmlFormatted.truncated : textFormatted.truncated;

    return {
      scrapedOk,
      aiOk,
      baseText,
      html,
      formattedFromText,
      htmlLie: lierMotPostuler(html, null),
      texteLie: lierMotPostuler(formattedFromText, null),
      aiText,
      baseLen,
      truncated,
    };
  }, [job]);

  const directApply = useMemo(
    () => findDirectApply(desc.html || desc.formattedFromText, codeDuPays(job?.country)),
    [desc, job],
  );
  const titreCourt = useMemo(() => cleanJobTitle(job?.title, job?.company_name).title, [job]);
  // Consignes du recruteur près du bouton, et e-mail prêt à partir (même bloc que la fiche publique).
  const guide = useMemo(
    () => lireConsignes(desc.scrapedOk ? desc.htmlLie || desc.texteLie : "", directApply, titreCourt),
    [desc, directApply, titreCourt],
  );
  const candidature = useCandidature(guide, directApply, titreCourt);
  const apres = useApresPostuler(id);
  // Date limite écrite dans l'annonce et déjà passée : plus rien ne pousse à postuler.
  const fermee = limitePassee(guide);

  async function postuler(openMode: ApplyOpenMode = "new-tab") {
    if (!id || !isUuid(id)) return;

    if (!userId) {
      navigate("/auth", { replace: true });
      return;
    }

    if (!allowPremium) {
      setErrorMsg("Un pass actif est requis pour accéder à cette fonctionnalité.");
      return;
    }

    if (!applyLink) {
      setErrorMsg("Cette offre n'a pas de lien pour postuler.");
      return;
    }

    // La redirection part immédiatement, avant tout appel réseau : sur
    // mobile, l'autorisation de navigation accordée par le clic ne survit
    // pas à un aller-retour réseau (contrairement à la plupart des
    // navigateurs desktop, plus tolérants). Sans ça, "même onglet" —
    // utilisé par l'ouverture automatique depuis une notification — se
    // bloquait silencieusement sur téléphone.
    // Moyen écrit dans l'annonce (e-mail, WhatsApp, formulaire) en premier.
    // S'il manque un choix (le poste, la ville), on montre d'abord le bloc « Postuler ».
    if (directApply && !candidature.href) {
      allerAPostuler();
      return;
    }
    const target = candidature.href ?? applyLink;
    if (openMode === "new-tab" && /^https?:/i.test(target)) {
      window.open(target, "_blank", "noopener,noreferrer");
    } else {
      window.location.assign(target);
    }
    noterCandidature();
  }

  // Une seule ligne par offre. L'écran se met à jour sans recharger la page.
  async function garderCandidature(status: ApplicationStatus, submitted_at: string | null) {
    const { data, error } = await supabase
      .from("applications")
      .upsert({ user_id: userId, job_id: id, status, submitted_at }, { onConflict: "user_id,job_id" })
      .select("id, job_id, status, created_at, submitted_at, error_message")
      .single();
    if (error) throw error;
    setApp(data as AppRow);
  }

  function noterCandidature() {
    compterEssaiNumero("reprise");
    apres.partir();
    if (!userId || !id) return;
    // Déjà envoyée : rouvrir l'annonce ne l'efface pas.
    if (app?.status === "submitted" || app?.status === "sent") return;
    setActionBusy(true);
    setErrorMsg(null);

    // Enregistrement de la candidature en tâche de fond : on ne bloque plus
    // la redirection sur cet appel, seulement le suivi/analytics.
    void (async () => {
      try {
        await garderCandidature("in_progress", null);
        trackApplicationStarted({ jobId: id });
      } catch {
        setErrorMsg(GENERIC_SERVER_ERROR);
      } finally {
        setActionBusy(false);
      }
    })();
  }

  useEffect(() => {
    const key = shouldAutoApply && id ? `${id}:${location.search}` : null;
    if (!key || fermee || autoApplyKey === key || busy || loading || isLoadingPass || !job || !userId) return;

    setAutoApplyKey(key);
    void postuler("same-tab");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldAutoApply, id, location.search, autoApplyKey, busy, loading, isLoadingPass, job, userId]);

  // « Comment postuler », depuis Mes candidatures : on arrive directement sur le bloc.
  const versPostuler = location.hash === "#postuler" && !busy && Boolean(job);
  useEffect(() => {
    if (!versPostuler) return;
    const attente = window.setTimeout(allerAPostuler, 150);
    return () => window.clearTimeout(attente);
  }, [versPostuler]);

  async function removeFromList() {
    if (!userId || !id || !isUuid(id) || !app) return;

    setActionBusy(true);
    setErrorMsg(null);

    try {
      const { error } = await supabase.from("applications").delete().eq("user_id", userId).eq("job_id", id);
      if (error) throw error;
      setApp(null);
      oublierDepart(id);
    } catch {
      setErrorMsg(GENERIC_SERVER_ERROR);
    } finally {
      setActionBusy(false);
    }
  }

  async function noterEnvoi(envoyee: boolean) {
    if (!userId || !id || !isUuid(id)) return;

    setActionBusy(true);
    setErrorMsg(null);

    try {
      await garderCandidature(envoyee ? "submitted" : "in_progress", envoyee ? new Date().toISOString() : null);
    } catch {
      setErrorMsg(GENERIC_SERVER_ERROR);
    } finally {
      setActionBusy(false);
    }
  }

  const descBadge = () => {
    if (!job) return null;
    if (desc.aiOk) {
      return (
        <span className="chip jd-src jd-srcAi">
          Description complétée par Ama (IA)
        </span>
      );
    }
    return null;
  };

  // Le mot « Postuler » des descriptions mène au même bouton que la page,
  // pour que la candidature soit suivie dans « Mes candidatures ».
  const texteAnnonce = (html: string) => (fermee ? sansLienPostuler(html) : html);

  const clicDescription = (e: MouseEvent<HTMLDivElement>) => {
    const lien = (e.target as HTMLElement).closest("a[data-postuler]");
    if (!lien) return;
    e.preventDefault();
    if (!actionBusy) void postuler();
  };

  const regionLock = job ? getRegionLock(job.apply_url, job.source_url) : null;
  const account = getAccountRequired(directApply?.href ?? applyLink);

  const source = siteLabel(job?.source_url ?? job?.apply_url);
  const sansTexte = !desc.scrapedOk && !desc.aiOk;
  const { label: applyLabel, etapes, enBref } = etapesPostuler({
    direct: directApply,
    account,
    aChoisir: guide.champs.some((champ) => champ.type !== "nom"),
    plusieursPieces: guide.aEnvoyer.length > 1 || guide.pieces.length > 1,
    sansTexte,
    site: source,
  });
  const envoyee = app?.status === "submitted" || app?.status === "sent";
  const demanderSuite = apres.visible || app?.status === "in_progress" || envoyee;

  const renderActions = () => (
    <div className="jd-actions jd-actions--bottom">
      <div className="jd-actionsRow">
        {!demanderSuite && !fermee && (
          <button className="btn btnGhost" disabled={actionBusy} onClick={apres.demander}>
            J’ai déjà envoyé ma candidature
          </button>
        )}

        {app && (
          <button className="btn btnGhost" disabled={actionBusy} onClick={removeFromList}>
            Retirer
          </button>
        )}
      </div>

      <button className="btn btnGhost" onClick={() => navigate("/jobradar/applications")}>
        Voir mes candidatures {"->"}
      </button>
    </div>
  );

  return (
    <div className="jd-shell">
      <main className="jd-main">
        <div className="jd-topbar">
          <button className="btn btnGhost" onClick={() => navigate(-1)}>
            {"<-"} Retour
          </button>
          <button className="btn btnGhost" onClick={() => navigate("/jobradar/feed")}>
            Offres pour moi {"->"}
          </button>
        </div>

        {errorMsg && <div className="jd-error" role="alert">{errorMsg}</div>}

        {busy ? (
          <div className="jd-empty">Un instant, on ouvre l'offre…</div>
        ) : !job ? (
          <div className="jd-missing">
            <div className="jd-missingTitle">Cette offre n'est plus disponible</div>
            <div className="jd-missingText">
              Le lien a peut-être expiré ou l'offre a été retirée.
            </div>
            <div className="jd-missingActions">
              <button className="btn btnPrimary" onClick={() => navigate("/jobradar/feed")}>
                Retour aux offres
              </button>
              <button className="btn btnGhost" onClick={() => navigate(similarLink)}>
                Voir des offres similaires
              </button>
              {srcUrl && (
                <a className="btn btnGhost" href={srcUrl} target="_blank" rel="noopener noreferrer">
                  Voir l'annonce d'origine
                </a>
              )}
            </div>
          </div>
        ) : (
          <section className="jd-card">
            <div className="jd-head">
              <div className="jd-headLeft">
                <CompanyAvatar
                  companyName={job.company_name}
                  applyUrl={job.apply_url}
                  sourceUrl={job.source_url}
                  avatarClassName="jd-avatar"
                  imgClassName="jd-avatarImg"
                />
                <div>
                  <h1 className="jd-title">{cleanJobTitle(job.title, job.company_name).title}</h1>
                  <div className="jd-sub">
                    {(job.company_name ?? "-") +
                      " | " +
                      (job.location ?? job.country ?? "-") +
                      (job.remote_type ? ` | ${job.remote_type}` : "")}
                  </div>
                  <VerifiedRecruiterBadge jobId={job.id} explain />
                </div>
              </div>

              <div className="jd-badges">
                {app && (
                  <span className={`chip chipStatus ${statusClass(app.status)}`}>
                    {statusLabel(app.status)}
                  </span>
                )}
                {date && <span className="chip jd-date">Publié : {date.toLocaleDateString("fr-FR")}</span>}
                {job &&
                  !fermee &&
                  isVerifiedOffer({
                    publishedAt: date ? date.toISOString() : null,
                    sourceName: safeHostLabel(job.source_url ?? job.apply_url ?? null) || null,
                    hasApplyChannel: Boolean(applyLink),
                  }) && <VerifiedOfferBadge />}
              </div>

              {allowPremium && applyLink && !fermee && (
                <button type="button" className="btn btnPrimary jd-postulerHaut" onClick={allerAPostuler}>
                  {applyLabel}
                </button>
              )}
            </div>

            {allowPremium ? (
              <>
            {fermee && (
              <>
                <BandeauFermee limite={guide.limite} annonce={srcUrl} />
                <OffresProches jobId={job.id} titre={titreCourt} pays={job.country ?? null} />
              </>
            )}

            {regionLock && !fermee && (
              <RegionLockNotice lock={regionLock} title={cleanJobTitle(job.title, job.company_name).title} company={job.company_name} />
            )}

            <div className="jd-body">

              <div className="jd-descMeta">
                {descBadge()}
                {desc.scrapedOk && job.desc_updated_at && (
                  <span className="jd-dateSmall">
                    Mis à jour le {new Date(job.desc_updated_at).toLocaleDateString("fr-FR")}
                  </span>
                )}
                {!desc.scrapedOk && desc.aiOk && job.ai_description_updated_at && (
                  <span className="jd-dateSmall">
                    Complétée le {new Date(job.ai_description_updated_at).toLocaleDateString("fr-FR")}
                  </span>
                )}
              </div>

              <div className="jd-desc">
                {desc.scrapedOk ? (
                  desc.html ? (
                    <div className="jd-html" onClick={clicDescription} dangerouslySetInnerHTML={{ __html: texteAnnonce(guide.bodyHtml || desc.htmlLie) }} />
                  ) : desc.formattedFromText ? (
                    <div className="jd-html" onClick={clicDescription} dangerouslySetInnerHTML={{ __html: texteAnnonce(guide.bodyHtml || desc.texteLie) }} />
                  ) : (
                    <div className="jd-descPlain">{desc.baseText}</div>
                  )
                ) : desc.aiOk ? (
                  <div style={{ whiteSpace: "pre-wrap" }}>{desc.aiText}</div>
                ) : (
                  <div className="jd-noDesc">
                    <p>
                      Le texte de cette offre est sur {source ?? "le site d'origine"}.{" "}
                      {applyLink && !fermee
                        ? "Lis-le en entier : il dit ce que le recruteur demande et où envoyer ton CV."
                        : ""}
                    </p>
                  </div>
                )}
              </div>

              {desc.scrapedOk && desc.truncated && !regionLock && applyLink && (
                <p className="jd-dateSmall">
                  Le site d’origine ne nous a transmis que le début de l’annonce.{" "}
                  <a href={applyLink} target="_blank" rel="noopener noreferrer nofollow">
                    Lire l’offre complète
                  </a>
                </p>
              )}

              {regionLock && ((desc.baseText ?? "").trim().endsWith("…") || desc.truncated) && (
                <p className="jd-dateSmall">
                  {regionLock.source} ne transmet que le début de l’annonce. Le texte complet est sur le site de l’employeur.
                </p>
              )}

              {!desc.scrapedOk && !desc.aiOk && applyLink && fermee && (
                <a className="btn btnGhost jd-sourceBtn" href={applyLink} target="_blank" rel="noreferrer">
                  Voir l'annonce d'origine
                </a>
              )}
            </div>

            {applyLink && !fermee && (
              <ApplyBox
                candidature={candidature}
                hrefSite={applyLink}
                label={applyLabel}
                etapes={etapes}
                onPostuler={noterCandidature}
              >
                {demanderSuite && (
                  <ApresPostuler
                    key={`${job.id}-${envoyee}`}
                    direct={directApply}
                    connecte
                    defiler={apres.defiler}
                    envoyee={envoyee}
                    occupe={actionBusy}
                    onEnvoyee={() => void noterEnvoi(true)}
                    onPasEnvoyee={() => void noterEnvoi(false)}
                    onMessage={() => document.getElementById("ma-candidature")?.scrollIntoView({ block: "start" })}
                  />
                )}
              </ApplyBox>
            )}

            {userId && job?.id && (
              <ReadyApplicationPanel
                jobId={job.id}
                userId={userId}
                applyLink={applyLink}
                offreFermee={fermee}
                direct={directApply}
                objetDemande={guide.objet.length > 0 ? candidature.objet : null}
                onEnvoyee={() => void noterEnvoi(true)}
              />
            )}
            {renderActions()}
            <ShareJobButton
              className="jd-share"
              job={{
                id: job.id,
                title: job.title ?? null,
                company_name: job.company_name ?? null,
                location: job.location ?? job.country ?? null,
              }}
              userId={userId}
            />
            {directApply?.kind !== "whatsapp" && !sansTexte && (
              <WhatsAppChannelButton place="offre_connecte" variant="lien" className="jd-waChannel" />
            )}
            {source && (
              <p className="jd-source">
                Source : {source}
                {directApply && !fermee && annonceOrigine && (
                  <>
                    {" · "}
                    <a href={annonceOrigine} target="_blank" rel="noopener noreferrer">
                      Voir l'annonce d'origine
                    </a>
                  </>
                )}
              </p>
            )}
            {applyLink && (
              <StickyApply
                depassee={fermee}
                label={applyLabel}
                href={directApply?.kind === "mail" || (directApply && !candidature.href) || account || regionLock || (sansTexte && !directApply) ? null : (candidature.href ?? applyLink)}
                enBref={enBref}
                onPostuler={noterCandidature}
              />
            )}
            <div className="jd-report">
              <ReportJobButton jobId={job.id} />
            </div>
              </>
            ) : isLoadingPass ? (
              <div className="jd-empty">Un instant, je vérifie ton accès…</div>
            ) : (
              <div className="jd-locked">
                <div className="jd-lockedTitle">Accès complet</div>
                <div className="jd-lockedText">{DETAILS_GATE_MESSAGE}</div>
                <button className="btn btnPrimary" onClick={() => navigate("/pass")}>
                  Voir les pass JobRadar
                </button>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
