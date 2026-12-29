import { useState } from "react";
import { useSession } from "../lib/useSession";
import { sansEmail } from "../lib/compteNumero";
import { useLienWhatsApp } from "../lib/useLienWhatsApp";
import { useNumeroOuvert } from "../lib/useNumeroOuvert";
import { useToast } from "./useToast";
import AjouterEmail from "./AjouterEmail";
import SecoursWhatsApp from "./SecoursWhatsApp";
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
  const { etat, busy, error, message, ouvrir } = useLienWhatsApp(userId);
  const [parEmail, setParEmail] = useState(false);

  async function start() {
    if (busy || !(await ouvrir())) return;
    pushToast({
      kind: "info",
      title: "WhatsApp ouvert",
      message: "Envoie le message déjà écrit à Ama. Elle te répond tout de suite.",
    });
  }

  if (!userId || etat === "loading") return null;

  // Compte sans e-mail ni WhatsApp : rien ne lui parvient, la page le dit et propose les deux moyens.
  if (seul && etat !== "linked" && (parEmail || etat === "closed")) {
    return (
      <div className="waOptIn waOptIn--colonne">
        <div className="waOptIn__title">Tu ne reçois pas encore tes offres</div>
        <div className="waOptIn__text">Ajoute ton adresse : Ama t’envoie les nouvelles offres le matin.</div>
        <AjouterEmail bouton="Recevoir mes offres par e-mail" />
        {etat !== "closed" && (
          <button className="waOptIn__autre" type="button" onClick={() => setParEmail(false)}>
            Utiliser WhatsApp
          </button>
        )}
      </div>
    );
  }
  if (etat === "closed") return null;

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
        <div className="waOptIn__title">{seul ? "Tu ne reçois pas encore tes offres" : "Recevoir aussi mes offres sur WhatsApp"}</div>
        <div className="waOptIn__text">
          Gratuit. WhatsApp s’ouvre avec un message déjà écrit pour Ama : envoie-le, et elle te répond tout de suite. Une
          fois par jour au plus, entre 7 h et 20 h. Réponds STOP pour arrêter.
          {!seul && numeroOuvert && " Ce numéro te servira aussi à te connecter."}
        </div>
        {error && <div className="waOptIn__err">{error}</div>}
        {message && <SecoursWhatsApp message={message} />}
        {seul && (
          <button className="waOptIn__autre" type="button" onClick={() => setParEmail(true)}>
            Je préfère l’e-mail
          </button>
        )}
      </div>
      <button className="btn btnPrimary waOptIn__btn" type="button" onClick={start} disabled={busy}>
        {busy ? "Ouverture…" : seul ? "Recevoir sur WhatsApp" : etat === "stopped" ? "Reprendre sur WhatsApp" : "Activer WhatsApp"}
      </button>
    </div>
  );
}
