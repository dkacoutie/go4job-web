import { useSession } from "../lib/useSession";
import { sansEmail } from "../lib/compteNumero";
import { useLienWhatsApp } from "../lib/useLienWhatsApp";
import { useNumeroOuvert } from "../lib/useNumeroOuvert";
import { useToast } from "./useToast";
import SecoursWhatsApp from "./SecoursWhatsApp";
import "./WhatsAppAlertsOptIn.css";

/**
 * Bloc « offres sur WhatsApp » : en plus de l'e-mail, ou seul canal d'un compte ouvert avec un numéro.
 * Même mécanisme que la section WhatsApp du profil (rpc jobradar_whatsapp_link_start). STOP arrête tout.
 */
export default function WhatsAppAlertsOptIn({
  userId,
  compact = false,
}: {
  userId: string | null;
  compact?: boolean;
}) {
  const { pushToast } = useToast();
  const { session } = useSession();
  const seul = sansEmail(session?.user);
  const numeroOuvert = useNumeroOuvert();
  const { etat, busy, error, message, ouvrir } = useLienWhatsApp(userId);

  async function start() {
    if (busy || !(await ouvrir())) return;
    pushToast({
      kind: "info",
      title: "WhatsApp ouvert",
      message: "Envoie le message déjà écrit à Ama. Elle te répond tout de suite.",
    });
  }

  if (!userId || etat === "loading") return null;

  // Compte sans e-mail ni WhatsApp : le choix est posé en haut de toutes les pages (RappelCanal).
  if (seul && (etat === "none" || etat === "closed")) {
    return compact ? <div className="waOptIn__text">Choisis en haut de la page : WhatsApp ou e-mail.</div> : null;
  }
  if (etat === "closed") return null;

  if (etat === "linked") {
    return (
      <div className={`waOptIn waOptIn--on${compact ? " waOptIn--compact" : ""}`}>
        <span className="waOptIn__dot" aria-hidden="true" />
        <div>
          <div className="waOptIn__title">WhatsApp activé</div>
          <div className="waOptIn__text">
            Ama t’envoie {seul ? "" : "aussi "}tes offres d’emploi sur WhatsApp. Touche « Recevoir demain » sous son message pour
            recevoir celles du lendemain.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`waOptIn${compact ? " waOptIn--compact" : ""}`}>
      <div>
        <div className="waOptIn__title">{seul ? "Tes offres sur WhatsApp sont arrêtées" : "Recevoir aussi mes offres sur WhatsApp"}</div>
        <div className="waOptIn__text">
          Gratuit. WhatsApp s’ouvre avec un message déjà écrit pour Ama : envoie-le, et elle te répond tout de suite. Une
          fois par jour au plus, entre 7 h et 20 h. Réponds STOP pour arrêter.
          {!seul && numeroOuvert && " Ce numéro te servira aussi à te connecter."}
        </div>
        {error && <div className="waOptIn__err">{error}</div>}
        {message && <SecoursWhatsApp message={message} />}
      </div>
      <button className="btn btnPrimary waOptIn__btn" type="button" onClick={start} disabled={busy}>
        {busy ? "Ouverture…" : etat === "stopped" ? "Reprendre sur WhatsApp" : "Activer WhatsApp"}
      </button>
    </div>
  );
}
