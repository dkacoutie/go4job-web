import { useSession } from "../lib/useSession";
import { sansEmail } from "../lib/compteNumero";
import { useLienWhatsApp } from "../lib/useLienWhatsApp";
import { useNumeroOuvert } from "../lib/useNumeroOuvert";
import { useToast } from "./useToast";
import "./WhatsAppAlertsOptIn.css";

/**
 * Bloc « offres sur WhatsApp » : en plus de l'e-mail, ou seul canal d'un compte ouvert avec un numéro.
 * Même mécanisme que la section WhatsApp du profil (rpc jobradar_whatsapp_link_start). STOP arrête tout.
 * rappel : n'affiche rien une fois WhatsApp activé (page des offres).
 */
export default function WhatsAppAlertsOptIn({
  userId,
  compact = false,
  rappel = false,
}: {
  userId: string | null;
  compact?: boolean;
  rappel?: boolean;
}) {
  const { pushToast } = useToast();
  const { session } = useSession();
  const seul = sansEmail(session?.user);
  const numeroOuvert = useNumeroOuvert();
  const { etat, busy, error, ouvrir } = useLienWhatsApp(userId);

  async function start() {
    if (busy || !(await ouvrir())) return;
    pushToast({
      kind: "info",
      title: "WhatsApp ouvert",
      message: "Envoie le message déjà écrit à Ama. Elle te répond tout de suite.",
    });
  }

  if (!userId || etat === "loading" || etat === "closed") return null;

  if (etat === "linked") {
    if (rappel) return null;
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
        <div className="waOptIn__title">{seul ? "Reçois tes offres sur WhatsApp" : "Recevoir aussi mes offres sur WhatsApp"}</div>
        <div className="waOptIn__text">
          Gratuit. WhatsApp s’ouvre avec un message déjà écrit pour Ama : envoie-le, et elle te répond tout de suite. Une
          fois par jour au plus, entre 7 h et 20 h. Réponds STOP pour arrêter.
          {!seul && numeroOuvert && " Ce numéro te servira aussi à te connecter."}
        </div>
        {error && <div className="waOptIn__err">{error}</div>}
      </div>
      <button className="btn btnPrimary waOptIn__btn" type="button" onClick={start} disabled={busy}>
        {busy ? "Ouverture…" : seul ? "Recevoir mes offres" : etat === "stopped" ? "Reprendre sur WhatsApp" : "Activer WhatsApp"}
      </button>
    </div>
  );
}
