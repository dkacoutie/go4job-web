import { useState } from "react";

/** « Copier » à côté d'une adresse, d'un numéro, d'un objet ou d'un message, pour un téléphone sans messagerie réglée. */
export default function CopyContactButton({ value, quoi }: { value: string; quoi?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Copie refusée : le texte reste affiché et se sélectionne à la main.
    }
  };
  return (
    <button type="button" className="jobDetail__copy" onClick={copy} aria-live="polite" aria-label={quoi ? (copied ? `Copié : ${quoi}` : `Copier ${quoi}`) : undefined}>
      {copied ? "Copié" : "Copier"}
    </button>
  );
}
