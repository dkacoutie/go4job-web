import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  closeApplication,
  formatDateFr,
  getMyCvLink,
  getReadyApplicationForJob,
  getReadyQuota,
  gmailComposeLink,
  mailtoLink,
  markApplicationSent,
  prepareApplication,
  improveApplicationText,
  type ReadyApplication,
  type ReadyQuota,
} from "../../lib/readyApplication";
import { GUIDE_AVATAR_URL, GUIDE_NAME } from "../../lib/jobradarVoice";
import "./ReadyApplicationPanel.css";
import { passPriceLabel } from "../../lib/passPrice";

type Props = {
  jobId: string;
  userId: string;
  applyLink: string | null;
};

type Phase = "loading" | "idle" | "working" | "ready" | "quota" | "cap" | "gone" | "error";

export function ReadyApplicationPanel({ jobId, userId, applyLink }: Props) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [app, setApp] = useState<ReadyApplication | null>(null);
  const [quota, setQuota] = useState<ReadyQuota | null>(null);
  const [body, setBody] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [cvBusy, setCvBusy] = useState(false);
  const [cvMissing, setCvMissing] = useState(false);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [existing, q] = await Promise.all([getReadyApplicationForJob(jobId), getReadyQuota()]);
        if (!alive) return;
        setQuota(q);
        if (existing) {
          setApp(existing);
          setBody(existing.body);
          setPhase("ready");
        } else {
          setPhase("idle");
        }
      } catch {
        if (alive) setPhase("error");
      }
    })();
    return () => {
      alive = false;
    };
  }, [jobId]);

  async function prepare() {
    setPhase("working");
    try {
      const res = await prepareApplication(jobId);
      if (res.quota) setQuota(res.quota);
      if ((res.status === "created" || res.status === "existing") && res.application) {
        let ready = res.application;
        if (res.status === "created" && ready.generation_model === "modele-redige-v1") {
          const better = await improveApplicationText(ready.id);
          if (better) ready = better;
        }
        setApp(ready);
        setBody(ready.body);
        setPhase("ready");
      } else if (res.status === "quota_reached") {
        setPhase("quota");
      } else if (res.status === "pass_cap_reached") {
        setPhase("cap");
      } else {
        setPhase("gone");
      }
    } catch {
      setPhase("error");
    }
  }

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      setCopied(null);
    }
  }

  async function downloadCv() {
    setCvBusy(true);
    const link = await getMyCvLink(userId);
    setCvBusy(false);
    if (!link) {
      setCvMissing(true);
      return;
    }
    window.open(link.url, "_blank", "noopener");
  }

  async function markSent() {
    if (!app) return;
    try {
      const updated = await markApplicationSent(app.id);
      setApp(updated);
    } catch {
      /* l'utilisateur peut réessayer */
    }
  }

  async function close() {
    if (!app) return;
    try {
      setApp(await closeApplication(app.id));
    } catch {
      /* rien */
    }
  }

  const freeLine = quota
    ? quota.has_pass
      ? `Ton pass est actif : ${Math.max(quota.pass_cap - quota.used_30d, 0)} candidatures prêtes encore disponibles sur 30 jours.`
      : quota.free_left > 0
        ? "Ta candidature prête gratuite de la semaine est disponible."
        : `Ta candidature gratuite de la semaine est utilisée. La prochaine arrive le ${formatDateFr(quota.next_free_at)}.`
    : "";

  const followupDue = app?.followup_due_at ? new Date(app.followup_due_at).getTime() <= now : false;

  return (
    <section className="rap" aria-labelledby={`rap-title-${jobId}`}>
      <div className="rap-head">
        <h3 id={`rap-title-${jobId}`}>Candidature prête</h3>
        <div className="rap-ama">
          <span className="ama-avatar" aria-hidden="true">
            <img src={GUIDE_AVATAR_URL} alt="" className="ama-avatarImg" width={34} height={34} decoding="async" />
          </span>
          <div>
            <strong className="rap-amaName">{GUIDE_NAME}</strong>
            <p className="rap-lead">
              Je prépare l'e-mail pour toi : l'adresse du recruteur, l'objet avec la référence et un court
              message adapté au poste. Tu le relis, tu ajoutes ton CV et tu l'envoies depuis ta propre boîte.
              JobRadar n'envoie jamais rien à ta place.
            </p>
          </div>
        </div>
      </div>

      {phase === "loading" && <p className="rap-muted">Un instant…</p>}

      {phase === "error" && (
        <p className="rap-warn">
          Je n'arrive pas à préparer la candidature pour le moment. Réessaie dans quelques minutes.
        </p>
      )}

      {(phase === "idle" || phase === "working") && (
        <div className="rap-start">
          <button className="btn btnPrimary" onClick={prepare} disabled={phase === "working" || (quota ? !quota.has_pass && quota.free_left === 0 : false)}>
            {phase === "working" ? "Ama rédige ton message…" : "Préparer ma candidature"}
          </button>
          {phase === "working" && (
            <p className="rap-muted" role="status">Ça prend une vingtaine de secondes. Reste sur la page.</p>
          )}
          {phase === "idle" && freeLine && <p className="rap-muted">{freeLine}</p>}
          {phase === "idle" && quota && !quota.has_pass && quota.free_left === 0 && (
            <p className="rap-muted">
              Avec le <Link to="/pass?plan=pass_30d">pass 30 jours</Link> ({passPriceLabel()}), tu en prépares jusqu'à 30 par mois.
            </p>
          )}
        </div>
      )}

      {phase === "quota" && (
        <div className="rap-start">
          <p>{freeLine}</p>
          <Link className="btn btnPrimary" to="/pass?plan=pass_30d">
            Voir le pass 30 jours ({passPriceLabel()})
          </Link>
        </div>
      )}

      {phase === "cap" && (
        <p className="rap-warn">
          Tu as préparé 30 candidatures ces 30 derniers jours, la limite du pass. Les suivantes se libèrent au fil des jours.
        </p>
      )}

      {phase === "gone" && <p className="rap-warn">Cette offre n'est plus en ligne, je ne peux pas préparer de candidature.</p>}

      {phase === "ready" && app && (
        <div className="rap-mail">
          {app.recipient_email ? (
            <div className="rap-field">
              <span className="rap-label">À</span>
              <span className="rap-value">{app.recipient_email}</span>
              <button className="rap-mini" onClick={() => copy(app.recipient_email ?? "", "to")}>
                {copied === "to" ? "Copié" : "Copier"}
              </button>
            </div>
          ) : (
            <p className="rap-note">
              L'annonce ne donne pas d'adresse e-mail. Le recruteur reçoit les candidatures sur son site :
              copie le message ci-dessous et colle-le dans son formulaire.
              {applyLink && (
                <>
                  {" "}
                  <a href={applyLink} target="_blank" rel="noreferrer">
                    Ouvrir le formulaire du recruteur
                  </a>
                </>
              )}
            </p>
          )}
          {app.recipient_email && app.recipient_source === "description" && (
            <p className="rap-muted">Adresse trouvée dans le texte de l'annonce. Vérifie-la avant d'envoyer.</p>
          )}

          <div className="rap-field">
            <span className="rap-label">Objet</span>
            <span className="rap-value">{app.subject}</span>
            <button className="rap-mini" onClick={() => copy(app.subject, "subject")}>
              {copied === "subject" ? "Copié" : "Copier"}
            </button>
          </div>

          <label className="rap-label" htmlFor={`rap-body-${app.id}`}>
            Message (tu peux le modifier)
          </label>
          <textarea
            id={`rap-body-${app.id}`}
            className="rap-body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={12}
          />

          <div className="rap-actions">
            {app.recipient_email && (
              <>
                <a className="btn btnPrimary" href={mailtoLink(app.recipient_email, app.subject, body)}>
                  Ouvrir dans ma messagerie
                </a>
                <a
                  className="btn btnGhost"
                  href={gmailComposeLink(app.recipient_email, app.subject, body)}
                  target="_blank"
                  rel="noreferrer"
                >
                  Ouvrir dans Gmail
                </a>
              </>
            )}
            <button className="btn btnGhost" onClick={() => copy(body, "body")}>
              {copied === "body" ? "Message copié" : "Copier le message"}
            </button>
          </div>

          <div className="rap-cv">
            <strong>Ton CV</strong> : la messagerie ne peut pas le joindre toute seule. Ajoute-le en pièce jointe avant d'envoyer.
            <div className="rap-actions">
              <button className="btn btnGhost" onClick={downloadCv} disabled={cvBusy}>
                {cvBusy ? "Un instant…" : "Télécharger mon CV"}
              </button>
              {cvMissing && (
                <span className="rap-muted">
                  Tu n'as pas encore déposé de CV. <Link to="/me/cv">Dépose-le ici</Link>.
                </span>
              )}
            </div>
          </div>

          {app.status === "ready" && (
            <div className="rap-sent">
              <button className="btn btnPrimary" onClick={markSent}>
                J'ai envoyé ma candidature
              </button>
              <span className="rap-muted">Je te préparerai une relance pour dans 7 jours.</span>
            </div>
          )}

          {app.status === "sent" && app.followup_due_at && (
            <div className="rap-followup">
              <p>
                Envoyée le {formatDateFr(app.sent_at)}.{" "}
                {followupDue
                  ? "Pas de réponse ? C'est le bon moment pour relancer."
                  : `Si tu n'as pas de nouvelles, relance le ${formatDateFr(app.followup_due_at)}.`}
              </p>
              {followupDue && (
                <>
                  <textarea className="rap-body" readOnly value={app.followup_body} rows={8} />
                  <div className="rap-actions">
                    {app.recipient_email && (
                      <a
                        className="btn btnPrimary"
                        href={mailtoLink(app.recipient_email, `Relance : ${app.subject}`, app.followup_body)}
                      >
                        Ouvrir la relance dans ma messagerie
                      </a>
                    )}
                    <button className="btn btnGhost" onClick={() => copy(app.followup_body, "followup")}>
                      {copied === "followup" ? "Relance copiée" : "Copier la relance"}
                    </button>
                    <button className="btn btnGhost" onClick={close}>
                      J'ai eu une réponse
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {app.status === "closed" && <p className="rap-muted">Candidature classée. Bonne suite !</p>}
        </div>
      )}

      <p className="rap-safety">Rappel : ne paie jamais personne pour obtenir un emploi. Un vrai recruteur ne te demande pas d'argent.</p>
    </section>
  );
}

export function VerifiedOfferBadge() {
  return (
    <span className="rap-verified" title="Source connue, offre publiée il y a moins de 45 jours, moyen de candidater trouvé">
      Offre vérifiée
    </span>
  );
}
