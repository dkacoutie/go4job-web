import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { EmptyState } from "./components/GuidedUI";
import {
  fetchDigestDetail,
  formatDigestDate,
  isDigestItemExpired,
  type JobRadarDigestItem,
  type JobRadarDigestRun,
} from "./lib/jobradarDigests";
import { useSession } from "./lib/useSession";
import { markDigestSeen } from "./lib/digestSeen";
import { cleanJobTitle } from "./lib/publicJobFormat";
import "./JobRadarDigestsPage.css";

const GENERIC_SERVER_ERROR = "Une erreur temporaire est survenue. Réessaie dans quelques instants.";

function locationText(item: JobRadarDigestItem) {
  const company = cleanJobTitle(item.title, item.company_name).company;
  return [company, item.location || item.country].filter(Boolean).join(" · ");
}

export default function JobRadarDigestDetailPage() {
  const navigate = useNavigate();
  const { runId } = useParams();
  const { session, loading } = useSession();
  const userId = session?.user?.id ?? null;

  const [run, setRun] = useState<JobRadarDigestRun | null>(null);
  const [items, setItems] = useState<JobRadarDigestItem[]>([]);
  const [busy, setBusy] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showClosed, setShowClosed] = useState(false);

  useEffect(() => {
    if (!loading && !session) navigate("/auth", { replace: true });
  }, [loading, session, navigate]);

  const load = useCallback(async () => {
    if (!userId || !runId) return;

    setBusy(true);
    setErrorMsg(null);

    try {
      const data = await fetchDigestDetail(userId, runId);
      setRun(data.run);
      setItems(data.items);
      if (data.run) markDigestSeen(userId, data.run.id);
    } catch {
      setErrorMsg(GENERIC_SERVER_ERROR);
    } finally {
      setBusy(false);
    }
  }, [userId, runId]);

  useEffect(() => {
    if (!loading && userId && runId) {
      const timer = window.setTimeout(() => {
        void load();
      }, 0);

      return () => {
        window.clearTimeout(timer);
      };
    }
  }, [loading, userId, runId, load]);

  const openItems = items.filter((item) => !isDigestItemExpired(item));
  const closedItems = items.filter((item) => isDigestItemExpired(item));

  const renderItem = (item: JobRadarDigestItem, expired: boolean) => (
    <article key={item.id} className={`digests-item${expired ? " digests-item--closed" : ""}`}>
      <div className="digests-itemBody">
        <div className="digests-itemTop">
          <h2>{cleanJobTitle(item.title, item.company_name).title}</h2>
          {expired && <span className="digests-expired">Fermée</span>}
        </div>
        {locationText(item) && <p>{locationText(item)}</p>}
      </div>
      {item.job_id && !expired ? (
        <button
          type="button"
          className="btn btnPrimary digests-openJob"
          onClick={() => navigate(`/jobradar/jobs/${item.job_id}`)}
        >
          Voir l’offre
        </button>
      ) : null}
    </article>
  );

  return (
    <div className="digests-shell">
      <section className="digests-hero digests-hero--detail">
        <div>
          <button type="button" className="digests-back" onClick={() => navigate("/jobradar/digests")}>
            Retour
          </button>
          <div className="digests-eyebrow">Alerte reçue</div>
          <h1>{run ? `Tes offres du ${formatDigestDate(run.digest_date)}` : "Un instant…"}</h1>
          <p>
            {openItems.length > 0
              ? `${openItems.length} offre${openItems.length > 1 ? "s" : ""} encore ouverte${openItems.length > 1 ? "s" : ""}.`
              : "Aucune offre de cet envoi n'est encore ouverte."}
          </p>
        </div>
        <div className="digests-summary">
          <span>{busy ? "…" : openItems.length}</span>
          <small>{openItems.length > 1 ? "ouvertes" : "ouverte"}</small>
        </div>
      </section>

      {errorMsg && <div className="digests-error">{errorMsg}</div>}

      {busy ? (
        <div className="digests-panel">
          <div className="digests-loading">Un instant, on récupère les offres de cette alerte…</div>
        </div>
      ) : !run ? (
        <EmptyState
          title="Envoi introuvable"
          description="Cette sélection n'existe pas ou n'est pas accessible avec ton compte."
          primaryAction={{ label: "Voir mes alertes reçues", to: "/jobradar/digests" }}
          tone="info"
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="Aucune offre dans cette sélection"
          description="Les offres de cet envoi ne sont plus gardées."
          primaryAction={{ label: "Voir mes offres", to: "/jobradar/feed" }}
          tone="neutral"
        />
      ) : (
        <div className="digests-items">
          {openItems.map((item) => renderItem(item, false))}
          {openItems.length === 0 && (
            <div className="digests-loading">
              Ces offres ont été retirées par leurs sites ou leur date limite est passée.{" "}
              <button type="button" className="digests-link" onClick={() => navigate("/jobradar/feed")}>
                Voir les offres du jour
              </button>
            </div>
          )}
          {closedItems.length > 0 && (
            showClosed ? (
              closedItems.map((item) => renderItem(item, true))
            ) : (
              <button type="button" className="digests-showOlder" onClick={() => setShowClosed(true)}>
                Voir les {closedItems.length} offre{closedItems.length > 1 ? "s" : ""} déjà fermée{closedItems.length > 1 ? "s" : ""}
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}
