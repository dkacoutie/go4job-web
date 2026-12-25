import { useState } from "react";
import { Link } from "react-router-dom";
import CopierBouton from "../CopierBouton";
import { telecharger } from "../dossierExport";
import { dateDuJour, dateLongue } from "../parcours/moteur.ts";
import { PAYS_ETUDE, type PaysEtude, type Reponses } from "../parcours/types.ts";
import { Champ, Pied } from "./champs.tsx";
import { CHEMINS, COMMENT, PACK } from "./contenu.ts";
import { ajouter, depuisSaisie, ficheDe, interditIa, placesPrises, type Candidature, type Dossier } from "./dossier.ts";
import { fiche, ficheImage, fichePdf, ficheTexte } from "./famille.ts";
import { enCours, minuscule, piecesDe, pretes } from "./pieces.ts";

const STATUT: Record<Candidature["statut"], string> = { prepare: "", envoyee: "Déposée", admis: "Admis", refus: "Refusée", silence: "Sans réponse" };

/** La prochaine chose a faire, dans l'ordre du dossier. */
function action(d: Dossier, c: Candidature): string {
  if (c.statut === "envoyee") return "attendre la réponse, et la noter ici";
  if (c.statut === "admis") return "suivre les étapes officielles, dans Envoi";
  if (!c.texte.trim()) return c.guidage ? "écrire ton texte toi-même" : "préparer ton texte";
  const reste = piecesDe(c, d.candidatures).filter((p) => d.pieces[p.cle] !== "prete");
  return reste.length ? `${minuscule(reste[0].nom)}, à réunir` : "déposer ta candidature";
}

export default function VueFormations({ d, setD, reponses, suite, retour }: { d: Dossier; setD: (f: (x: Dossier) => Dossier) => void; reponses: Reponses; suite: () => void; retour: () => void }) {
  const [saisie, setSaisie] = useState(false);
  const [famille, setFamille] = useState(false);
  const [pays, setPays] = useState<PaysEtude>("France");
  const [nom, setNom] = useState("");
  const [eta, setEta] = useState("");
  const jour = dateDuJour();
  const places = placesPrises(d);
  const plein = places >= PACK.candidatures;
  const actives = d.candidatures.filter(enCours);
  const closes = d.candidatures.filter((c) => !enCours(c));
  const seules = actives.filter((c) => c.guidage).length;
  const ligne = (c: Candidature) => {
    const f = ficheDe(c);
    const on = c.id === d.ouverte;
    const pieces = piecesDe(c, d.candidatures);
    const iso = f?.regles.date_limite_iso;
    return (
      <li key={c.id} className={on ? "on" : undefined}>
        <div>
          <h4>{c.nom}</h4>
          <p>
            {c.type === "bourse" ? "Bourse, " : ""}
            {c.etablissement}, {c.pays}
            {STATUT[c.statut] ? <b className="etat"> {STATUT[c.statut]}</b> : null}
          </p>
          {enCours(c) ? (
            <>
              {f && c.statut === "prepare" ? <p className="small">{iso ? (iso < jour ? "Date limite passée" : `À déposer avant le ${dateLongue(iso)}`) : f.date_limite.includes(" : ") ? f.date_limite : `Date limite : ${f.date_limite}`}</p> : null}
              {c.statut !== "admis" ? (
                <p className="small">
                  Pièces prêtes&nbsp;: {pretes(d, pieces)} sur {pieces.length}
                </p>
              ) : null}
              <p className="small">
                <b>À faire&nbsp;:</b> {action(d, c)}
              </p>
              {c.guidage ? <p className="small">Cette école veut un texte écrit sans IA. Tu l'écris, on contrôle la forme.</p> : null}
            </>
          ) : (
            <p className="small">Sa place est libre pour une autre candidature.</p>
          )}
        </div>
        <div className="acts">
          <button type="button" className={on ? "btn s" : "btn s line"} aria-pressed={on} onClick={() => setD((x) => ({ ...x, ouverte: c.id }))}>
            {on ? "Choisie" : "Choisir"}
          </button>
          <button
            type="button"
            className="lien"
            onClick={() =>
              setD((x) => {
                const l = x.candidatures.filter((k) => k.id !== c.id);
                return { ...x, candidatures: l, ouverte: x.ouverte === c.id ? (l[0]?.id ?? "") : x.ouverte };
              })
            }
          >
            Retirer
          </button>
        </div>
      </li>
    );
  };
  return (
    <>
      <h1>{actives.length ? "Tes choix" : "Où veux-tu postuler\u00a0?"}</h1>
      <p>{actives.length ? "Choisis la candidature que tu prépares maintenant. Les autres t'attendent." : "Réponds à quelques questions pour voir les formations et les bourses qui te correspondent. C'est gratuit."}</p>
      {actives.length ? (
        <p className="small haut">
          {places} place{places > 1 ? "s" : ""} prise{places > 1 ? "s" : ""} sur {PACK.candidatures}.{seules ? ` Pour ${seules} d'entre elles, l'école veut que tu écrives seul.` : ""}
        </p>
      ) : null}
      <ul className="forms" style={{ marginTop: 20 }}>
        {actives.map(ligne)}
        {closes.map(ligne)}
      </ul>
      {plein ? <p className="info">Tu as {PACK.candidatures} candidatures en cours, le maximum pour un dossier. Retires-en une pour en ajouter une autre.</p> : null}
      <div className="acts haut">
        <Link className={actives.length ? "btn s line" : "btn"} to={CHEMINS.parcours}>
          {actives.length ? "Revoir ma liste de formations" : "Trouver mes formations"}
        </Link>
        {actives.length ? (
          <button type="button" className="btn s line" aria-expanded={famille} onClick={() => setFamille(!famille)}>
            {famille ? "Fermer la fiche famille" : "Voir la fiche pour ma famille"}
          </button>
        ) : null}
      </div>
      {famille && actives.length ? <Famille d={d} reponses={reponses} /> : null}
      {saisie ? (
        <form
          className="card haut"
          onSubmit={(e) => {
            e.preventDefault();
            if (!nom.trim() || !eta.trim()) return;
            const n = depuisSaisie(pays, nom.trim(), eta.trim());
            setD((x) => ({ ...ajouter(x, [n]).dossier, ouverte: n.id }));
            setNom("");
            setEta("");
            setSaisie(false);
          }}
        >
          <label htmlFor="a-pays">
            Pays
            <select id="a-pays" className="champ-choix" value={pays} onChange={(e) => setPays(e.target.value as PaysEtude)}>
              {PAYS_ETUDE.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <p className="small">{COMMENT[pays]}</p>
          <Champ id="a-nom" label="Nom de la formation" valeur={nom} onChange={setNom} />
          <Champ id="a-eta" label="Établissement et ville" valeur={eta} onChange={setEta} />
          <p className="small">{interditIa({ id: "", etablissement: eta }) ? "Cette université veut un texte écrit sans IA. Tu l'écriras toi-même, on contrôlera la forme." : "Vérifie sur le site de l'école si elle accepte un texte préparé avec une IA."}</p>
          <div className="acts">
            <button className="btn s" disabled={!nom.trim() || !eta.trim()}>
              Ajouter
            </button>
            <button type="button" className="btn s line" onClick={() => setSaisie(false)}>
              Annuler
            </button>
          </div>
        </form>
      ) : plein ? null : (
        <button type="button" className="add" onClick={() => setSaisie(true)}>
          Ajouter une formation trouvée ailleurs
        </button>
      )}
      <Pied retour={retour} suite={actives.length ? suite : undefined} texte="Préparer cette candidature" />
    </>
  );
}

function Famille({ d, reponses }: { d: Dossier; reponses: Reponses }) {
  const [prenom, setPrenom] = useState("");
  const [etat, setEtat] = useState("");
  const l = fiche(prenom, d.candidatures, reponses);
  const titre = "Fiche famille CapCarrière";
  const faire = async (quoi: "image" | "pdf" | "partage") => {
    setEtat(quoi === "pdf" ? "Préparation du PDF…" : "Préparation de l'image…");
    try {
      const blob = quoi === "pdf" ? await fichePdf(l, titre) : await ficheImage(l);
      const nom = `fiche-famille.${quoi === "pdf" ? "pdf" : "png"}`;
      if (quoi === "partage") {
        const fichier = new File([blob], nom, { type: blob.type });
        if (navigator.canShare?.({ files: [fichier] })) {
          await navigator.share({ files: [fichier], title: titre });
          return setEtat("");
        }
      }
      telecharger(blob, nom);
      setEtat(quoi === "partage" ? "Ton navigateur ne partage pas les images. Elle est téléchargée, tu peux l'envoyer depuis ta galerie." : "C'est téléchargé.");
    } catch (e) {
      if ((e as Error).name === "AbortError") return setEtat("");
      setEtat("La fiche n'a pas pu être faite sur cet appareil. Le bouton « Copier le texte » marche toujours.");
    }
  };
  return (
    <section className="card haut famille" aria-label="Fiche pour la famille">
      <Champ id="f-prenom" label="Ton prénom sur la fiche" aide="Facultatif. Ton nom et tes coordonnées n'y figurent pas." valeur={prenom} onChange={setPrenom} auto="given-name" />
      <div className="acts">
        <button type="button" className="btn s" onClick={() => void faire("partage")}>
          Partager l'image
        </button>
        <button type="button" className="btn s line" onClick={() => void faire("pdf")}>
          Télécharger en PDF
        </button>
        <CopierBouton className="btn s line" texte={ficheTexte(l)}>
          Copier le texte
        </CopierBouton>
      </div>
      {etat ? (
        <p className="small" role="status">
          {etat}
        </p>
      ) : null}
      <div className="papier">
        {l.map((b, i) =>
          b.t === "ligne" ? (
            <div key={i} className={b.fort ? "li fort" : "li"}>
              <p>
                <b>{b.a}</b>
                {b.b ? <span>{b.b}</span> : null}
              </p>
              {b.petit ? <p className="small">{b.petit}</p> : null}
              {b.url ? (
                <p className="small">
                  <a href={b.url} target="_blank" rel="noopener noreferrer">
                    Lire la page officielle
                  </a>
                </p>
              ) : null}
            </div>
          ) : b.t === "titre" ? (
            <h3 key={i}>{b.x}</h3>
          ) : b.t === "partie" ? (
            <h4 key={i}>{b.x}</h4>
          ) : b.t === "nom" ? (
            <h5 key={i}>{b.x}</h5>
          ) : (
            <p key={i} className={b.t === "petit" ? "small" : undefined}>
              {b.x}
            </p>
          ),
        )}
      </div>
    </section>
  );
}
