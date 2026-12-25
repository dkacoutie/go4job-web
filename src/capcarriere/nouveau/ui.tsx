import type { ReactNode } from "react";
import { GUIDE_AVATAR_URL } from "../../lib/jobradarVoice";
import type { CvDoc } from "../cvPdf.ts";
import type { Remarque } from "../verifier.ts";
import { MAYA_REPONSE, QUESTION_EXEMPLE } from "./exemple.ts";

const trait = { width: 20, height: 20, viewBox: "0 0 20 20", fill: "none", stroke: "currentColor", strokeWidth: 2.6, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
export const Coche = () => (
  <svg {...trait}>
    <path d="M3.5 10.5l4.2 4.2L16.5 5.8" />
  </svg>
);
const Alerte = () => (
  <svg {...trait}>
    <path d="M10 4v7.5M10 15.8v.1" />
  </svg>
);

export function Ticks({ lignes }: { lignes: ReactNode[] }) {
  return (
    <ul className="ticks">
      {lignes.map((l, i) => (
        <li key={i}>
          <Coche />
          <span>{l}</span>
        </li>
      ))}
    </ul>
  );
}

/** Photo en deux tailles : le telephone charge la petite. */
export function Photo({ nom, alt, className = "photo", vite }: { nom: string; alt: string; className?: string; vite?: boolean }) {
  const u = `/capcarriere/images/${nom}`;
  return <img className={className} src={`${u}.webp`} srcSet={`${u}-720.webp 720w, ${u}.webp 1280w`} sizes="(max-width: 820px) 100vw, 640px" width={1280} height={720} alt={alt} loading={vite ? "eager" : "lazy"} decoding="async" />;
}

export const Exemple = () => <span className="ex">Exemple, étudiante fictive</span>;

export function Ama({ children }: { children: ReactNode }) {
  return (
    <div className="who">
      <img src={GUIDE_AVATAR_URL} alt="" width={192} height={192} />
      <div>
        <b>Ama, assistante IA</b>
        {children}
      </div>
    </div>
  );
}

/** Le CV a l'ecran, dessine comme le PDF. */
export function FeuilleCv({ cv }: { cv: CvDoc }) {
  return (
    <div className="sheet">
      <div>
        <div className="top">
          <p className="n">{cv.nom}</p>
          <p className="v">{cv.vise}</p>
          <p className="c">{cv.contact.join("  |  ")}</p>
        </div>
        <div className="in">
          {cv.profil ? <p>{cv.profil}</p> : null}
          {cv.sections.map((s) => (
            <div key={s.titre}>
              <p className="t">{s.titre}</p>
              {s.type === "entrees" &&
                s.entrees.map((e, i) => (
                  <div className="e" key={i}>
                    <div>
                      <b>{e.titre}</b>
                      <em>{e.dates}</em>
                    </div>
                    <p className="l">{e.lieu}</p>
                    {e.details.map((d, j) => (
                      <p className="d" key={j}>
                        {d}
                      </p>
                    ))}
                  </div>
                ))}
              {s.type === "lignes" &&
                s.lignes.map(([a, t], i) => (
                  <div className={a ? "g" : undefined} key={i}>
                    {a ? <b>{a}</b> : null}
                    <p>{t}</p>
                  </div>
                ))}
              {s.type === "texte" && <p>{s.texte}</p>}
              {s.type === "puces" &&
                s.puces.map((x, i) => (
                  <p className="d" key={i}>
                    {x}
                  </p>
                ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Remarques({ liste }: { liste: Remarque[] }) {
  return (
    <ul className="rem">
      {liste.map((x, i) => (
        <li key={i} className={x.ok ? "oui" : "non"}>
          {x.ok ? <Coche /> : <Alerte />}
          <span>{x.texte}</span>
        </li>
      ))}
    </ul>
  );
}

export function Note({ note }: { note: number }) {
  const n = Math.max(0, Math.min(10, note));
  return (
    <div className="score">
      <strong>{n}/10</strong>
      <div className="bar">
        <i style={{ width: `${n * 10}%` }} />
      </div>
    </div>
  );
}

/** Extrait fige d'une seance, toujours signale comme exemple. */
export function EntretienExemple() {
  return (
    <>
      <Ama>
        <Exemple />
      </Ama>
      <p className="small ctx">Maya vise un master en économie du développement. Ama joue le jury.</p>
      <p className="q">{QUESTION_EXEMPLE}</p>
      <div className="said">
        <b>La réponse de Maya, à voix haute</b>«&nbsp;{MAYA_REPONSE}&nbsp;»
      </div>
      <div className="fb">
        <p>
          <b>Exemple de retour d'Ama</b>
        </p>
        <Note note={6} />
        <p>
          <b>Ce qui passe bien.</b> Tu relies le master à ton stage.
        </p>
        <p>
          <b>À reprendre.</b> «&nbsp;De bonnes universités&nbsp;» vaut pour tout le monde. Cite un cours qui te manque.
        </p>
        <div className="better">
          <b>Mieux dit</b>
          <br />
          «&nbsp;Ce master apprend à évaluer un projet de développement. C'est ce qui m'a manqué pendant mon stage&nbsp;: j'avais 320 questionnaires et aucune méthode pour mesurer l'effet d'un prêt.&nbsp;»
        </div>
      </div>
    </>
  );
}
