import { useId, useState, type ReactNode } from "react";
import { completer, comprendre, normaliser, suggerer } from "./comprendre.ts";
import { DOMAINES, nomDomaine } from "./domaines.ts";
import { chercherPays, nomPays } from "./moteur.ts";

export function Coche() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3.5 10.5l4.2 4.2L16.5 5.8" />
    </svg>
  );
}
export function Loupe() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
      <circle cx="8.6" cy="8.6" r="5.2" />
      <path d="M12.6 12.6l4 4" />
    </svg>
  );
}

export function Choix({ titre, note, actif, onClick, petit }: { titre: string; note?: string; actif: boolean; onClick: () => void; petit?: boolean }) {
  return (
    <button type="button" className={petit ? "ccp-puce" : "ccp-choix"} aria-pressed={actif} onClick={onClick}>
      {titre}
      {note ? <small>{note}</small> : null}
    </button>
  );
}

export function Groupe({ titre, aide, children }: { titre: string; aide?: string; children: ReactNode }) {
  const id = useId();
  return (
    <div className="ccp-groupe" role="group" aria-labelledby={id}>
      <p className="ccp-groupe__titre" id={id}>
        {titre}
      </p>
      {aide ? <p className="ccp-aide">{aide}</p> : null}
      <div className="ccp-puces">{children}</div>
    </div>
  );
}

/**
 * Filiere ecrite librement. Les mots du candidat restent tels quels ; les
 * suggestions completent s'il le veut, et ce qui est compris est montre dessous.
 */
export function ChampFiliere({ valeur, onTexte, onGarder, label, exemple }: { valeur: string; onTexte: (t: string) => void; onGarder: () => void; label: string; exemple: string }) {
  const id = useId();
  const [choisi, setChoisi] = useState(valeur);
  const liste = valeur.trim().length > 1 && valeur !== choisi ? suggerer(valeur, 4).filter((s) => normaliser(completer(valeur, s.nom)) !== normaliser(valeur)) : [];
  return (
    <div className="ccp-champ">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="text"
        value={valeur}
        placeholder={exemple}
        maxLength={140}
        autoComplete="off"
        autoCapitalize="sentences"
        enterKeyHint="done"
        onChange={(e) => onTexte((e.target as HTMLInputElement).value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            setChoisi(valeur);
            onGarder();
            (e.target as HTMLInputElement).blur();
          }
        }}
      />
      {liste.length ? (
        <div className="ccp-suggestions" role="group" aria-label="Suggestions">
          {liste.map((s) => {
            const t = completer(valeur, s.nom);
            return (
              <button
                type="button"
                key={s.nom}
                onClick={() => {
                  setChoisi(t);
                  onTexte(t);
                }}
              >
                <Loupe />
                <span>
                  {t}
                  <small>{nomDomaine(s.domaine)}</small>
                </span>
              </button>
            );
          })}
          <button type="button" className="ccp-suggestions__garder" onClick={() => {
              setChoisi(valeur);
              onGarder();
            }}>
            <Coche />
            <span>Garder mes mots</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

const COURANTS = ["gestion", "économie", "informatique", "ingénierie", "santé", "droit", "communication", "agriculture et environnement"];

/** Domaines compris, a confirmer ou a corriger. */
export function DomainesCompris({ texte, valeur, onChange, max = 3 }: { texte: string; valeur: string[]; onChange: (d: string[]) => void; max?: number }) {
  const [tout, setTout] = useState(false);
  const compris = comprendre(texte).domaines.map((d) => d.id);
  const visibles = [...new Set([...compris, ...valeur])];
  const base = visibles.length ? visibles : COURANTS;
  const liste = tout ? [...base, ...DOMAINES.map((d) => d.id).filter((d) => !base.includes(d))] : base;
  const bascule = (d: string) => onChange(valeur.includes(d) ? valeur.filter((x) => x !== d) : [...valeur, d].slice(-max));
  return (
    <div className="ccp-puces">
      {liste.map((d) => (
        <Choix key={d} petit titre={nomDomaine(d)} actif={valeur.includes(d)} onClick={() => bascule(d)} />
      ))}
      {tout ? null : (
        <button type="button" className="ccp-puce ccp-puce--autre" onClick={() => setTout(true)}>
          {visibles.length ? "Autre domaine" : "Tous les domaines"}
        </button>
      )}
    </div>
  );
}

export function ChampPays({ label, valeur, onChange }: { label: string; valeur?: string; onChange: (code: string | undefined) => void }) {
  const id = useId();
  const [texte, setTexte] = useState(valeur ? nomPays(valeur) : "");
  const liste = valeur ? [] : chercherPays(texte, 5);
  return (
    <div className="ccp-champ">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="text"
        value={texte}
        placeholder="Écris les premières lettres"
        autoComplete="off"
        onChange={(e) => {
          const t = (e.target as HTMLInputElement).value;
          setTexte(t);
          const exact = chercherPays(t, 1)[0];
          onChange(exact && normaliser(exact.nom) === normaliser(t) ? exact.code : undefined);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && liste[0]) {
            e.preventDefault();
            setTexte(liste[0].nom);
            onChange(liste[0].code);
          }
        }}
      />
      {liste.length ? (
        <div className="ccp-suggestions" role="group" aria-label="Pays proposés">
          {liste.map((p) => (
            <button
              type="button"
              key={p.code}
              onClick={() => {
                setTexte(p.nom);
                onChange(p.code);
              }}
            >
              <span>{p.nom}</span>
            </button>
          ))}
        </div>
      ) : null}
      {!valeur && texte.trim().length > 2 && !liste.length ? <p className="ccp-aide">Aucun pays trouvé. Vérifie l'orthographe, ou passe la question.</p> : null}
    </div>
  );
}
