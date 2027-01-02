import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import ChampNumero from "../ChampNumero";
import { composerNumero, paysDuNumero } from "../../lib/telephone";
import "./AvantDePartir.css";

type Props = {
  metier: string;
  /** Adresse de l'offre : « Continuer sans compte » y mène tout droit. */
  href: string;
  onSansCompte: () => void;
  onNumero: (pays: string, numero: string) => void;
  onFermer: () => void;
};

/** Entre « Postuler » et le site du recruteur : laisser son numéro, ou continuer sans compte. */
export default function AvantDePartir({ metier, href, onSansCompte, onNumero, onFermer }: Props) {
  const [pays, setPays] = useState(paysDuNumero);
  const [numero, setNumero] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const boite = useRef<HTMLDivElement | null>(null);

  // Le clavier ne s'ouvre pas seul : il cacherait « Continuer sans compte ».
  useEffect(() => {
    const avant = document.activeElement as HTMLElement | null;
    boite.current?.focus({ preventScroll: true });
    const garde = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = garde;
      avant?.focus?.({ preventScroll: true });
    };
  }, []);

  const clavier = (e: KeyboardEvent) => {
    if (e.key === "Escape") return onFermer();
    if (e.key !== "Tab" || !boite.current) return;
    const touches = boite.current.querySelectorAll<HTMLElement>("button, a[href], input, select");
    const premier = touches[0];
    const dernier = touches[touches.length - 1];
    if (e.shiftKey && (document.activeElement === premier || document.activeElement === boite.current)) {
      e.preventDefault();
      dernier.focus();
    } else if (!e.shiftKey && document.activeElement === dernier) {
      e.preventDefault();
      premier.focus();
    }
  };

  return (
    <div className="avantPartir" onClick={(e) => e.target === e.currentTarget && onFermer()}>
      <div
        className="avantPartir__boite"
        ref={boite}
        role="dialog"
        aria-modal="true"
        aria-labelledby="avantPartir-titre"
        tabIndex={-1}
        onKeyDown={clavier}
      >
        <button type="button" className="avantPartir__fermer" aria-label="Fermer" onClick={onFermer}>
          ×
        </button>
        <h2 id="avantPartir-titre">Reçois aussi les offres {`«\u00a0${metier}\u00a0»`}</h2>
        <p>Crée ton compte gratuit avec ton numéro. Tu reviens ensuite postuler à cette offre.</p>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!composerNumero(pays, numero)) {
              setErreur(
                !numero.trim()
                  ? "Écris ton numéro, ou continue sans compte."
                  : pays
                    ? "Ce numéro n'est pas complet. Vérifie le pays et les chiffres."
                    : "Choisis le pays de ton numéro.",
              );
              return;
            }
            onNumero(pays, numero);
          }}
        >
          <ChampNumero
            pays={pays}
            onPays={setPays}
            numero={numero}
            onNumero={(v) => {
              setNumero(v);
              setErreur(null);
            }}
          />
          {erreur && (
            <p className="avantPartir__erreur" role="alert">
              {erreur}
            </p>
          )}
          <button type="submit" className="btn btnPrimary">
            Créer mon compte gratuit
          </button>
        </form>
        <a className="btn btnGhost" href={href} target="_blank" rel="noopener noreferrer nofollow" onClick={onSansCompte}>
          Continuer sans compte
        </a>
        <p className="avantPartir__note">Tu passes tout de suite à la page pour postuler.</p>
      </div>
    </div>
  );
}
