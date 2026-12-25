import { useState, type ReactNode } from "react";

export function Champ({ id, label, aide, valeur, onChange, long, type, auto }: { id: string; label: string; aide?: string; valeur: string; onChange: (v: string) => void; long?: boolean; type?: string; auto?: string }) {
  return (
    <label htmlFor={id}>
      {label}
      {aide ? <small>{aide}</small> : null}
      {long ? <textarea id={id} value={valeur} onChange={(e) => onChange(e.target.value)} /> : <input id={id} type={type ?? "text"} autoComplete={auto ?? "off"} value={valeur} onChange={(e) => onChange(e.target.value)} />}
    </label>
  );
}
export function Volet({ titre, aide, ouvert, children }: { titre: string; aide: string; ouvert?: boolean; children: ReactNode }) {
  // Lu une seule fois : sinon la partie se refermait pendant la saisie.
  const [depart] = useState(!!ouvert);
  return (
    <details className="fold" open={depart}>
      <summary>
        <span>
          {titre}
          <small>{aide}</small>
        </span>
      </summary>
      {children}
    </details>
  );
}
export function Pied({ retour, suite, texte }: { retour?: () => void; suite?: () => void; texte?: string }) {
  return (
    <div className="go">
      {retour ? (
        <button type="button" className="btn line s" onClick={retour}>
          Retour
        </button>
      ) : null}
      {suite ? (
        <button type="button" className="btn s" onClick={suite}>
          {texte}
        </button>
      ) : null}
    </div>
  );
}
/** Onglets d'une meme etape. */
export function Choix<T extends string>({ nom, liste, valeur, onChange }: { nom: string; liste: [T, string][]; valeur: T; onChange: (v: T) => void }) {
  return (
    <div className="pick" role="group" aria-label={nom}>
      {liste.map(([k, t]) => (
        <button type="button" key={k} aria-pressed={k === valeur} onClick={() => onChange(k)}>
          {t}
        </button>
      ))}
    </div>
  );
}
/** Une case que l'etudiant coche lui-meme, jamais cochee d'avance. */
export function Case({ id, coche, onChange, children }: { id: string; coche: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="case" htmlFor={id}>
      <input id={id} type="checkbox" checked={coche} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}
