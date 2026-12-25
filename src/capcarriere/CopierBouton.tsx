import { useEffect, useRef, useState } from "react";

/** Copie un texte et dit ce qui s'est passe : un clic sans reponse a l'air d'une panne. */
export default function CopierBouton({ texte, children, className = "cc-btn cc-btn--small cc-btn--ghost" }: { texte: string; children: string; className?: string }) {
  const [etat, setEtat] = useState<"" | "ok" | "non">("");
  const minuterie = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(minuterie.current), []);
  const copier = async () => {
    try {
      await navigator.clipboard.writeText(texte);
      setEtat("ok");
    } catch {
      setEtat("non");
    }
    clearTimeout(minuterie.current);
    minuterie.current = setTimeout(() => setEtat(""), 4000);
  };
  return (
    <button type="button" className={className} onClick={() => void copier()}>
      <span role="status">{etat === "ok" ? "Texte copié" : etat === "non" ? "Copie bloquée par le navigateur" : children}</span>
    </button>
  );
}
