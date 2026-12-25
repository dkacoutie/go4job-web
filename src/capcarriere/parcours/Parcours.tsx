import { useEffect, useMemo, useRef, useState } from "react";
import { FICHES } from "./donnees.ts";
import { etapes, nettoyer } from "./etapes.ts";
import { bilan, dateDuJour, effet, type Effet } from "./moteur.ts";
import { effacerSouvenir, garderSouvenir, lireSouvenir } from "./memoire.ts";
import { ECRANS } from "./ecrans.ts";
import Question from "./Questions.tsx";
import Resultats from "./Resultats.tsx";
import type { EtapeId, Fiche, Reponses } from "./types.ts";
import "./parcours.css";

export type Etape = EtapeId | "resultats";
type Props = {
  ama: string;
  /** Etape tenue par la page (adresse), pour que le bouton retour du telephone marche. */
  etape?: Etape;
  onEtape?: (e: Etape) => void;
  onOuvrir: (fiches: Fiche[], reponses: Reponses) => void;
  /** Montrer les liens vers les pages officielles. */
  liens?: boolean;
  /** Reponse deja donnee ailleurs, et premiere question a montrer. */
  depart?: Partial<Reponses>;
  premiere?: Etape;
  /** Fiches a ne plus proposer : l'ecole a deja repondu non. */
  exclues?: string[];
  jour?: string;
};

export default function Parcours({ ama, etape, onEtape, onOuvrir, liens = true, depart, premiere = "pays", exclues, jour = dateDuJour() }: Props) {
  const [souvenir] = useState(() => (depart ? null : lireSouvenir()));
  const [r, setR] = useState<Reponses>(souvenir?.reponses ?? depart ?? {});
  const [choix, setChoix] = useState<string[]>(() => (souvenir?.choix ?? []).filter((id) => FICHES.some((f) => f.id === id)));
  const [interne, setInterne] = useState<Etape>((souvenir?.etape as Etape) ?? premiere);
  const [change, setChange] = useState<Effet | null>(null);
  const [corrige, setCorrige] = useState(false);
  const haut = useRef<HTMLDivElement>(null);
  const premier = useRef(true);

  const ordre = useMemo(() => etapes(r, jour), [r, jour]);
  const demandee = etape ?? interne;
  // Une etape devenue inutile, ou inconnue, ramene a la plus proche.
  const ici: Etape = demandee === "resultats" || ordre.includes(demandee) ? demandee : ordre.includes("nationalite") && demandee === "entree" ? "nationalite" : demandee === "precisions" ? "resultats" : "pays";
  const rang = ici === "resultats" ? ordre.length : ordre.indexOf(ici);
  const b = useMemo(() => bilan(r, jour), [r, jour]);

  const aller = (e: Etape) => {
    setInterne(e);
    onEtape?.(e);
  };
  useEffect(() => garderSouvenir({ reponses: r, choix, etape: ici }), [r, choix, ici]);
  useEffect(() => {
    if (premier.current) {
      premier.current = false;
      return;
    }
    haut.current?.scrollIntoView({ block: "start" });
    haut.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  }, [ici]);

  const repondre = (patch: Partial<Reponses>) => {
    const n = nettoyer(r, { ...r, ...patch });
    setR(n);
    setChange(effet(b, bilan(n, jour)));
    const suite = etapes(n, jour);
    const k = suite.indexOf(ici as EtapeId);
    const prochaine = suite[k + 1];
    if (!corrige) return aller(prochaine ?? "resultats");
    // Correction depuis la liste : on y revient, sauf si la correction ouvre une
    // question neuve ou efface une reponse qui en dependait.
    const efface = (e: EtapeId) => ECRANS[e].champs.some((c) => r[c] !== undefined && n[c] === undefined);
    const neuve = suite.slice(k + 1).find((e) => !ordre.includes(e) || efface(e));
    aller(neuve ?? "resultats");
    if (!neuve) setCorrige(false);
  };
  const passer = () => {
    const vide: Partial<Reponses> = {};
    for (const c of ECRANS[ici as EtapeId].champs) vide[c] = undefined;
    // Sans envie precise, on part de ses etudes et des domaines voisins.
    if (ici === "cible") vide.cible = "ouvert";
    repondre(vide);
  };
  const corriger = (e: EtapeId) => {
    setCorrige(true);
    aller(e);
  };

  if (ici === "resultats")
    return (
      <div className="ccp" ref={haut}>
        <div className="ccp-cadre">
          <Barre rang={ordre.length} total={ordre.length} retour={() => corriger(ordre[ordre.length - 1])} />
          <Resultats
            r={r}
            jour={jour}
            choix={choix}
            basculer={(id) => setChoix(choix.includes(id) ? choix.filter((x) => x !== id) : [...choix, id])}
            aller={corriger}
            changer={(patch) => setR({ ...r, ...patch })}
            recommencer={() => {
              effacerSouvenir();
              setR({});
              setChoix([]);
              setChange(null);
              setCorrige(false);
              aller("pays");
            }}
            ouvrir={() => onOuvrir(FICHES.filter((f) => choix.includes(f.id)), r)}
            liens={liens}
            exclues={exclues}
          />
        </div>
      </div>
    );

  const E = ECRANS[ici];
  const n = b.formations.length;
  const voir = rang >= 3 || corrige;
  return (
    <div className="ccp" ref={haut}>
      <div className="ccp-cadre">
        <Barre rang={rang} total={ordre.length} retour={rang ? () => (corrige ? aller("resultats") : aller(ordre[rang - 1])) : undefined} />
        <div className="ccp-colonnes">
          <div className="ccp-question" key={ici}>
            <div className="ccp-ama">
              <img src={ama} alt="Ama, assistante IA" width={192} height={192} />
              <p>{E.ama(r)}</p>
            </div>
            <h1 tabIndex={-1}>{E.titre(r)}</h1>
            <Question etape={ici} r={r} jour={jour} suite={repondre} />
            <button type="button" className="ccp-lien ccp-passer" onClick={passer}>
              Passer cette question
            </button>
          </div>
          <aside className="ccp-direct" aria-live="polite">
            <p className="ccp-direct__titre">Ta liste en ce moment</p>
            <strong key={n}>{n}</strong>
            <p className="ccp-direct__unite">
              {n > 1 ? "formations possibles" : "formation possible"}
              {b.bourses.length ? `, ${b.bourses.length} bourse${b.bourses.length > 1 ? "s" : ""}` : ""}
            </p>
            {change ? (
              <p className="ccp-direct__effet">{change.phrases.join(". ")}</p>
            ) : (
              <p className="ccp-direct__effet">{b.preparatoires.length ? `Et ${b.preparatoires.length} année${b.preparatoires.length > 1 ? "s" : ""} préparatoire${b.preparatoires.length > 1 ? "s" : ""}, à part. ` : ""}Le nombre change à chaque réponse.</p>
            )}
            {rang > 1 && n ? (
              <ul>
                {b.formations.slice(0, 3).map((x) => (
                  <li key={x.fiche.id}>
                    <b>{x.fiche.nom.replace(/ \(.*/, "")}</b>
                    {x.fiche.etablissement.replace(/ \(.*/, "")}, {x.fiche.pays}
                  </li>
                ))}
              </ul>
            ) : null}
            {voir ? (
              <button type="button" onClick={() => aller("resultats")}>
                Voir ma liste maintenant
              </button>
            ) : null}
          </aside>
        </div>
      </div>
    </div>
  );
}

function Barre({ rang, total, retour }: { rang: number; total: number; retour?: () => void }) {
  const fini = rang >= total;
  return (
    <div className="ccp-barre">
      {retour ? (
        <button type="button" className="ccp-lien" onClick={retour}>
          Retour
        </button>
      ) : null}
      <div role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.min(rang + 1, total)} aria-label="Avancement">
        {Array.from({ length: total }, (_, i) => (
          <i key={i} className={i <= rang ? "est-fait" : undefined} />
        ))}
      </div>
      <span>{fini ? "Ta liste" : `${rang + 1} sur ${total}`}</span>
    </div>
  );
}
