import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { EmptyState } from "./components/GuidedUI";
import { fetchDigestRuns, formatDigestDate, type JobRadarDigestRun } from "./lib/jobradarDigests";
import { useSession } from "./lib/useSession";
import { ensureDigestSeenBaseline, isDigestSeen, markAllDigestsSeen } from "./lib/digestSeen";
import "./JobRadarDigestsPage.css";

const GENERIC_SERVER_ERROR = "Une erreur temporaire est survenue. Réessaie dans quelques instants.";

function channelLabel(channel: string) {
  if (channel.includes("whatsapp")) return "WhatsApp";
  if (channel.includes("email") || channel.includes("digest")) return "E-mail";
  return channel || "JobRadar";
}

type DigestGroup = { key: string; label: string; rows: JobRadarDigestRun[] };

function dayDiff(dateStr: string) {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return 999;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((today.getTime() - d.getTime()) / 86400000);
}

function groupRuns(rows: JobRadarDigestRun[]): DigestGroup[] {
  const groups: DigestGroup[] = [
    { key: "today", label: "Aujourd'hui", rows: [] },
    { key: "yesterday", label: "Hier", rows: [] },
    { key: "week", label: "Cette semaine", rows: [] },
    { key: "older", label: "Plus anciennes", rows: [] },
  ];
  for (const run of rows) {
    const diff = dayDiff(run.digest_date);
    const target = diff <= 0 ? groups[0] : diff === 1 ? groups[1] : diff < 7 ? groups[2] : groups[3];
    target.rows.push(run);
  }
  return groups.filter((g) => g.rows.length > 0);
}

/** Titre lisible : l'objet de l'e-mail sans la mention « + 5 offres pour toi ». */
function runTitle(run: JobRadarDigestRun) {
  if (run.channel.includes("whatsapp")) return "Offres envoyées sur WhatsApp";
  const subject = (run.subject || "").replace(/\s*\+\s*\d+\s*offres?\s*pour toi\s*$/i, "").trim();
  return subject || "Nouvelles offres pour toi";
}

function shortDate(value: string) {
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return formatDigestDate(value);
  return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
}

export default function JobRadarDigestsPage() {
  const navigate = useNavigate();
  const { session, loading } = useSession();
  const userId = session?.user?.id ?? null;

  const [rows, setRows] = useState<JobRadarDigestRun[]>([]);
  const [busy, setBusy] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showOlder, setShowOlder] = useState(false);
  const [seenVersion, setSeenVersion] = useState(0);

  useEffect(() => {
    if (!loading && !session) navigate("/auth", { replace: true });
  }, [loading, session, navigate]);

  const load = useCallback(async () => {
    if (!userId) return;

    setBusy(true);
    setErrorMsg(null);

    try {
      const data = await fetchDigestRuns(userId);
      ensureDigestSeenBaseline(userId);
      setRows(data);
    } catch {
      setErrorMsg(GENERIC_SERVER_ERROR);
    } finally {
      setBusy(false);
    }
  }, [userId]);

  useEffect(() => {
    if (!loading && userId) {
      const timer = window.setTimeout(() => {
        void load();
      }, 0);

      return () => {
        window.clearTimeout(timer);
      };
    }
  }, [loading, userId, load]);

  const seen = useMemo(() => {
    const map = new Map<string, boolean>();
    if (!userId) return map;
    for (const run of rows) map.set(run.id, isDigestSeen(userId, run.id, run.created_at));
    return map;
    // seenVersion relance le calcul après « Tout marquer comme lu »
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, userId, seenVersion]);

  const unseenCount = rows.filter((run) => !seen.get(run.id)).length;
  const groups = useMemo(() => groupRuns(rows), [rows]);
  const olderGroup = groups.find((g) => g.key === "older");
  const recentGroups = groups.filter((g) => g.key !== "older");

  const markAll = () => {
    if (!userId || rows.length === 0) return;
    const newest = rows.reduce((max, run) => (run.created_at > max ? run.created_at : max), rows[0].created_at);
    markAllDigestsSeen(userId, newest);
    setSeenVersion((v) => v + 1);
  };

  const renderRow = (run: JobRadarDigestRun) => {
    const isNew = !seen.get(run.id);
    return (
      <button
        key={run.id}
        type="button"
        className={`digests-row${isNew ? " digests-row--new" : ""}`}
        onClick={() => navigate(`/jobradar/digests/${run.id}`)}
      >
        <span className="digests-rowMain">
          <span className="digests-rowDate">
            {isNew && <span className="digests-newBadge">Nouveau</span>}
            {shortDate(run.digest_date)} · {channelLabel(run.channel)}
          </span>
          <span className="digests-rowTitle">{runTitle(run)}</span>
        </span>
        <span className="digests-rowMeta">
          <span>
            {run.job_count} offre{run.job_count > 1 ? "s" : ""}
          </span>
          <small aria-hidden="true">›</small>
        </span>
      </button>
    );
  };

  return (
    <div className="digests-shell">
      <section className="digests-hero">
        <div>
          <h1>Mes alertes reçues</h1>
          <p>Les offres que JobRadar t'a envoyées, les plus récentes en premier. Retrouve-les ici même si tu n'as pas ouvert l'e-mail.</p>
        </div>
        {!busy && rows.length > 0 && (
          <div className="digests-summary" aria-live="polite">
            <span>{unseenCount}</span>
            <small>{unseenCount > 1 ? "nouvelles" : "nouvelle"}</small>
          </div>
        )}
      </section>

      {errorMsg && <div className="digests-error" role="alert">{errorMsg}</div>}

      {busy ? (
        <div className="digests-panel">
          <div className="digests-loading">Un instant, on récupère tes alertes reçues…</div>
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title="Aucune alerte reçue pour l'instant"
          description="Dès que de nouvelles offres correspondent à ton alerte, JobRadar te les envoie par e-mail et tu les retrouves ici. Pas encore d’alerte ? Crée-la en une minute."
          primaryAction={{ label: "Voir mes offres", to: "/jobradar/feed" }}
          secondaryAction={{ label: "Créer ou régler mon alerte", to: "/jobradar/alerts" }}
          tone="info"
        />
      ) : (
        <>
          {unseenCount > 0 && (
            <div className="digests-toolbar">
              <button type="button" className="digests-markAll" onClick={markAll}>
                Tout marquer comme lu
              </button>
            </div>
          )}

          {recentGroups.map((group) => (
            <section key={group.key} className="digests-group" aria-label={group.label}>
              <h2 className="digests-groupTitle">{group.label}</h2>
              <div className="digests-list">{group.rows.map(renderRow)}</div>
            </section>
          ))}

          {olderGroup && (
            <section className="digests-group" aria-label={olderGroup.label}>
              {recentGroups.length > 0 && !showOlder ? (
                <button type="button" className="digests-showOlder" onClick={() => setShowOlder(true)}>
                  Voir les alertes plus anciennes ({olderGroup.rows.length})
                </button>
              ) : (
                <>
                  <h2 className="digests-groupTitle">{olderGroup.label}</h2>
                  <div className="digests-list">{olderGroup.rows.map(renderRow)}</div>
                </>
              )}
            </section>
          )}

          <p className="digests-foot">
            Les 50 derniers envois s’affichent ici. Pour changer ce que tu reçois,{" "}
            <button type="button" className="digests-link" onClick={() => navigate("/jobradar/alerts")}>
              règle tes alertes
            </button>
            .
          </p>
        </>
      )}
    </div>
  );
}
