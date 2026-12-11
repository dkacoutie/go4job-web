import { useEffect, useRef, useState } from "react";
import { buildJobShareMessage, buildJobShareUrl, type ShareableJob } from "../../lib/jobShare";
import { trackShare } from "../../lib/analytics";
import "./ShareJobButton.css";

type Props = {
  job: ShareableJob;
  /** Compte qui partage (pour le parrainage). Absent pour un visiteur. */
  userId?: string | null;
  className?: string;
  label?: string;
};

// Bouton "Partager à quelqu'un" : WhatsApp, Telegram, e-mail, copier le lien,
// et le menu de partage du telephone quand il existe. Rien n'est envoye par
// JobRadar : c'est la personne qui choisit a qui elle envoie le message.
export default function ShareJobButton({ job, userId, className, label = "Partager à quelqu'un" }: Props) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const url = buildJobShareUrl(job.id, userId);
  const message = buildJobShareMessage(job, url);
  const subject = `Une offre pour toi : ${job.title?.trim() || "offre d'emploi"}`;
  const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onClick = (event: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  const note = (channel: string) => {
    trackShare({ method: channel, itemId: job.id });
  };

  const copy = async () => {
    note("copy");
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt("Copie ce message :", message);
    }
  };

  const nativeShare = async () => {
    note("native");
    try {
      await navigator.share({ title: subject, text: message });
      setOpen(false);
    } catch {
      // annule par la personne
    }
  };

  return (
    <div className={`shareJob${className ? ` ${className}` : ""}`} ref={panelRef}>
      <button
        type="button"
        className="btn shareJob__trigger"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((v) => !v)}
      >
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="18" cy="5" r="3" />
          <circle cx="6" cy="12" r="3" />
          <circle cx="18" cy="19" r="3" />
          <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
        </svg>
        {label}
      </button>

      {open && (
        <div className="shareJob__panel" role="menu">
          <p className="shareJob__intro">Tu connais quelqu'un pour ce poste ? Envoie-lui l'offre, elle est gratuite à lire.</p>
          <div className="shareJob__options">
            <a
              role="menuitem"
              className="shareJob__opt shareJob__opt--wa"
              href={`https://wa.me/?text=${encodeURIComponent(message)}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => note("whatsapp")}
            >
              WhatsApp
            </a>
            <a
              role="menuitem"
              className="shareJob__opt shareJob__opt--tg"
              href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(
                message.replace(`: ${url}`, "")
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => note("telegram")}
            >
              Telegram
            </a>
            <a
              role="menuitem"
              className="shareJob__opt"
              href={`mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`}
              onClick={() => note("email")}
            >
              E-mail
            </a>
            <button role="menuitem" type="button" className="shareJob__opt" onClick={copy}>
              {copied ? "Message copié" : "Copier le message"}
            </button>
            {canNativeShare && (
              <button role="menuitem" type="button" className="shareJob__opt" onClick={nativeShare}>
                Autres applis
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
