import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import CopyContactButton from "../public/CopyContactButton";
import { openGuide } from "../guide/guideEvents";
import { GUIDE_NAME } from "../../lib/jobradarVoice";
import { trackApplyOutcome } from "../../lib/quickAlert";
import type { DirectApply } from "../../lib/jobDescriptionFormat";
import "./ApresPostuler.css";

// Au retour de « Postuler » (28/12/2026) : on demande si la candidature est
// partie, au lieu de le supposer. « Je n'y arrive pas » ouvre une aide précise
// et compte le motif, sans rien savoir de la personne : c'est ce relevé qui dit
// chaque semaine quoi corriger.

export type Motif = "mail" | "whatsapp" | "appel" | "trouve" | "page" | "compte" | "message" | "cv" | "argent";

const LIBELLES: Record<Motif, string> = {
  mail: "L'e-mail ne s'ouvre pas",
  whatsapp: "WhatsApp ne s'ouvre pas",
  appel: "Personne ne répond",
  trouve: "Je ne vois pas où postuler",
  page: "La page ne s'ouvre pas",
  compte: "On me demande un compte",
  message: "Je ne sais pas quoi envoyer",
  cv: "Je n'ai pas de CV",
  argent: "On me demande de l'argent",
};

const FIN: Motif[] = ["message", "cv", "argent"];
const PAR_MOYEN: Record<DirectApply["kind"] | "site", Motif[]> = {
  mail: ["mail", ...FIN],
  whatsapp: ["whatsapp", ...FIN],
  phone: ["appel", "cv", "argent"],
  web: ["trouve", "page", "compte", ...FIN],
  site: ["trouve", "page", "compte", ...FIN],
};

type Props = {
  direct: DirectApply | null;
  /** Personne connectée : la réponse est gardée dans « Mes candidatures ». */
  connecte: boolean;
  /** Déjà marquée envoyée par la personne. */
  envoyee?: boolean;
  occupe?: boolean;
  /** Retour récent : amener la question à l'écran. */
  defiler?: boolean;
  onEnvoyee?: () => void;
  onPasEnvoyee?: () => void;
  /** Ouvre l'aide d'Ama pour écrire le message. */
  onMessage: () => void;
  /** Proposition d'alerte, pour une personne sans compte. */
  children?: ReactNode;
};

type Reponse = "oui" | "non" | "bloque" | null;

export default function ApresPostuler({ direct, connecte, envoyee, occupe, defiler, onEnvoyee, onPasEnvoyee, onMessage, children }: Props) {
  const [reponse, setReponse] = useState<Reponse>(null);
  const [motif, setMotif] = useState<Motif | null>(null);
  const boite = useRef<HTMLDivElement | null>(null);
  const motifs = PAR_MOYEN[direct?.kind ?? "site"];

  // Au retour sur la page, la question est sous les yeux, pas plus bas.
  useEffect(() => {
    if (envoyee || !defiler) return;
    const montrer = () => {
      if (document.visibilityState === "visible") boite.current?.scrollIntoView({ block: "center" });
    };
    montrer();
    document.addEventListener("visibilitychange", montrer, { once: true });
    return () => document.removeEventListener("visibilitychange", montrer);
  }, [envoyee, defiler]);

  const repondre = (r: Exclude<Reponse, null>) => {
    setReponse(r);
    setMotif(null);
    if (r === "oui") {
      trackApplyOutcome("envoyee");
      onEnvoyee?.();
    } else if (r === "non") {
      trackApplyOutcome("pasencore");
    }
  };

  const choisirMotif = (m: Motif) => {
    setMotif(m);
    trackApplyOutcome(`bloque_${m}`);
  };

  if (envoyee) {
    return (
      <div className="apresPostuler" role="status">
        <p className="apresPostuler__titre">Tu as envoyé cette candidature.</p>
        <button type="button" className="apresPostuler__lien" disabled={occupe} onClick={onPasEnvoyee}>
          En fait, je ne l'ai pas envoyée
        </button>
      </div>
    );
  }

  return (
    <div className="apresPostuler" ref={boite}>
      <p className="apresPostuler__titre">As-tu envoyé ta candidature ?</p>
      <div className="apresPostuler__choix">
        <button type="button" className="btn btnGhost" aria-pressed={reponse === "oui"} disabled={occupe} onClick={() => repondre("oui")}>
          Oui, elle est partie
        </button>
        <button type="button" className="btn btnGhost" aria-pressed={reponse === "non"} onClick={() => repondre("non")}>
          Pas encore
        </button>
        <button type="button" className="btn btnGhost" aria-pressed={reponse === "bloque"} onClick={() => repondre("bloque")}>
          Je n'y arrive pas
        </button>
      </div>

      <div aria-live="polite">
        {reponse === "oui" && (
          <p>{connecte ? "C'est noté dans « Mes candidatures »." : "Bravo ! Surveille ton téléphone et tes e-mails."}</p>
        )}
        {reponse === "non" && (
          <p>
            {connecte
              ? "Pas de souci. L'offre t'attend dans « Mes candidatures »."
              : "Pas de souci. Reprends les étapes juste au-dessus."}
          </p>
        )}
        {reponse === "bloque" && (
          <>
            <p className="apresPostuler__sous">Qu'est-ce qui te bloque ?</p>
            <div className="apresPostuler__motifs">
              {motifs.map((m) => (
                <button key={m} type="button" aria-pressed={motif === m} onClick={() => choisirMotif(m)}>
                  {LIBELLES[m]}
                </button>
              ))}
            </div>
            {motif && (
              <div className="apresPostuler__aide">
                <Aide motif={motif} direct={direct} onMessage={onMessage} />
              </div>
            )}
            <button type="button" className="apresPostuler__lien" onClick={() => openGuide()}>
              Autre chose ? Demande à {GUIDE_NAME}
            </button>
          </>
        )}
      </div>

      {children}
    </div>
  );
}

function Aide({ motif, direct, onMessage }: { motif: Motif; direct: DirectApply | null; onMessage: () => void }) {
  const contact = direct?.contact;
  switch (motif) {
    case "mail":
      return (
        <>
          <p>Ouvre toi-même ton application d'e-mail et écris à cette adresse. L'objet et le message sont à copier juste au-dessus.</p>
          {contact && (
            <p className="jobDetail__contact">
              <strong>{contact}</strong>
              <CopyContactButton value={contact} quoi="l'adresse" />
            </p>
          )}
        </>
      );
    case "whatsapp":
      return (
        <>
          <p>Enregistre ce numéro dans ton téléphone, puis ouvre WhatsApp et écris-lui.</p>
          {contact && (
            <p className="jobDetail__contact">
              <strong>{contact}</strong>
              <CopyContactButton value={contact} quoi="le numéro" />
            </p>
          )}
        </>
      );
    case "appel":
      return <p>Rappelle en semaine, pendant les heures de bureau. Tu peux aussi envoyer un SMS avec ton nom et le poste.</p>;
    case "trouve":
      return <p>Descends jusqu'en bas de l'annonce. Cherche une adresse e-mail, un numéro ou le mot « Postuler ».</p>;
    case "page":
      return (
        <p>
          Tu viens de Facebook ? Touche les trois points en haut de l'écran, puis « Ouvrir dans le navigateur ». Touche
          encore « Postuler ». Ça ne marche toujours pas ? Réessaie dans quelques minutes.
        </p>
      );
    case "compte":
      return <p>Certains sites le demandent. Crée un compte gratuit avec ton e-mail ou ton numéro, puis rouvre l'offre ici. Ne paie rien.</p>;
    case "message":
      return (
        <>
          <p>Envoie ton CV avec un court message. {GUIDE_NAME} peut écrire ce message pour toi.</p>
          <button type="button" className="btn btnPrimary" onClick={onMessage}>
            {GUIDE_NAME} écrit ma candidature
          </button>
        </>
      );
    case "cv":
      return (
        <>
          <p>Une page suffit : ton nom, ton numéro, le poste, tes expériences et tes diplômes.</p>
          <Link className="btn btnPrimary" to="/cv-ats">
            Voir le guide CV gratuit
          </Link>
        </>
      );
    case "argent":
      return <p>Arrête tout et ne paie rien. Un vrai recruteur ne demande jamais d'argent. Signale l'offre en bas de cette page.</p>;
  }
}
