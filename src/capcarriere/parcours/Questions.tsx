import { useState, type ReactElement } from "react";
import { moyennesDuTexte, type NoteLue } from "./bulletin.ts";
import { comprendre, enCoursDeFrappe } from "./comprendre.ts";
import { DOMAINE, DOMAINES, listeDomaines, nomDomaine, voisinsDe } from "./domaines.ts";
import { ANNEES } from "./ecrans.ts";
import { precisionsUtiles } from "./etapes.ts";
import { acquis, bilan, conseilEntree } from "./moteur.ts";
import { ChampFiliere, ChampPays, Choix, DomainesCompris, Groupe } from "./ui.tsx";
import { PAYS_ETUDE, type EchelleNote, type EtapeId, type Etat, type Niveau, type PaysEtude, type Reponses } from "./types.ts";

type Props = { r: Reponses; jour: string; suite: (patch: Partial<Reponses>) => void };
const compte = (n: number) => (n ? `${n} formation${n > 1 ? "s" : ""}` : "Aucune formation dans notre sélection");

// ---------------------------------------------------------------- 1. pays

function QPays({ r, suite, jour }: Props) {
  const [l, setL] = useState<PaysEtude[]>(r.pays ?? []);
  return (
    <>
      <div className="ccp-choixListe">
        {PAYS_ETUDE.map((p) => (
          <Choix key={p} titre={p} note={compte(bilan({ ...r, pays: [p] }, jour).formations.length)} actif={l.includes(p)} onClick={() => setL(l.includes(p) ? l.filter((x) => x !== p) : [...l, p])} />
        ))}
        <Choix titre="Je ne sais pas encore" note="On compare les trois" actif={false} onClick={() => suite({ pays: [] })} />
      </div>
      <div className="ccp-actions">
        <button type="button" className="cc-btn" disabled={!l.length} onClick={() => suite({ pays: l })}>
          Continuer
        </button>
        <p className="ccp-aide">Tu peux en choisir plusieurs. C'est gratuit, sans compte, et tes réponses restent sur cet appareil.</p>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- 2. etudes

const VALIDEE: [Etat, string][] = [
  ["reussie", "Oui, j'ai mes résultats"],
  ["encours", "Elle est en cours"],
  ["arretee", "Non, ou en partie"],
];

function QEtudes({ r, suite }: Props) {
  const [texte, setTexte] = useState(r.etudes ?? "");
  const [liste, setListe] = useState(false);
  const [garde, setGarde] = useState(!!r.etudes);
  // Ce que le candidat a corrige lui-meme ne change plus pendant la frappe.
  const [domaines, setDomaines] = useState<string[] | undefined>(r.domaines);
  const [niveau, setNiveau] = useState<Niveau | undefined>(r.niveau);
  const [etat, setEtat] = useState<Etat | undefined>(r.etat);
  const c = comprendre(texte);
  const d = domaines ?? c.proposes;
  const n = niveau ?? c.niveau;
  const e = etat ?? c.etat;
  const ecrit = texte.trim().length > 2 && (garde || !enCoursDeFrappe(texte));
  const annee = n !== undefined && n !== "lycee" && n !== "bac";
  const complet = n !== undefined && (!annee || e !== undefined);
  return (
    <>
      <ChampFiliere
        label="Écris-le avec tes mots"
        exemple="Licence 2 de management de projets durables"
        valeur={texte}
        onGarder={() => setGarde(true)}
        onTexte={(t) => {
          setTexte(t);
          setGarde(false);
          setDomaines(undefined);
          setNiveau(undefined);
          setEtat(undefined);
        }}
      />
      {ecrit || liste ? (
        <div className="ccp-compris">
          <p className="ccp-compris__titre" aria-live="polite">
            {!ecrit
              ? "Choisis le domaine le plus proche"
              : c.domaines.length
                ? `J'ai compris\u00a0: ${listeDomaines(d).toLowerCase() || "aucun domaine choisi"}`
                : "Je ne reconnais pas encore cette filière. Je garde tes mots, choisis le domaine le plus proche."}
          </p>
          <DomainesCompris key={c.domaines.length ? "compris" : "liste"} texte={texte} valeur={d} onChange={setDomaines} />
          <Groupe titre="Quelle année ?" aide={c.niveau && !niveau ? "D'après ce que tu as écrit. Corrige si besoin." : undefined}>
            {ANNEES.map(([id, nom]) => (
              <Choix key={id} petit titre={nom} actif={n === id} onClick={() => setNiveau(id)} />
            ))}
          </Groupe>
          {annee ? (
            <Groupe titre="Cette année est-elle validée ?">
              {VALIDEE.map(([id, nom]) => (
                <Choix key={id} petit titre={nom} actif={e === id} onClick={() => setEtat(id)} />
              ))}
            </Groupe>
          ) : null}
        </div>
      ) : texte ? null : (
        <button type="button" className="ccp-lien" onClick={() => setListe(true)}>
          Je préfère choisir dans une liste
        </button>
      )}
      {ecrit || liste ? (
        <div className="ccp-actions">
          <button type="button" className="cc-btn" disabled={!complet} onClick={() => suite({ etudes: texte.trim() || undefined, domaines: d.length ? d : undefined, niveau: n, etat: annee ? e : undefined })}>
            C'est bien ça
          </button>
          {complet ? null : <p className="ccp-aide">{n === undefined ? "Il manque ton année." : "Il manque : validée ou pas ?"}</p>}
        </div>
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------- 3. ce qu'il vise

function QCible({ r, suite, jour }: Props) {
  const [autre, setAutre] = useState(false);
  const [texte, setTexte] = useState(r.cibleTexte ?? "");
  const [garde, setGarde] = useState(!!r.cibleTexte);
  const [choix, setChoix] = useState<string[] | undefined>(texte && Array.isArray(r.cible) ? r.cible : undefined);
  const nb = (cible: string[]) => bilan({ ...r, cible, entree: r.entree ?? "tout" }, jour).formations.length;
  const actif = (l: string[]) => Array.isArray(r.cible) && r.cible.join() === l.join();
  const proches = (r.domaines ? voisinsDe(r.domaines) : DOMAINES.map((d) => d.id)).map((d) => ({ d, n: nb([d]) })).filter((x) => x.n > 0);
  proches.sort((a, b) => b.n - a.n);
  const d = choix ?? comprendre(texte).proposes;
  if (autre)
    return (
      <>
        <ChampFiliere label="Écris ce qui te plaît, même un métier" exemple="Aider des entreprises à protéger l'environnement" valeur={texte} onGarder={() => setGarde(true)} onTexte={(t) => { setTexte(t); setGarde(false); setChoix(undefined); }} />
        {texte.trim().length > 2 && (garde || !enCoursDeFrappe(texte)) ? (
          <div className="ccp-compris">
            <p className="ccp-compris__titre" aria-live="polite">{d.length ? `J'ai compris\u00a0: ${listeDomaines(d)}, ${compte(nb(d)).toLowerCase()}` : "Je ne reconnais pas encore ce projet. Choisis le domaine le plus proche."}</p>
            <DomainesCompris key={d.length ? "compris" : "liste"} texte={texte} valeur={d} onChange={setChoix} />
          </div>
        ) : null}
        <div className="ccp-actions">
          <button type="button" className="cc-btn" disabled={!d.length} onClick={() => suite({ cible: d, cibleTexte: texte.trim() })}>
            C'est bien ça
          </button>
          <button type="button" className="ccp-lien" onClick={() => setAutre(false)}>
            Revenir aux choix
          </button>
        </div>
      </>
    );
  return (
    <div className="ccp-choixListe">
      {r.domaines ? <Choix titre={`Continuer en ${listeDomaines(r.domaines)}`} note={compte(nb(r.domaines))} actif={actif(r.domaines)} onClick={() => suite({ cible: r.domaines, cibleTexte: undefined })} /> : null}
      {proches.slice(0, r.domaines ? 4 : 10).map(({ d: x, n }) => (
        <Choix key={x} titre={nomDomaine(x)} note={compte(n)} actif={actif([x])} onClick={() => suite({ cible: [x], cibleTexte: undefined })} />
      ))}
      <Choix titre="Autre chose, je l'écris" note="Un domaine ou un métier" actif={false} onClick={() => setAutre(true)} />
      <Choix titre="J'hésite encore" note={r.domaines ? "On part de tes études, avec les pistes proches" : "On garde tout"} actif={r.cible === "ouvert"} onClick={() => suite({ cible: "ouvert", cibleTexte: undefined })} />
    </div>
  );
}

// ---------------------------------------------------------------- 4. entree

const ENTREE: Record<string, string> = {
  L1: "une 1re année de licence", L2: "une 2e année de licence", L3: "une 3e année de licence", M1: "une 1re année de master", M2: "une 2e année de master",
  "mastère ou 2e master": "un deuxième master",
  "baccalauréat, 1re année, avec des cours reconnus": "un baccalauréat, le diplôme d'université en 3 ou 4 ans, avec des cours reconnus",
  "baccalauréat, avec des cours reconnus": "un baccalauréat, le diplôme d'université en 3 ou 4 ans, avec des cours reconnus",
  maîtrise: "une maîtrise, l'équivalent du master", master: "un master", "bachelier, avec des crédits reconnus": "un bachelier, l'équivalent de la licence, avec des crédits reconnus",
};

function QEntree({ r, suite, jour }: Props) {
  const a = acquis(r) ?? 0;
  const nb = (entree: Reponses["entree"]) => bilan({ ...r, entree }, jour).formations.length;
  const pays = r.pays?.length ? r.pays : PAYS_ETUDE;
  const regles = pays.map((p) => ({ p, c: conseilEntree(p === "Canada" ? "Canada_Quebec" : p, r) })).filter((x) => x.c);
  const o: [Reponses["entree"], string, string][] =
    a >= 3
      ? [
          ["suite", "Continuer en master", compte(nb("suite"))],
          ["reprise", "Changer de voie", `Reprendre une licence, ${compte(nb("reprise")).toLowerCase()}`],
          ["tout", "Montre-moi les deux", compte(nb("tout"))],
        ]
      : [
          ["suite", "Passer dans l'année suivante", compte(nb("suite"))],
          ["reprise", "Reprendre un programme au début", `Tes cours réussis peuvent être reconnus, ${compte(nb("reprise")).toLowerCase()}`],
          ["tout", "Montre-moi les deux", compte(nb("tout"))],
        ];
  return (
    <>
      <div className="ccp-choixListe">
        {o.map(([id, t, n]) => (
          <Choix key={id} titre={t} note={n} actif={r.entree === id} onClick={() => suite({ entree: id })} />
        ))}
      </div>
      <div className="ccp-regles">
        <p className="ccp-groupe__titre">Ce qu'on peut demander, pays par pays</p>
        <ul>
          {regles.map(({ p, c }) => (
            <li key={p}>
              <b>{p}</b>
              <span>
                Le plus probable : {ENTREE[c!.entree] ?? c!.entree}. {c!.message}
              </span>
            </li>
          ))}
        </ul>
        <p className="ccp-aide">L'école décide après lecture de ton relevé. Une année reprise ajoute environ un an de budget.</p>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- 5. nationalite

function QNationalite({ r, suite }: Props) {
  const [nat, setNat] = useState(r.nationalite);
  const [ailleurs, setAilleurs] = useState(!!r.residence && r.residence !== r.nationalite);
  const [res, setRes] = useState(r.residence);
  return (
    <>
      <div className="ccp-carte">
        <ChampPays label="Pays de ta nationalité" valeur={nat} onChange={setNat} />
        <label className="ccp-case">
          <input type="checkbox" checked={ailleurs} onChange={(e) => { setAilleurs((e.target as HTMLInputElement).checked); setRes(undefined); }} />
          <span>J'habite dans un autre pays</span>
        </label>
        {ailleurs ? <ChampPays label="Pays où tu habites" valeur={res} onChange={setRes} /> : null}
      </div>
      <div className="ccp-actions">
        <button type="button" className="cc-btn" disabled={!nat || (ailleurs && !res)} onClick={() => suite({ nationalite: nat, residence: ailleurs ? res : undefined })}>
          Continuer
        </button>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- 6. moyenne

const ECHELLES: Record<EchelleNote, { nom: string; max: number; pas: number; depart: number }> = {
  "20": { nom: "Sur 20", max: 20, pas: 0.1, depart: 12 },
  "100": { nom: "Sur 100", max: 100, pas: 1, depart: 65 },
  "4": { nom: "GPA sur 4", max: 4, pas: 0.1, depart: 2.8 },
};

function QMoyenne({ r, suite, jour }: Props) {
  const [ech, setEch] = useState<EchelleNote>(r.moyenne?.echelle ?? "20");
  const [v, setV] = useState(String(r.moyenne?.valeur ?? ECHELLES[ech].depart).replace(".", ","));
  const vise = Array.isArray(r.cible) ? r.cible[0] : r.domaines?.[0];
  const noms = (vise && DOMAINE[vise]?.matieres) || ["Ta matière principale", "Une autre matière"];
  const [mat, setMat] = useState(r.matieres ?? null);
  const [lecture, setLecture] = useState("");
  const [lues, setLues] = useState<NoteLue[]>([]);
  const e = ECHELLES[ech];
  const prendre = (x: NoteLue) => {
    setEch(x.echelle);
    setV(String(x.valeur).replace(".", ","));
  };
  const lire = async (f: File | undefined) => {
    if (!f) return;
    setLues([]);
    setLecture("Lecture sur ton appareil…");
    try {
      const { extractTextFromFile } = await import("../../lib/extractFileText");
      const texte = (await extractTextFromFile(f)).trim();
      const l = moyennesDuTexte(texte);
      setLues(l);
      if (l.length === 1) prendre(l[0]);
      setLecture(l.length === 1 ? "Moyenne trouvée. Vérifie qu'elle est juste." : l.length ? "Plusieurs moyennes trouvées. Touche la bonne." : texte.length < 40 ? "Ce fichier est une image, je ne peux pas la lire. Écris ta moyenne au-dessus." : "Je n'ai pas trouvé de moyenne dans ce fichier. Écris-la au-dessus.");
    } catch {
      setLecture("Ce fichier n'a pas pu être lu. Écris ta moyenne au-dessus.");
    }
  };
  const n = Number(v.replace(",", "."));
  const juste = v.trim() !== "" && Number.isFinite(n) && n >= 0 && n <= e.max;
  const seuils = bilan({ ...r, moyenne: undefined }, jour).formations.filter((x) => x.fiche.regles.note_minimale_publiee).length;
  return (
    <>
      <div className="ccp-carte">
        <div className="ccp-segment" role="group" aria-label="Ton système de notes">
          {(Object.keys(ECHELLES) as EchelleNote[]).sort((a, b) => ["20", "100", "4"].indexOf(a) - ["20", "100", "4"].indexOf(b)).map((k) => (
            <button type="button" key={k} aria-pressed={k === ech} onClick={() => { setEch(k); setV(String(ECHELLES[k].depart).replace(".", ",")); }}>
              {ECHELLES[k].nom}
            </button>
          ))}
        </div>
        <div className="ccp-note">
          <label htmlFor="ccp-moyenne">Moyenne de ta dernière année</label>
          <span>
            <input id="ccp-moyenne" type="text" inputMode="decimal" value={v} aria-invalid={!juste} onChange={(x) => setV((x.target as HTMLInputElement).value)} /> / {e.max}
          </span>
        </div>
        <input type="range" aria-label="Moyenne, réglage rapide" min={0} max={e.max} step={e.pas} value={juste ? n : e.depart} onChange={(x) => setV((x.target as HTMLInputElement).value.replace(".", ","))} />
        {juste ? null : <p className="ccp-erreur">Écris une note entre 0 et {e.max}.</p>}
        <div className="ccp-bulletin">
          <span className="ccp-lien ccp-fichier">
            Lire mon bulletin en PDF
            <input type="file" accept=".pdf,application/pdf" aria-label="Lire mon bulletin en PDF" onChange={(x) => { void lire(x.target.files?.[0]); x.target.value = ""; }} />
          </span>
          <p className="ccp-aide" role="status">{lecture || "Il est lu sur ton appareil et n'est envoyé nulle part. Les photos ne sont pas lues."}</p>
          {lues.map((x) => (
            <button type="button" key={`${x.valeur}/${x.echelle}`} aria-pressed={ech === x.echelle && n === x.valeur} onClick={() => prendre(x)}>
              <b>{String(x.valeur).replace(".", ",")} / {ECHELLES[x.echelle].max}</b>
              <span>«&nbsp;{x.ligne}&nbsp;»</span>
            </button>
          ))}
        </div>
        {mat ? (
          <div className="ccp-matieres">
            {mat.map((m, i) => (
              <div key={i}>
                <input type="text" aria-label={`Matière ${i + 1}`} value={m.nom} maxLength={60} onChange={(x) => setMat(mat.map((y, k) => (k === i ? { ...y, nom: (x.target as HTMLInputElement).value } : y)))} />
                <input type="text" inputMode="decimal" aria-label={`Note en ${m.nom || "cette matière"}`} placeholder={`/ ${e.max}`} value={m.note} maxLength={5} onChange={(x) => setMat(mat.map((y, k) => (k === i ? { ...y, note: (x.target as HTMLInputElement).value } : y)))} />
              </div>
            ))}
            <p className="ccp-aide">Ces notes nourrissent ton CV et ta lettre. Elles ne changent pas la liste.</p>
          </div>
        ) : (
          <button type="button" className="ccp-lien" onClick={() => setMat(noms.map((nom) => ({ nom, note: "" })))}>
            Ajouter mes notes dans deux matières
          </button>
        )}
      </div>
      <div className="ccp-actions">
        <button type="button" className="cc-btn" disabled={!juste} onClick={() => suite({ moyenne: { valeur: n, echelle: ech }, matieres: mat?.filter((m) => m.nom.trim() && m.note.trim()) })}>
          Continuer
        </button>
        <p className="ccp-aide">{seuils ? `Dans ta liste, ${seuils} formation${seuils > 1 ? "s publient" : " publie"} une moyenne minimale.` : "Aucune formation de ta liste ne publie de moyenne minimale."}</p>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- 7. langues

function QLangues({ r, suite, jour }: Props) {
  const [fr, setFr] = useState(r.francais);
  const [en, setEn] = useState(r.anglais);
  const b = bilan({ ...r, anglais: undefined }, jour);
  const anglais = [...b.formations, ...b.voisines, ...b.bourses].some((x) => x.fiche.regles.anglais || /anglais/.test(x.fiche.langue));
  return (
    <>
      <div className="ccp-carte">
        <Groupe titre="Français">
          {([["etudes", "J'étudie en français"], ["A2", "A2, débutant"], ["B1", "B1, moyen"], ["B2", "B2, bon"], ["C1", "C1, très bon"]] as const).map(([id, nom]) => (
            <Choix key={id} petit titre={nom} actif={fr === id} onClick={() => setFr(id)} />
          ))}
        </Groupe>
        {anglais ? (
          <Groupe titre="Anglais">
            {([["aucun", "Presque pas"], ["A2", "A2, débutant"], ["B1", "B1, moyen"], ["B2", "B2, bon"], ["C1", "C1, très bon"]] as const).map(([id, nom]) => (
              <Choix key={id} petit titre={nom} actif={en === id} onClick={() => setEn(id)} />
            ))}
          </Groupe>
        ) : null}
      </div>
      <div className="ccp-actions">
        <button type="button" className="cc-btn" disabled={!fr && !en} onClick={() => suite({ francais: fr, anglais: en })}>
          Continuer
        </button>
        <p className="ccp-aide">Une estimation suffit. Un niveau trop juste ne retire rien, il dit quoi préparer.</p>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- 8. rentree et budget

function QProjet({ r, suite, jour }: Props) {
  const [ren, setRen] = useState(r.rentree);
  const [bud, setBud] = useState(r.budget);
  const nb = (x: "2027" | "2028") => bilan({ ...r, rentree: x }, jour).formations.length;
  return (
    <>
      <div className="ccp-carte">
        <Groupe titre="Pour quelle rentrée ?">
          <Choix petit titre="Septembre 2027" note={compte(nb("2027"))} actif={ren === "2027"} onClick={() => setRen("2027")} />
          <Choix petit titre="2028 ou plus tard" note="Tu as le temps de préparer" actif={ren === "2028"} onClick={() => setRen("2028")} />
        </Groupe>
        <Groupe titre="Et pour payer ?">
          {([["bourse", "Il me faut une bourse"], ["partie", "Une partie, avec une aide"], ["finance", "Ma famille ou moi pouvons financer"], ["nsp", "Je préfère ne pas dire"]] as const).map(([id, nom]) => (
            <Choix key={id} petit titre={nom} actif={bud === id} onClick={() => setBud(id)} />
          ))}
        </Groupe>
      </div>
      <div className="ccp-actions">
        <button type="button" className="cc-btn" disabled={!ren && !bud} onClick={() => suite({ rentree: ren, budget: bud })}>
          Voir ma liste
        </button>
        <p className="ccp-aide">Avec une bourse à trouver, les formations les moins chères passent devant.</p>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- 9. precisions

function QPrecisions({ r, suite, jour }: Props) {
  const p = precisionsUtiles(r, jour);
  const [eq, setEq] = useState(r.equivalence);
  const [age, setAge] = useState(r.age);
  // Tranches tirees des limites publiees : 30 et 36 donnent trois boutons.
  const tranches = p.ages.map((a, i) => ({ nom: i ? `${p.ages[i - 1]} à ${a - 1} ans` : `Moins de ${a} ans`, v: a - 1 }));
  if (p.ages.length) tranches.push({ nom: `${p.ages[p.ages.length - 1]} ans ou plus`, v: p.ages[p.ages.length - 1] });
  return (
    <>
      <div className="ccp-carte">
        {p.equivalence ? (
          <Groupe titre="As-tu déjà l'équivalence belge de ton bac ?" aide="C'est un papier officiel qui compare ton bac au diplôme belge. Une licence en Belgique la demande avant le dépôt du dossier.">
            <Choix petit titre="Oui" actif={eq === true} onClick={() => setEq(true)} />
            <Choix petit titre="Pas encore" actif={eq === false} onClick={() => setEq(false)} />
          </Groupe>
        ) : null}
        {tranches.length ? (
          <Groupe titre="Quel âge as-tu ?" aide="Une bourse au moins a une limite d'âge.">
            {tranches.map((t) => (
              <Choix key={t.v} petit titre={t.nom} actif={age === t.v} onClick={() => setAge(t.v)} />
            ))}
          </Groupe>
        ) : null}
      </div>
      <div className="ccp-actions">
        <button type="button" className="cc-btn" disabled={eq === undefined && age === undefined} onClick={() => suite({ equivalence: eq, age })}>
          Voir ma liste
        </button>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- choix de l'ecran

const VUES: Record<EtapeId, (p: Props) => ReactElement> = {
  pays: QPays,
  etudes: QEtudes,
  cible: QCible,
  entree: QEntree,
  nationalite: QNationalite,
  moyenne: QMoyenne,
  langues: QLangues,
  projet: QProjet,
  precisions: QPrecisions,
};

export default function Question({ etape, ...p }: Props & { etape: EtapeId }) {
  const Vue = VUES[etape];
  return <Vue {...p} />;
}
