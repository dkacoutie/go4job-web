import { useEffect, useMemo, useState } from "react";
import { cleanJobTitle } from "./lib/publicJobFormat";
import { useNavigate } from "react-router-dom";
import { supabase } from "./lib/supabaseClient";
import { useSession } from "./lib/useSession";
import { EmptyState } from "./components/GuidedUI";
import { useToast } from "./components/useToast";
import { ReadyApplicationsList } from "./components/ready/ReadyApplicationsList";
import "./ApplicationsPage.css";

// Statuts réellement écrits en base, tous chemins confondus :
// - save_job (RPC, bouton "Sauvegarder" du fil d'offres) écrit "saved"
// - JobDetailsPage écrit "in_progress" puis "submitted"
// - cette page écrit "queued" (remettre) et "retired" (retirer)
// - "withdrawn" et "failed" existent aussi en base (autres chemins plus
//   anciens). Le type ci-dessous couvre l'ensemble constaté en prod le
//   05/08/2026 (voir requête "select status, count(*) from applications
//   group by status") : sans ça, cette page ne reconnaissait que
//   queued/submitted/retired et laissait ~83% des lignes réelles
//   invisibles dans les onglets À postuler/Envoyées/Retirées (visibles
//   seulement sous "Tout").
type ApplicationStatus = "saved" | "queued" | "in_progress" | "submitted" | "retired" | "withdrawn" | "failed";

// Regroupe les statuts réels dans les 3 catégories affichées par les
// onglets. "saved" / "in_progress" / "failed" sont tous des variantes de
// "pas encore envoyée" -> À postuler. "withdrawn" est l'équivalent de
// "retired" écrit par d'autres chemins.
function statusBucket(s: ApplicationStatus): "queued" | "submitted" | "retired" {
  if (s === "submitted") return "submitted";
  if (s === "retired" || s === "withdrawn") return "retired";
  return "queued";
}

// Une offre close (retirée par le site d'origine ou expirée) ne reste pas
// dans À postuler : elle passe dans le bloc « Offres closes », puis la tâche
// de nuit jobradar_archiver_candidatures_closes l'archive au bout de 14 jours.
// Une candidature envoyée reste dans Envoyées (historique), marquée close.
function rowBucket(r: AppRow): "queued" | "submitted" | "retired" | "closed" {
  const b = statusBucket(r.status);
  if (b === "submitted") return "submitted";
  if (!r.offre_disponible) return "closed";
  return b;
}

// Recherche d'offres proches à partir du titre : la partie avant un tiret ou
// une parenthèse, trois mots au plus (un titre entier ne trouve presque rien).
function similarQueryFromTitle(title?: string | null) {
  const head = (title ?? "").split(/\s[–—-]\s|\(|\/|,/)[0] ?? "";
  const words = head
    .replace(/[^\p{L}\p{N}\s'’]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1)
    .slice(0, 3);
  return words.join(" ").trim();
}

function similarLink(title?: string | null) {
  const q = similarQueryFromTitle(title);
  return q ? `/jobradar/feed?q=${encodeURIComponent(q)}` : "/jobradar/feed";
}

function formatDateFr(value?: string | null) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
}

type JobMini = {
  id: string;
  title?: string | null;
  company_name?: string | null;
  location?: string | null;
  country?: string | null;
  remote_type?: string | null;

  // ✅ important pour “Soumettre”
  apply_url?: string | null;
  source_url?: string | null;

  created_at?: string | null;
  updated_at?: string | null;
};

type AppRow = {
  id: number;
  user_id: string;
  job_id: string;
  status: ApplicationStatus;
  created_at: string | null;
  submitted_at?: string | null;
  error_message?: string | null;
  jobs?: JobMini | null; // join
  offre_disponible: boolean;
  offre_close_le?: string | null;
};

// Ligne renvoyée par la fonction jobradar_mes_candidatures (voir la
// migration 20261216213000) : la table jobs ne laisse lire que les offres
// ouvertes, la fonction renvoie aussi le titre des offres closes.
type RpcRow = {
  id: number;
  job_id: string;
  status: ApplicationStatus;
  created_at: string | null;
  submitted_at: string | null;
  error_message: string | null;
  title: string | null;
  company_name: string | null;
  location: string | null;
  country: string | null;
  remote_type: string | null;
  apply_url: string | null;
  source_url: string | null;
  offre_disponible: boolean;
  offre_close_le: string | null;
};

function norm(s: string) {
  return (s ?? "").toLowerCase().trim();
}

function statusLabel(s: ApplicationStatus) {
  switch (s) {
    case "saved":
      return "À postuler";
    case "queued":
      return "À postuler";
    case "in_progress":
      return "En cours";
    case "submitted":
      return "Envoyée";
    case "retired":
      return "Retirée";
    case "withdrawn":
      return "Retirée";
    case "failed":
      return "Échec";
    default:
      return s;
  }
}

function statusClass(s: ApplicationStatus) {
  const bucket = statusBucket(s);
  return bucket === "submitted" ? "chipSubmitted" : bucket === "retired" ? "chipRetired" : "chipQueued";
}

function getApplyLink(job?: JobMini | null) {
  const url = job?.apply_url || job?.source_url || null;
  if (!url) return null;
  // petit garde-fou : certains liens sont sans protocole
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  return `https://${url}`;
}

export default function ApplicationsPage() {
  const navigate = useNavigate();
  const { session, loading } = useSession();
  const userId = session?.user?.id ?? null;

  const [rows, setRows] = useState<AppRow[]>([]);
  const [busy, setBusy] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // ✅ Tabs simples
  const [tab, setTab] = useState<ApplicationStatus | "all">("queued");
  const [q, setQ] = useState("");

  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const { pushToast } = useToast();
  const GENERIC_SERVER_ERROR = "Une erreur temporaire est survenue. Réessaie dans quelques instants.";

  useEffect(() => {
    if (!loading && !session) navigate("/auth", { replace: true });
  }, [loading, session, navigate]);

  async function load() {
    if (!userId) return;

    setBusy(true);
    setErrorMsg(null);

    try {
      const { data, error } = await supabase.rpc("jobradar_mes_candidatures");

      if (error) throw error;
      const normalized = ((data ?? []) as RpcRow[]).map(
        (r) =>
          ({
            id: r.id,
            user_id: userId,
            job_id: r.job_id,
            status: r.status,
            created_at: r.created_at,
            submitted_at: r.submitted_at ?? null,
            error_message: r.error_message ?? null,
            offre_disponible: Boolean(r.offre_disponible),
            offre_close_le: r.offre_close_le ?? null,
            jobs: {
              id: r.job_id,
              title: r.title,
              company_name: r.company_name,
              location: r.location,
              country: r.country,
              remote_type: r.remote_type,
              apply_url: r.apply_url,
              source_url: r.source_url,
            },
          }) satisfies AppRow
      );
      setRows(normalized);
    } catch {
      setErrorMsg(GENERIC_SERVER_ERROR);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!loading && session && userId) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, session, userId]);

  // Les offres closes non envoyées sortent des onglets : elles ont leur bloc à part.
  const openRows = useMemo(() => rows.filter((r) => rowBucket(r) !== "closed"), [rows]);
  const closedRows = useMemo(() => rows.filter((r) => rowBucket(r) === "closed"), [rows]);
  const [showClosed, setShowClosed] = useState(false);

  const counts = useMemo(() => {
    const c = { all: openRows.length, queued: 0, submitted: 0, retired: 0 };
    for (const r of openRows) {
      const bucket = statusBucket(r.status);
      c[bucket] += 1;
    }
    return c;
  }, [openRows]);

  const filtered = useMemo(() => {
    const qn = norm(q);
    const byTab = tab === "all" ? openRows : openRows.filter((r) => statusBucket(r.status) === tab);

    if (!qn) return byTab;

    return byTab.filter((r) => {
      const j = r.jobs;
      const hay = norm(
        [j?.title, j?.company_name, j?.location, j?.country, j?.remote_type, statusLabel(r.status)]
          .filter(Boolean)
          .join(" ")
      );
      return hay.includes(qn);
    });
  }, [openRows, tab, q]);

  // « Retirer de ma liste » pour une offre close : la ligne est archivée
  // (archived_at), rien n'est effacé.
  async function archiveClosed(appId: number) {
    if (!userId) return;
    setUpdatingId(appId);
    const { error } = await supabase
      .from("applications")
      .update({ archived_at: new Date().toISOString() })
      .eq("user_id", userId)
      .eq("id", appId);
    setUpdatingId(null);
    if (error) {
      pushToast({ kind: "error", title: "Mise à jour impossible", message: GENERIC_SERVER_ERROR });
      return;
    }
    setRows((prev) => prev.filter((r) => r.id !== appId));
    pushToast({ kind: "success", title: "Offre retirée de ta liste", message: "Elle n’apparaîtra plus ici." });
  }

  async function setStatus(appId: number, jobId: string, next: ApplicationStatus) {
    if (!userId) return;

    setUpdatingId(appId);
    setErrorMsg(null);

    const payload: { status: ApplicationStatus; error_message: string | null; submitted_at: string | null } = {
      status: next,
      error_message: null,
      submitted_at: null,
    };

    // ✅ logique “Retirée”
    if (next === "retired") payload.error_message = "Retirée par l’utilisateur";
    if (next !== "retired") payload.error_message = null;

    // ✅ logique “Envoyée”
    if (next === "submitted") payload.submitted_at = new Date().toISOString();
    if (next !== "submitted") payload.submitted_at = null;

    const { error } = await supabase
      .from("applications")
      .update(payload)
      .eq("user_id", userId)
      .eq("job_id", jobId);

    setUpdatingId(null);

    if (error) {
      setErrorMsg(GENERIC_SERVER_ERROR);
      pushToast({ kind: "error", title: "Mise à jour impossible", message: GENERIC_SERVER_ERROR });
      return;
    }

    setRows((prev) =>
      prev.map((r) =>
        r.id === appId
          ? {
              ...r,
              status: next,
              error_message: payload.error_message,
              submitted_at: payload.submitted_at,
            }
          : r
      )
    );

    const label =
      next === "queued"
        ? "Offre remise dans À postuler"
        : next === "submitted"
        ? "Candidature marquée envoyée"
        : "Offre retirée";

    pushToast({
      kind: "success",
      title: label,
      message: "Tu peux continuer à organiser tes candidatures.",
    });
  }

  function openApply(r: AppRow) {
    const url = getApplyLink(r.jobs);
    if (!url) {
      setErrorMsg("Le lien de candidature n’est pas disponible pour cette offre.");
      pushToast({
        kind: "error",
        title: "Lien de candidature indisponible",
        message: "Le lien de candidature n’est pas disponible pour cette offre.",
      });
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="apps-page">
      <div className="apps-page__inner">
        <section className="app-hero">
          <div className="app-heroTop">
            <div>
              <h1>Mes candidatures</h1>
              <p>
                Tes offres sauvegardées et les candidatures que tu suis dans JobRadar.
                <span className="app-pill">{counts.all} au total</span>
              </p>
            </div>

            <div className="app-heroActions">
              <button className="btn btnGhost" onClick={() => navigate("/jobradar/feed")}>
                Voir les offres →
              </button>
              <button className="btn btnGhost" onClick={load} disabled={busy}>
                {busy ? "Chargement…" : "Rafraîchir"}
              </button>
            </div>
          </div>

          <div className="app-toolbar">
            <div className="app-tabs">
              <button className={`app-tab ${tab === "queued" ? "isActive" : ""}`} onClick={() => setTab("queued")}>
                À postuler <span className="app-count">{counts.queued}</span>
              </button>

              <button
                className={`app-tab ${tab === "submitted" ? "isActive" : ""}`}
                onClick={() => setTab("submitted")}
              >
                Envoyées <span className="app-count">{counts.submitted}</span>
              </button>

              <button className={`app-tab ${tab === "retired" ? "isActive" : ""}`} onClick={() => setTab("retired")}>
                Retirées <span className="app-count">{counts.retired}</span>
              </button>

              <button className={`app-tab ${tab === "all" ? "isActive" : ""}`} onClick={() => setTab("all")}>
                Tout <span className="app-count">{counts.all}</span>
              </button>
            </div>

            <div className="app-search">
              <input
                className="input"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Rechercher : poste, entreprise, pays…"
              />
            </div>
          </div>
        </section>

        <ReadyApplicationsList />

        {errorMsg && <div className="app-error" role="alert">{errorMsg}</div>}

        {busy ? (
          <div className="app-empty">Un instant, on récupère tes candidatures…</div>
        ) : filtered.length === 0 ? (
          openRows.length === 0 ? (
            <EmptyState
              title={closedRows.length > 0 ? "Aucune offre ouverte dans ta liste" : "Tu n’as encore gardé aucune offre"}
              description={
                closedRows.length > 0
                  ? "Les offres que tu avais gardées ont été retirées par les recruteurs. Explore les nouvelles offres pour en ajouter."
                  : "Sur une offre qui t’intéresse, touche « Garder pour plus tard » : elle arrive ici, dans À postuler."
              }
              primaryAction={{ label: "Explorer les offres", to: "/jobradar/feed" }}
              tone="info"
            />
          ) : (
            <div className="app-empty">Aucune offre dans cet onglet.</div>
          )
        ) : (
          <div className="app-grid">
            {filtered.map((r) => {
              const job = r.jobs;
              const isUpdating = updatingId === r.id;
              const applyLink = getApplyLink(job);

              return (
                <div className="app-card" key={r.id}>
                  <div className="app-cardTop">
                    <div className="app-title">{cleanJobTitle(job?.title, job?.company_name).title}</div>
                    <span className={`chip chipStatus ${statusClass(r.status)}`}>{statusLabel(r.status)}</span>
                  </div>

                  <div className="app-meta">
                    {(cleanJobTitle(job?.title, job?.company_name).company ?? "Entreprise non indiquée") +
                      " · " +
                      (job?.location ?? job?.country ?? "Lieu non indiqué") +
                      (job?.remote_type ? ` · ${job.remote_type}` : "")}
                  </div>

                  {statusBucket(r.status) === "retired" && (
                    <div className="app-failNote">🗑️ Retirée de ta liste (tu peux la remettre quand tu veux).</div>
                  )}

                  {!r.offre_disponible && (
                    <div className="app-failNote">
                      Offre close{r.offre_close_le ? ` le ${formatDateFr(r.offre_close_le)}` : ""}. Ta candidature reste dans ton historique.
                    </div>
                  )}

                  <div className="app-actions">
                    {r.offre_disponible ? (
                      <button className="btn btnPrimary" onClick={() => navigate(`/jobradar/jobs/${r.job_id}`)}>
                        Voir l’offre →
                      </button>
                    ) : (
                      <button className="btn btnGhost" onClick={() => navigate(similarLink(job?.title))}>
                        Voir des offres similaires
                      </button>
                    )}

                    <div className="app-actionsRight">
                      {statusBucket(r.status) === "retired" ? (
                        <button
                          className="btn btnGhost"
                          disabled={isUpdating}
                          onClick={() => setStatus(r.id, r.job_id, "queued")}
                          title="Remettre cette candidature dans À postuler"
                        >
                          Remettre
                        </button>
                      ) : (
                        <>
                          <button
                            className="btn btnGhost"
                            disabled={isUpdating || !applyLink}
                            onClick={() => openApply(r)}
                            title={!applyLink ? "Lien de candidature indisponible" : "Ouvrir le lien de candidature"}
                          >
                            Ouvrir le lien de candidature
                          </button>

                          <button
                            className="btn btnGhost"
                            disabled={isUpdating || r.status === "submitted"}
                            onClick={() => setStatus(r.id, r.job_id, "submitted")}
                            title="Confirmer que tu as envoyé ta candidature"
                          >
                            Confirmer que j’ai postulé
                          </button>

                          <button
                            className="btn btnGhost"
                            disabled={isUpdating}
                            onClick={() => setStatus(r.id, r.job_id, "retired")}
                            title="Retirer de ta liste (sans supprimer)"
                          >
                            Retirer
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {!busy && closedRows.length > 0 && (
          <section className="app-closed">
            <button
              className="app-closedToggle"
              onClick={() => setShowClosed((v) => !v)}
              aria-expanded={showClosed}
            >
              Offres closes ({closedRows.length}) {showClosed ? "▲" : "▼"}
            </button>
            <p className="app-closedHint">
              Ces offres ont été retirées par le recruteur ou ont expiré. Elles quittent ta liste
              automatiquement au bout de 14 jours.
            </p>
            {showClosed && (
              <div className="app-grid">
                {closedRows.map((r) => {
                  const job = r.jobs;
                  const isUpdating = updatingId === r.id;
                  return (
                    <div className="app-card isClosed" key={r.id}>
                      <div className="app-cardTop">
                        <div className="app-title">{job?.title ?? "Offre"}</div>
                        <span className="chip chipStatus chipRetired">Offre close</span>
                      </div>
                      <div className="app-meta">
                        {[job?.company_name, job?.location ?? job?.country].filter(Boolean).join(" · ")}
                        {r.offre_close_le ? ` · close le ${formatDateFr(r.offre_close_le)}` : ""}
                      </div>
                      <div className="app-actions">
                        <button className="btn btnPrimary" onClick={() => navigate(similarLink(job?.title))}>
                          Voir des offres similaires
                        </button>
                        <div className="app-actionsRight">
                          <button className="btn btnGhost" disabled={isUpdating} onClick={() => archiveClosed(r.id)}>
                            Retirer de ma liste
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
