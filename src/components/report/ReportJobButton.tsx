import { useState } from "react";
import "./ReportJobButton.css";

// « Signaler cette offre » : le signalement part à la fonction
// jobradar_signalement, qui retire l'offre toute seule quand l'arnaque se
// confirme ou quand assez de personnes la signalent. Personne ne relit.

const URL_BASE = (import.meta.env.VITE_SUPABASE_URL ?? "").trim();
const ANON = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? "").trim();
const APPAREIL_KEY = "jobradar.appareil";

const MOTIFS: { code: string; label: string }[] = [
  { code: "argent", label: "On me demande de l'argent (frais, formation, Mobile Money…)" },
  { code: "fausse_offre", label: "L'offre ou l'entreprise semble fausse" },
  { code: "plus_disponible", label: "Le poste n'est plus disponible" },
  { code: "infos_fausses", label: "Les informations sont fausses ou trompeuses" },
  { code: "autre", label: "Autre chose" },
];

function appareil(): string {
  try {
    let id = window.localStorage.getItem(APPAREIL_KEY);
    if (!id) {
      id = crypto.randomUUID();
      window.localStorage.setItem(APPAREIL_KEY, id);
    }
    return id;
  } catch {
    return "";
  }
}

const REPONSES: Record<string, string> = {
  retiree: "Merci. L'offre a été retirée de JobRadar.",
  enregistre: "Merci, ton signalement est enregistré. L'offre sera retirée si le contrôle ou d'autres signalements le confirment.",
  deja_signale: "Tu as déjà signalé cette offre. Merci.",
  deja_retiree: "Cette offre a déjà été retirée. Merci.",
};

export default function ReportJobButton({ jobId, className }: { jobId: string; className?: string }) {
  const [ouvert, setOuvert] = useState(false);
  const [motif, setMotif] = useState("");
  const [commentaire, setCommentaire] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [resultat, setResultat] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  async function envoyer() {
    if (!motif) return;
    setEnvoi(true);
    setErreur(null);
    try {
      const res = await fetch(`${URL_BASE}/functions/v1/jobradar_signalement`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: ANON, Authorization: `Bearer ${ANON}` },
        body: JSON.stringify({ job_id: jobId, motif, commentaire, appareil: appareil() }),
      });
      const body = (await res.json().catch(() => ({}))) as { status?: string; error?: string };
      if (res.ok && body.status) setResultat(REPONSES[body.status] ?? REPONSES.enregistre);
      else if (body.error === "TROP_DE_SIGNALEMENTS") setErreur("Tu as fait beaucoup de signalements aujourd'hui. Réessaie demain.");
      else setErreur("Le signalement n'est pas parti. Réessaie dans un instant.");
    } catch {
      setErreur("Le signalement n'est pas parti. Vérifie ta connexion et réessaie.");
    }
    setEnvoi(false);
  }

  if (resultat) {
    return (
      <p className={`report-done ${className ?? ""}`} role="status">
        {resultat}
      </p>
    );
  }

  if (!ouvert) {
    return (
      <button type="button" className={`report-link ${className ?? ""}`} onClick={() => setOuvert(true)}>
        Signaler cette offre
      </button>
    );
  }

  return (
    <div className={`report-panel ${className ?? ""}`}>
      <p className="report-panel__title">Qu'est-ce qui ne va pas avec cette offre ?</p>
      <div className="report-panel__motifs" role="radiogroup" aria-label="Motif du signalement">
        {MOTIFS.map((m) => (
          <label key={m.code} className={motif === m.code ? "report-motif is-on" : "report-motif"}>
            <input type="radio" name={`motif-${jobId}`} value={m.code} checked={motif === m.code} onChange={() => setMotif(m.code)} />
            <span>{m.label}</span>
          </label>
        ))}
      </div>
      <label className="report-panel__comment">
        Un détail à ajouter (facultatif)
        <textarea
          rows={2}
          maxLength={600}
          value={commentaire}
          onChange={(e) => setCommentaire(e.target.value)}
          placeholder="Par exemple : on m'a demandé 15 000 FCFA de frais de dossier par Wave."
        />
      </label>
      {erreur && <p className="report-panel__error">{erreur}</p>}
      <div className="report-panel__actions">
        <button type="button" className="btn btnPrimary" disabled={!motif || envoi} onClick={() => void envoyer()}>
          {envoi ? "Envoi…" : "Envoyer le signalement"}
        </button>
        <button type="button" className="btn btnGhost" disabled={envoi} onClick={() => setOuvert(false)}>
          Annuler
        </button>
      </div>
      <p className="report-panel__note">Ton signalement est anonyme. Si on t'a déjà demandé de l'argent, ne paie pas.</p>
    </div>
  );
}
