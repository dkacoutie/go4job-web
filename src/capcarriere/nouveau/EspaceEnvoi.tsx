import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { dateDuJour, dateLongue } from "../parcours/moteur.ts";
import { verifierCv, verifierLettre, type Remarque } from "../verifier.ts";
import { Choix, Pied } from "./champs.tsx";
import { CHEMINS, IA_OUVERTE, PACK } from "./contenu.ts";
import { cvAVerifier, ficheDe, type Candidature, type Dossier, type Statut } from "./dossier.ts";
import { ADMIS, ENVOI } from "./pays.ts";
import { etatsPiece, minuscule, PERIME, piecesDe, pretes, type Piece } from "./pieces.ts";
import { Remarques } from "./ui.tsx";

// Etape 4 : pieces, depot, reponse de l'ecole. On ne depose jamais a sa place.

type Onglet = "pieces" | "envoi" | "reponse";
type Props = { d: Dossier; c?: Candidature; setD: (f: (x: Dossier) => Dossier) => void; changer: (id: string, p: Partial<Candidature>) => void; ouvert: boolean; barriere: ReactNode; retour: () => void; choisir: () => void };

export default function VueEnvoi({ d, c, setD, changer, ouvert, barriere, retour, choisir }: Props) {
  const [onglet, setOnglet] = useState<Onglet>("pieces");
  if (!c)
    return (
      <>
        <h1>Envoie ta candidature</h1>
        <p>Choisis d'abord une formation, et la liste de ses pièces s'affiche ici.</p>
        <Pied suite={choisir} texte="Choisir une formation" />
      </>
    );
  const pieces = piecesDe(c, d.candidatures);
  return (
    <>
      <h1>Envoie ta candidature</h1>
      <p>
        {c.nom}, {c.etablissement}. Tu fais chaque étape toi-même, la liste t'évite d'en oublier une.
      </p>
      {ouvert ? (
        <>
          <Choix nom="Partie de l'envoi" liste={[["pieces", "Pièces"], ["envoi", "Dépôt"], ["reponse", "Réponse"]]} valeur={onglet} onChange={setOnglet} />
          {onglet === "pieces" ? <Pieces {...{ d, c, setD, changer, pieces }} /> : onglet === "envoi" ? <Depot {...{ d, c, changer, pieces }} /> : <Reponse {...{ c, changer }} />}
        </>
      ) : (
        <>
          <Faits c={c} />
          <div className="grp">
            <h2>{pieces.length} pièces à réunir</h2>
            <p>{pieces.map((p) => p.nom).join(", ")}.</p>
            <p className="haut">Avec le pack, tu suis chaque pièce, tu fais vérifier ton CV et ton texte, et tu notes tes dépôts.</p>
          </div>
          {barriere}
        </>
      )}
      <Pied retour={retour} />
    </>
  );
}

function Faits({ c }: { c: Candidature }) {
  const f = ficheDe(c);
  if (!f) return <p className="info">Tu as ajouté cette formation toi-même. Note la date limite et la liste des pièces depuis le site de l'école.</p>;
  return (
    <dl className="faits">
      <div>
        <dt>Date limite</dt>
        <dd>
          {f.date_limite}
          {f.statut_date === "2027 confirmée" ? "" : ". À confirmer sur la page officielle."}
        </dd>
      </div>
      <div>
        <dt>Comment postuler</dt>
        <dd>{f.comment_postuler}</dd>
      </div>
      <div>
        <dt>Page officielle</dt>
        <dd>
          <a href={f.url} target="_blank" rel="noopener noreferrer">
            Ouvrir la page de l'école
          </a>
          , lue le {dateLongue(f.verifie_le)}
        </dd>
      </div>
    </dl>
  );
}

function Pieces({ d, c, setD, changer, pieces }: Pick<Props, "d" | "setD" | "changer"> & { c: Candidature; pieces: Piece[] }) {
  const [ouvert, setOuvert] = useState("");
  const [remarques, setRemarques] = useState<Remarque[] | null>(null);
  const jour = dateDuJour();
  const n = pretes(d, pieces);
  const verif = (id: string) => id === "cv" || id === "lettre";
  return (
    <div className="grp">
      <h2>
        {n} pièce{n > 1 ? "s" : ""} prête{n > 1 ? "s" : ""} sur {pieces.length}
      </h2>
      <div className="bar" style={{ flex: "none" }}>
        <i style={{ width: `${(n / pieces.length) * 100}%` }} />
      </div>
      <ul className="pcs2">
        {pieces.map((p) => {
          const etat = d.pieces[p.cle] ?? "demander";
          const fin = d.expire[p.id] ?? "";
          return (
            <li key={p.cle} className={etat === "prete" ? "ok" : undefined}>
              <b>{p.nom}</b>
              <p className="small source">{p.citee ? "Demandée par cette école." : "Souvent demandée. Confirme dans la liste de l'école."}{p.aussi.length ? ` Sert aussi à\u00a0: ${p.aussi.join(", ")}.` : ""}</p>
              <p>{p.explication}</p>
              {etat === "prete" ? null : <p className="small">{p.delai}</p>}
              <div className="etats" role="group" aria-label={`Où en est : ${p.nom}`}>
                {etatsPiece(p.id).map(([k, t]) => (
                  <button type="button" key={k} aria-pressed={etat === k} onClick={() => setD((x) => ({ ...x, pieces: { ...x.pieces, [p.cle]: k } }))}>
                    {t}
                  </button>
                ))}
              </div>
              <div>
                {verif(p.id) ? (
                  <button
                    type="button"
                    className="lien"
                    aria-expanded={ouvert === p.id}
                    onClick={() => {
                      setOuvert(ouvert === p.id ? "" : p.id);
                      setRemarques(null);
                    }}
                  >
                    {ouvert === p.id ? "Fermer" : p.id === "cv" ? "Vérifier mon CV" : "Vérifier mon texte ici"}
                  </button>
                ) : null}
              </div>
              {PERIME.includes(p.id) ? (
                <label htmlFor={`x-${p.id}`} className="perime">
                  Valable jusqu'au
                  <input id={`x-${p.id}`} type="date" value={fin} onChange={(e) => setD((x) => ({ ...x, expire: { ...x.expire, [p.id]: e.target.value } }))} />
                  {fin && fin < jour ? <small>Il n'est plus valable&nbsp;: refais-le avant de déposer.</small> : null}
                </label>
              ) : null}
              {ouvert === p.id ? (
                <div className="better vr">
                  {p.id === "cv" ? (
                    <Remarques liste={verifierCv(cvAVerifier(d.profil))} />
                  ) : (
                    <>
                      <label htmlFor="v-lettre">
                        Ton texte
                        <small>Il est lu par la page, il n'est envoyé nulle part.</small>
                        <textarea
                          id="v-lettre"
                          style={{ minHeight: 170 }}
                          value={c.texte}
                          onChange={(e) => {
                            changer(c.id, { texte: e.target.value });
                            setRemarques(null);
                          }}
                        />
                      </label>
                      <button type="button" className="btn s haut" onClick={() => setRemarques(verifierLettre(c.texte, { formation: c.nom, etablissement: c.etablissement }))}>
                        Vérifier mon texte
                      </button>
                      {remarques ? <Remarques liste={remarques} /> : null}
                    </>
                  )}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      <p className="small haut">La liste de l'école passe avant la nôtre. Le contrôle regarde la forme du CV et du texte&nbsp;: longueur, noms, dates, chiffres. Il ne dit pas si un document est authentique.</p>
    </div>
  );
}

function Depot({ d, c, changer, pieces }: Pick<Props, "d" | "changer"> & { c: Candidature; pieces: Piece[] }) {
  const reste = pieces.filter((p) => d.pieces[p.cle] !== "prete");
  const depose = !!c.deposeLe;
  return (
    <>
      <Faits c={c} />
      <div className="grp">
        <h2>Les étapes, {c.pays === "Canada" ? "au Canada" : `en ${c.pays}`}</h2>
        <ol className="path" style={{ marginTop: 0 }}>
          {ENVOI[c.pays].map(([t, x], i) => (
            <li key={t}>
              <i>{i + 1}</i>
              <div>
                <b>{t}</b>
                <span>{x}</span>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div className="grp">
        {depose ? (
          <>
            <h2>Déposée le {dateLongue(c.deposeLe)}</h2>
            <p>Garde le numéro ou l'e-mail de confirmation. Quand l'école répond, note-le dans «&nbsp;Réponse&nbsp;».</p>
            <button type="button" className="btn s line haut" onClick={() => changer(c.id, { deposeLe: "", statut: "prepare" })}>
              Je ne l'ai pas encore déposée
            </button>
          </>
        ) : (
          <>
            <h2>C'est envoyé&nbsp;?</h2>
            <p>{reste.length ? `Il te reste ${reste.length} pièce${reste.length > 1 ? "s" : ""} à préparer : ${reste.map((p) => minuscule(p.nom)).join(", ")}.` : "Toutes tes pièces sont prêtes. Relis une dernière fois avant d'envoyer."}</p>
            <button type="button" className="btn haut" onClick={() => changer(c.id, { deposeLe: dateDuJour(), statut: "envoyee" })}>
              Je l'ai déposée
            </button>
          </>
        )}
      </div>
    </>
  );
}

const REPONSES: [Statut, string][] = [
  ["envoyee", "J'attends la réponse"],
  ["admis", "Je suis admis"],
  ["refus", "C'est un refus"],
  ["silence", "Pas de réponse, le délai est passé"],
];
function Reponse({ c, changer }: Pick<Props, "changer"> & { c: Candidature }) {
  if (c.statut === "prepare")
    return (
      <div className="grp">
        <h2>Pas encore de réponse à noter</h2>
        <p>Quand ta candidature est partie, dis-le dans «&nbsp;Dépôt&nbsp;». Tu noteras ensuite ici ce que l'école répond.</p>
      </div>
    );
  return (
    <div className="grp">
      <h2>Qu'a répondu l'école&nbsp;?</h2>
      <div className="rep" role="group" aria-label="Réponse de l'école">
        {REPONSES.map(([k, t]) => (
          <button type="button" key={k} aria-pressed={c.statut === k} onClick={() => changer(c.id, { statut: k })}>
            {t}
          </button>
        ))}
      </div>
      {c.statut === "admis" ? (
        <div className="better haut">
          <b>Bravo&nbsp;! Voici la suite, sur les sites officiels</b>
          <ul>
            {ADMIS[c.pays].map(([t, u]) => (
              <li key={u}>
                <a href={u} target="_blank" rel="noopener noreferrer">
                  {t}
                </a>
              </li>
            ))}
          </ul>
          <p className="small haut">Suis la liste de pièces de ces sites, même si une autre circule. Pour un avis sur ton cas, adresse-toi au service officiel du pays.</p>
        </div>
      ) : null}
      {c.statut === "refus" || c.statut === "silence" ? (
        <div className="better haut">
          <b>Ton projet continue</b>
          <p>Cette candidature libère une place. Avec tes réponses, on te montre seulement ce qui est encore ouvert.{IA_OUVERTE ? ` Ton pack reste valable jusqu'au ${PACK.fin}, sans repayer.` : ""}</p>
          <Link className="btn s haut" to={`${CHEMINS.parcours}?etape=resultats`}>
            Voir ce qui reste ouvert
          </Link>
        </div>
      ) : null}
    </div>
  );
}
