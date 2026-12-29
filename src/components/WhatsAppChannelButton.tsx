import { WHATSAPP_CHANNEL_URL } from "../lib/jobradarVoice";
import { trackJoinWhatsAppChannel } from "../lib/analytics";
import "./WhatsAppChannelButton.css";

type Props = {
  /** Endroit du site ou le bouton est affiche (pour les statistiques). */
  place: string;
  /** Phrase courte affichee a cote du bouton. Rien = bouton seul. */
  text?: string;
  className?: string;
  /** "card" : petite carte verticale (titre, phrase, bouton) pour une colonne latérale.
   *  "lien" : une phrase sans bouton vert, pour les fiches d'offre. */
  variant?: "inline" | "card" | "lien";
};

// Bouton "Suivre la chaine WhatsApp" de JobRadar. Ne s'affiche pas si la
// chaine n'est pas configuree (WHATSAPP_CHANNEL_URL = null).
export default function WhatsAppChannelButton({ place, text, className, variant = "inline" }: Props) {
  if (!WHATSAPP_CHANNEL_URL) return null;
  // Fiche d'offre (28/12/2026) : un candidat à qui l'annonce disait « postule par
  // WhatsApp » a touché le bouton vert et s'est retrouvé sur notre chaîne.
  if (variant === "lien") {
    return (
      <p className={`waLien ${className ?? ""}`.trim()}>
        D'autres offres passent sur{" "}
        <a
          href={WHATSAPP_CHANNEL_URL}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="whatsapp-channel-button"
          onClick={() => trackJoinWhatsAppChannel({ place })}
        >
          la chaîne JobRadar
        </a>
        . On n'y postule pas.
      </p>
    );
  }
  const link = (
    <a
      className="waChannelBtn"
      href={WHATSAPP_CHANNEL_URL}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="whatsapp-channel-button"
      onClick={() => trackJoinWhatsAppChannel({ place })}
    >
      <svg className="waChannelBtn__icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path
          fill="currentColor"
          d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.3-.4.8-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2c0 1.3.9 2.5 1 2.7.1.2 1.8 2.8 4.4 3.9 1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.7-.3Z"
        />
      </svg>
      Suivre la chaîne WhatsApp
    </a>
  );
  if (!text) return <span className={className}>{link}</span>;
  if (variant === "card") {
    return (
      <aside className={`waCard ${className ?? ""}`.trim()} aria-label="Chaîne WhatsApp JobRadar">
        <p className="waCard__title">Chaîne WhatsApp JobRadar</p>
        <p className="waCard__text">{text}</p>
        {link}
      </aside>
    );
  }
  return (
    <div className={`waChannel ${className ?? ""}`.trim()}>
      <p className="waChannel__text">{text}</p>
      {link}
    </div>
  );
}
