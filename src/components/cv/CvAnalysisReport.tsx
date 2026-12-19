import type { CvAnalysis } from "../../lib/cvAnalyse";
import { GUIDE_NAME } from "../../lib/jobradarVoice";
import "./CvAnalysisReport.css";

// Bilan du CV, sur le modèle des meilleurs outils (Jobscan, Rezi) : une note
// sur 100 tirée de contrôles fixes et explicables, ce qui est réussi, et ce qu'il
// faut corriger avec un exemple réécrit à partir du CV.

function tone(note: number) {
  if (note >= 80) return { cls: "cvr-good", label: "Bien lisible par un recruteur et un logiciel de tri" };
  if (note >= 60) return { cls: "cvr-mid", label: "Correct, avec quelques points à corriger" };
  return { cls: "cvr-low", label: "À retravailler avant d'envoyer des candidatures" };
}

export function CvAnalysisReport({ analysis }: { analysis: CvAnalysis }) {
  const t = tone(analysis.note);
  const toFix = analysis.controles.filter((c) => !c.ok);
  return (
    <section className="cvr" aria-label="Bilan de ton CV">
      <div className={`cvr-score ${t.cls}`}>
        <span className="cvr-note">
          {analysis.note}
          <small>/100</small>
        </span>
        <span className="cvr-scoreLabel">{t.label}</span>
      </div>

      {analysis.points_forts && analysis.points_forts.length > 0 && (
        <div className="cvr-block">
          <h4>Ce qui joue pour toi</h4>
          <ul className="cvr-list cvr-plus">
            {analysis.points_forts.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </div>
      )}

      {analysis.a_ameliorer && analysis.a_ameliorer.length > 0 && (
        <div className="cvr-block">
          <h4>{GUIDE_NAME} te conseille de corriger</h4>
          <ul className="cvr-list cvr-fix">
            {analysis.a_ameliorer.map((a, i) => (
              <li key={i}>
                <strong>{a.point}</strong>
                <span>{a.conseil}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <details className="cvr-block cvr-checks" open={toFix.length > 0 && !analysis.a_ameliorer?.length}>
        <summary>
          Contrôles de lecture ({analysis.controles.length - toFix.length} sur {analysis.controles.length} réussis)
        </summary>
        <ul className="cvr-list">
          {analysis.controles.map((c) => (
            <li key={c.id} className={c.ok ? "cvr-ok" : "cvr-ko"}>
              <strong>
                {c.titre} <small>{c.points}/{c.max}</small>
              </strong>
              <span>{c.detail}</span>
            </li>
          ))}
        </ul>
      </details>

      {!analysis.ia && (
        <p className="cvr-muted">
          La lecture détaillée par {GUIDE_NAME} n'a pas abouti cette fois. Relance l'analyse dans une minute pour avoir les
          conseils.
        </p>
      )}
      <p className="cvr-muted">
        {GUIDE_NAME} ne change rien à ton CV : tu corriges toi-même, puis tu relances l'analyse.
      </p>
    </section>
  );
}
