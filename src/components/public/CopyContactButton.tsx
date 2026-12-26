import { useState } from "react";

/** « Copier » à côté de l'adresse ou du numéro d'un recruteur, pour un téléphone sans messagerie réglée. */
export default function CopyContactButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Copie refusée : l'adresse reste affichée et se sélectionne à la main.
    }
  };
  return (
    <button type="button" className="jobDetail__copy" onClick={copy} aria-live="polite">
      {copied ? "Copié" : "Copier"}
    </button>
  );
}
