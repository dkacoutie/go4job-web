import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { formatDateFr, listReadyApplications, type ReadyApplication } from "../../lib/readyApplication";
import { supabase } from "../../lib/supabaseClient";
import "./ReadyApplicationPanel.css";

// Liste des candidatures prêtes, avec la relance quand elle arrive.
// La table jobs ne laisse lire que les offres ouvertes : une offre absente de
// la réponse est close. Une candidature classée sur une offre close ne
// s'affiche plus ; une prête ou envoyée s'affiche sans lien vers l'offre.
async function loadWithAvailability(): Promise<{ rows: ReadyApplication[]; open: Set<string> }> {
  const rows = await listReadyApplications();
  const ids = Array.from(new Set(rows.map((r) => r.job_id).filter(Boolean)));
  if (ids.length === 0) return { rows, open: new Set() };
  const { data, error } = await supabase.from("jobs").select("id").in("id", ids);
  if (error) return { rows, open: new Set(ids) };
  return { rows, open: new Set(((data ?? []) as { id: string }[]).map((j) => j.id)) };
}

export function ReadyApplicationsList() {
  const [items, setItems] = useState<ReadyApplication[] | null>(null);
  const [openJobs, setOpenJobs] = useState<Set<string>>(new Set());
  const [now] = useState(() => Date.now());

  useEffect(() => {
    let alive = true;
    loadWithAvailability()
      .then(({ rows, open }) => {
        if (!alive) return;
        setOpenJobs(open);
        setItems(rows.filter((r) => r.status !== "closed" || open.has(r.job_id)));
      })
      .catch(() => alive && setItems([]));
    return () => {
      alive = false;
    };
  }, []);

  if (!items || items.length === 0) return null;

  return (
    <section className="rap" aria-label="Mes candidatures écrites par Ama">
      <div className="rap-head">
        <h3>Mes candidatures écrites par Ama</h3>
      </div>
      <ul className="rap-list">
        {items.map((a) => {
          const due = a.status === "sent" && a.followup_due_at && new Date(a.followup_due_at).getTime() <= now;
          const state =
            a.status === "ready"
              ? "Écrite, pas encore envoyée"
              : a.status === "sent"
                ? due
                  ? "À relancer aujourd'hui"
                  : `Envoyée le ${formatDateFr(a.sent_at)}, relance le ${formatDateFr(a.followup_due_at)}`
                : "Classée";
          const isOpen = openJobs.has(a.job_id);
          const label = (
            <>
              <strong>{a.job_title ?? "Offre"}</strong>
              {a.company_name ? ` · ${a.company_name}` : ""}
            </>
          );
          return (
            <li key={a.id} className={due ? "is-due" : undefined}>
              {isOpen ? <Link to={`/jobradar/jobs/${a.job_id}`}>{label}</Link> : <span>{label}</span>}
              <span className="rap-muted">{isOpen ? state : `Offre close · ${state}`}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
