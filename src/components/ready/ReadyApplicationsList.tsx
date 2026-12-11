import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { formatDateFr, listReadyApplications, type ReadyApplication } from "../../lib/readyApplication";
import "./ReadyApplicationPanel.css";

// Liste des candidatures prêtes, avec la relance quand elle arrive.
export function ReadyApplicationsList() {
  const [items, setItems] = useState<ReadyApplication[] | null>(null);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    let alive = true;
    listReadyApplications()
      .then((rows) => alive && setItems(rows))
      .catch(() => alive && setItems([]));
    return () => {
      alive = false;
    };
  }, []);

  if (!items || items.length === 0) return null;

  return (
    <section className="rap" aria-label="Mes candidatures prêtes">
      <div className="rap-head">
        <h3>Mes candidatures prêtes</h3>
      </div>
      <ul className="rap-list">
        {items.map((a) => {
          const due = a.status === "sent" && a.followup_due_at && new Date(a.followup_due_at).getTime() <= now;
          const state =
            a.status === "ready"
              ? "Prête, pas encore envoyée"
              : a.status === "sent"
                ? due
                  ? "À relancer aujourd'hui"
                  : `Envoyée le ${formatDateFr(a.sent_at)}, relance le ${formatDateFr(a.followup_due_at)}`
                : "Classée";
          return (
            <li key={a.id} className={due ? "is-due" : undefined}>
              <Link to={`/jobradar/jobs/${a.job_id}`}>
                <strong>{a.job_title ?? "Offre"}</strong>
                {a.company_name ? ` · ${a.company_name}` : ""}
              </Link>
              <span className="rap-muted">{state}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
