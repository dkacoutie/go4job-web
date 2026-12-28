import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  closeApplication,
  formatDateFr,
  getMyCvLink,
  getMyCvState,
  uploadMyCvFile,
  type MyCvState,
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
import { analyseCvFile } from "../../lib/cvAnalyse";
import { passPriceLabel } from "../../lib/passPrice";
import { lienComplet } from "../../lib/applyGuide";
import type { DirectApply } from "../../lib/jobDescriptionFormat";

type Props = {
  jobId: string;
  userId: string;
  applyLink: string | null;
  /** Date limite passée : on garde une candidature déjà écrite (relance), on n'en propose pas de nouvelle. */
  offreFermee?: boolean;
  /** Moyen de postuler lu dans l'annonce : e-mail, WhatsApp, formulaire. */
  direct?: DirectApply | null;
  /** Objet exigé par le recruteur, déjà rempli. */
  objetDemande?: string | null;
  /** La personne confirme son envoi : la fiche se met à jour. */
  onEnvoyee?: () => void;
};

type Phase = "loading" | "idle" | "working" | "ready" | "quota" | "cap" | "gone" | "error";

// Le texte réécrit par l'IA peut arriver après la réponse du navigateur :
// on relit la candidature pour ne pas laisser le brouillon de départ à l'écran.
async function upgradeText(current: ReadyApplication, jobId: string): Promise<ReadyApplication> {
  if (current.generation_model !== "modele-redige-v1") return current;
  const better = await improveApplicationText(current.id);
  if (better) return better;
  try {
    const again = await getReadyApplicationForJob(jobId);
    if (again) return again;
  } catch {
    /* on garde le brouillon */
  }
  return current;
}

export function ReadyApplicationPanel({ jobId, userId, applyLink, offreFermee = false, direct = null, objetDemande = null, onEnvoyee }: Props) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [app, setApp] = useState<ReadyApplication | null>(null);
  const [quota, setQuota] = useState<ReadyQuota | null>(null);
  const [body, setBody] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [cvBusy, setCvBusy] = useState(false);
  const [cvMissing, setCvMissing] = useState(false);
  const [cv, setCv] = useState<MyCvState | null>(null);
  const [cvUploading, setCvUploading] = useState(false);
  const [cvMsg, setCvMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [regenBusy, setRegenBusy] = useState(false);
  const [regenMsg, setRegenMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [cvFresh, setCvFresh] = useState(false);
  const [confirmer, setConfirmer] = useState(false);
  const [now] = useState(() => Date.now());

  const refreshCv = useCallback(async () => {
    try {
      setCv(await getMyCvState(userId));
    } catch {
      setCv(null);
    }
  }, [userId]);

  useEffect(() => {
    void refreshCv();
  }, [refreshCv]);

  async function onPickCv(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setCvUploading(true);
    setCvMsg(null);
    const err = await uploadMyCvFile(userId, f);
    setCvUploading(false);
    if (err) {
      setCvMsg({ kind: "error", text: err });
      return;
    }
    setCvMissing(false);
    setCvMsg({ kind: "ok", text: `C'est fait : ${f.name} est enregistré. ${GUIDE_NAME} le lit…` });
    await refreshCv();
    try {
      const parsed = await analyseCvFile(userId, f);
      setCvFresh(Boolean(parsed));
      setCvMsg(
        parsed
          ? {
              kind: "ok",
              text: `C'est fait : ${f.name} est enregistré et ${GUIDE_NAME} l'a lu. Refais le message pour qu'il s'appuie sur ton CV.`,
            }
          : {
              kind: "error",
              text: `${f.name} est enregistré, mais je n'y trouve presque pas de texte (CV scanné ou en image ?). Colle le texte de ton CV dans Mon CV pour que je m'en serve.`,
            },
      );
    } catch {
      setCvMsg({ kind: "ok", text: `C'est fait : ${f.name} est enregistré. Tu peux le télécharger pour le joindre.` });
    }
  }

  async function regenerate() {
    if (!app) return;
    setRegenBusy(true);
    setRegenMsg(null);
    const better = await improveApplicationText(app.id, true);
    setRegenBusy(false);
    if (better) {
      setApp(better);
      setBody(better.body);
      setCvFresh(false);
      setRegenMsg({ kind: "ok", text: "Nouveau message prêt. Relis-le avant d'envoyer." });
    } else {
      setRegenMsg({ kind: "error", text: "Je n'arrive pas à refaire le message pour le moment. Réessaie dans une minute." });
    }
  }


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
          if (existing.generation_model === "modele-redige-v1" && existing.status === "ready") {
            const better = await upgradeText(existing, jobId);
            if (alive && better !== existing) {
              setApp(better);
              setBody(better.body);
            }
          }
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
        const ready = res.status === "created" ? await upgradeText(res.application, jobId) : res.application;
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
      void refreshCv();
      return;
    }
    window.open(link.url, "_blank", "noopener");
  }

  async function markSent() {
    if (!app) return;
    try {
      const updated = await markApplicationSent(app.id);
      setApp(updated);
      setConfirmer(false);
      onEnvoyee?.();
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
      ? `Ton pass est actif : ${Math.max(quota.pass_cap - quota.used_30d, 0)} candidatures encore disponibles sur 30 jours.`
      : quota.free_left > 0
        ? "Ta candidature gratuite de la semaine est disponible."
        : `Tu as utilisé ta candidature gratuite de la semaine. La prochaine arrive le ${formatDateFr(quota.next_free_at)}.`
    : "";

  // L'adresse vient d'abord de la candidature, sinon de l'annonce affichée :
  // 13 candidatures sur 13 étaient données sans adresse, alors que l'annonce
  // l'écrivait dans son lien « Postuler par mail » (28/12/2026).
  const destinataire = app?.recipient_email ?? (direct?.kind === "mail" ? direct.contact?.replace(/\s+/g, "") : null) ?? null;
  const adresseDeLAnnonce = !app?.recipient_email || app.recipient_source === "description";
  const objet = objetDemande ?? app?.subject ?? "";
  const lienWhatsApp = direct?.kind === "whatsapp" && body ? lienComplet(direct, body, "") : null;

  const followupDue = app?.followup_due_at ? new Date(app.followup_due_at).getTime() <= now : false;

  if (offreFermee && phase !== "ready") return null;

  return (
    <section className="rap" id="ma-candidature" aria-labelledby={`rap-title-${jobId}`}>
      <div className="rap-head">
        <h3 id={`rap-title-${jobId}`}>Ta candidature</h3>
        <div className="rap-ama">
          <span className="ama-avatar" aria-hidden="true">
            <img src={GUIDE_AVATAR_URL} alt="" className="ama-avatarImg" width={34} height={34} decoding="async" />
          </span>
          <div>
            <strong className="rap-amaName">{GUIDE_NAME}</strong>
            <p className="rap-lead">
              J'écris ta candidature : l'objet, un court message adapté au poste, et l'adresse quand l'annonce la donne. Tu la relis, tu joins ton CV et tu l'envoies toi-même. JobRadar n'envoie jamais rien à ta place.
            </p>
          </div>
        </div>
      </div>

      {phase === "loading" && <p className="rap-muted">Un instant…</p>}

      {phase === "error" && (
        <p className="rap-warn">
          Je n'arrive pas à écrire ta candidature pour le moment. Réessaie dans quelques minutes.
        </p>
      )}

      {(phase === "idle" || phase === "working") && (
        <div className="rap-start">
          <button className="btn btnPrimary" onClick={prepare} disabled={phase === "working" || (quota ? !quota.has_pass && quota.free_left === 0 : false)}>
            {phase === "working" ? `${GUIDE_NAME} lit l'offre et ton CV…` : "Ama écrit ma candidature"}
          </button>
          {phase === "working" && (
            <p className="rap-muted" role="status">Ça prend environ une minute. Tu peux rester sur la page.</p>
          )}
          {phase === "idle" && freeLine && <p className="rap-muted">{freeLine}</p>}
          {phase === "idle" && cv && !cv.hasFile && (
            <p className="rap-muted">
              Pense à ton CV : tu pourras l'ajouter juste après, ici même, pour le joindre à ton e-mail.
            </p>
          )}
          {phase === "idle" && quota && !quota.has_pass && quota.free_left === 0 && (
            <p className="rap-muted">
              Avec le <Link to="/pass?plan=pass_30d">pass 30 jours</Link> ({passPriceLabel()}), tu en as 30 en 30 jours.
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
          Tu as déjà 30 candidatures sur les 30 derniers jours, c'est le maximum du pass. Tu pourras en avoir d'autres dans les jours qui viennent.
        </p>
      )}

      {phase === "gone" && <p className="rap-warn">Cette offre n'est plus en ligne, je ne peux pas écrire ta candidature.</p>}

      {phase === "ready" && app && (
        <div className="rap-mail">
          {destinataire ? (
            <div className="rap-field">
              <span className="rap-label">À</span>
              <span className="rap-value">{destinataire}</span>
              <button className="rap-mini" onClick={() => copy(destinataire, "to")}>
                {copied === "to" ? "Copié" : "Copier"}
              </button>
            </div>
          ) : direct?.kind === "whatsapp" ? (
            <p className="rap-note">
              Le recruteur reçoit les candidatures par WhatsApp. Envoie-lui ce message, puis ton CV.
            </p>
          ) : (
            <p className="rap-note">
              Je n'ai pas trouvé d'adresse e-mail. Copie le message ci-dessous, ouvre l'annonce, puis colle-le là où
              le recruteur demande ta candidature.
              {applyLink && (
                <>
                  {" "}
                  <a href={direct?.kind === "web" ? direct.href : applyLink} target="_blank" rel="noreferrer">
                    Ouvrir l'annonce
                  </a>
                </>
              )}
            </p>
          )}
          {destinataire && adresseDeLAnnonce && (
            <p className="rap-muted">J'ai trouvé cette adresse dans l'annonce. Vérifie-la avant d'envoyer.</p>
          )}

          <div className="rap-field">
            <span className="rap-label">Objet</span>
            <span className="rap-value">{objet}</span>
            <button className="rap-mini" onClick={() => copy(objet, "subject")}>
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
            {lienWhatsApp && !destinataire && (
              <a className="btn btnPrimary" href={lienWhatsApp} target="_blank" rel="noreferrer">
                Ouvrir WhatsApp avec ce message
              </a>
            )}
            {destinataire && (
              <>
                <a className="btn btnPrimary" href={mailtoLink(destinataire, objet, body)}>
                  Ouvrir dans ma messagerie
                </a>
                <a
                  className="btn btnGhost"
                  href={gmailComposeLink(destinataire, objet, body)}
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
            {app.status === "ready" && (
              <button className={cvFresh ? "btn btnPrimary" : "btn btnGhost"} onClick={regenerate} disabled={regenBusy}>
                {regenBusy ? `${GUIDE_NAME} réécrit…` : cvFresh ? "Refaire le message avec mon CV" : "Refaire le message"}
              </button>
            )}
          </div>
          {regenMsg && (
            <p className={regenMsg.kind === "ok" ? "rap-ok" : "rap-warn"} role="status">
              {regenMsg.text}
            </p>
          )}

          {app.match_notes?.exigences?.length ? (
            <div className="rap-match">
              <strong>Ce que demande l'offre, et ce que montre ton CV</strong>
              <ul>
                {app.match_notes.exigences.map((e, i) => (
                  <li key={i} className={e.preuve ? "rap-match-ok" : "rap-match-gap"}>
                    <span className="rap-match-req">{e.exigence}</span>
                    <span className="rap-match-proof">
                      {e.preuve ? e.preuve : "Rien dans ton CV pour l'instant. Si tu l'as fait, ajoute-le à ton CV et au message."}
                    </span>
                  </li>
                ))}
              </ul>
              {!app.match_notes.cv_utilise && (
                <p className="rap-muted">
                  Ce message est écrit sans ton CV. Ajoute ton CV ci-dessous, puis refais le message : il citera tes vraies
                  réalisations.
                </p>
              )}
            </div>
          ) : null}

          <div className="rap-cv">
            <strong>Ton CV</strong> : la messagerie ne peut pas le joindre toute seule. Télécharge-le, puis
            ajoute-le en pièce jointe avant d'envoyer.
            {cv && !cv.hasFile && (
              <p className="rap-muted">
                {cv.hasTextOnly
                  ? "Ton CV est enregistré comme texte sur JobRadar, mais il manque le fichier à joindre. Ajoute ton CV en PDF ou en Word."
                  : "Tu n'as pas encore ajouté de CV. Ajoute-le ici en PDF ou en Word, une seule fois : il servira pour toutes tes candidatures."}
              </p>
            )}
            <div className="rap-actions">
              {cv?.hasFile ? (
                <>
                  <button className="btn btnPrimary" onClick={downloadCv} disabled={cvBusy}>
                    {cvBusy ? "Un instant…" : "Télécharger mon CV"}
                  </button>
                  <button className="btn btnGhost" onClick={() => fileRef.current?.click()} disabled={cvUploading}>
                    {cvUploading ? "Envoi en cours…" : "Remplacer mon CV"}
                  </button>
                </>
              ) : (
                <button className="btn btnPrimary" onClick={() => fileRef.current?.click()} disabled={cvUploading}>
                  {cvUploading ? "Envoi en cours…" : "Ajouter mon CV"}
                </button>
              )}
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="visually-hidden"
                tabIndex={-1}
                aria-hidden="true"
                onChange={onPickCv}
              />
            </div>
            {cv?.hasFile && cv.filename && !cvMsg && <p className="rap-muted">Fichier enregistré : {cv.filename}</p>}
            {cvMsg && (
              <p className={cvMsg.kind === "ok" ? "rap-ok" : "rap-warn"} role="status">
                {cvMsg.text}
              </p>
            )}
            {cvMissing && !cv?.hasFile && (
              <p className="rap-warn">Je ne trouve pas ton fichier de CV. Ajoute-le avec le bouton ci-dessus.</p>
            )}
            {cv && !cv.hasSignature && (
              <p className="rap-muted">
                Ajoute aussi ton nom et ton téléphone dans <Link to="/profile">ton profil</Link> : {GUIDE_NAME} les met en bas
                de tes prochains messages.
              </p>
            )}
          </div>

          {app.status === "ready" && (
            <div className="rap-sent">
              {confirmer ? (
                <>
                  <span>
                    Tu l'as bien envoyée toi-même au recruteur ? Je n'envoie rien à ta place.
                  </span>
                  <button className="btn btnGhost" onClick={markSent}>
                    Oui, elle est partie
                  </button>
                  <button className="btn btnGhost" onClick={() => setConfirmer(false)}>
                    Pas encore
                  </button>
                </>
              ) : (
                <>
                  <button className="btn btnGhost" onClick={() => setConfirmer(true)}>
                    Je l'ai déjà envoyée
                  </button>
                  <span className="rap-muted">Je te préparerai une relance pour dans 7 jours.</span>
                </>
              )}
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
                    {destinataire && (
                      <a
                        className="btn btnPrimary"
                        href={mailtoLink(destinataire, `Relance : ${objet}`, app.followup_body)}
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

          {app.status === "closed" && <p className="rap-muted">C'est rangé. Bonne suite !</p>}
        </div>
      )}

      <p className="rap-safety">Rappel : ne paie jamais personne pour obtenir un emploi. Un vrai recruteur ne te demande pas d'argent.</p>
    </section>
  );
}

export function VerifiedOfferBadge() {
  return (
    <span className="rap-verified" title="Site d'origine connu, offre de moins de 45 jours, adresse ou lien pour postuler trouvé">
      Annonce de moins de 45 jours
    </span>
  );
}
