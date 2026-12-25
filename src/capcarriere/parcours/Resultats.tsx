import { useState, type ReactNode } from "react";
import { FICHES, NIVEAU_ENTREE, SELECTION } from "./donnees.ts";
import { listeDomaines } from "./domaines.ts";
import { bilan, boursesDirectes, boursesLiees, dateLongue, domainesVises, enPays, estPreparatoire, nomPays, obstacle, pistes, type Bilan } from "./moteur.ts";
import { resume } from "./ecrans.ts";
import { Coche } from "./ui.tsx";
import { IA_OUVERTE } from "../nouveau/ouverture.ts";
import { PAYS_ETUDE, type Avis, type EtapeId, type Fiche as FicheEtude, type PaysEtude, type Reponses } from "./types.ts";

type Props = {
  r: Reponses;
  jour: string;
  choix: string[];
  basculer: (id: string) => void;
  aller: (e: EtapeId) => void;
  changer: (patch: Partial<Reponses>) => void;
  recommencer: () => void;
  ouvrir: () => void;
  liens: boolean;
  exclues?: string[];
};

const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`;

function quand(a: Avis, r: Reponses): { texte: string; presse: boolean } {
  if (r.rentree === "2028") return { texte: "Date 2028 à venir", presse: false };
  const l = a.limite;
  if (!l || a.jours === null) return { texte: "Date à confirmer", presse: false };
  if (!l.sure) return { texte: `Repère\u00a0: ${dateLongue(l.iso)}, date à confirmer`, presse: false };
  return { texte: `Avant le ${dateLongue(l.iso)}${l.campusFrance ? ", sur Campus France" : ""}${a.jours <= 45 ? `, dans ${pluriel(a.jours, "jour", "jours")}` : ""}`, presse: a.jours <= 30 };
}

const sansPoint = (t: string) => t.replace(/[.\s]+$/, "");

/** « 1) Créer un compte. 2) Joindre... » devient une liste. */
function etapesDepot(t: string): string[] {
  const l = t.split(/(?:^|\s)\d{1,2}[).]\s+/).map((x) => x.trim()).filter(Boolean);
  return l.length ? l : [t];
}

function question(a: Avis, r: Reponses): string {
  return NIVEAU_ENTREE.question_a_copier
    .replace("{annee} en {filiere}", r.etudes ?? (r.domaines ? `mes études en ${listeDomaines(r.domaines)}` : "[ton année et ta filière]"))
    .replace("{etablissement}", "[ton école]")
    .replace("{pays}", r.residence || r.nationalite ? nomPays((r.residence ?? r.nationalite)!) : "[ton pays]")
    .replace("{formation}", a.fiche.nom);
}

function Copier({ texte }: { texte: string }) {
  const [fait, setFait] = useState(false);
  const [montre, setMontre] = useState(false);
  return (
    <>
      <button
        type="button"
        className="ccp-lien"
        onClick={() => {
          setMontre(true);
          navigator.clipboard?.writeText(texte).then(() => setFait(true), () => setFait(false));
        }}
      >
        {fait ? "Question copiée" : "Copier la question à poser à l'école"}
      </button>
      {montre ? <p className="ccp-citation">{texte}</p> : null}
    </>
  );
}

/** Ce qu'il faut savoir avant de compter sur la bourse d'une ecole. */
function condition(b: Avis, formation: FicheEtude): string {
  if (estPreparatoire(formation)) return "À vérifier : elle ne couvre peut-être pas une année préparatoire.";
  const points = b.fiche.regles.points_a_dire;
  if (points.length) return `Condition\u00a0: ${points.map((t, i) => (i ? t.charAt(0).toUpperCase() + t.slice(1) : t)).join(". ")}.`;
  return b.aVerifier.length ? `À vérifier\u00a0: ${b.aVerifier[0].charAt(0).toLowerCase()}${b.aVerifier[0].slice(1)}.` : "";
}

/** La raison qui revient le plus, dite une fois pour toute la liste. */
function raisonFrequente(avis: Avis[]): string {
  const n = new Map<string, number>();
  for (const a of avis) for (const t of a.aVerifier) n.set(t, (n.get(t) ?? 0) + 1);
  const t = [...n].sort((x, y) => y[1] - x[1])[0];
  return t && t[1] >= 3 ? ` La plus fréquente, pour ${t[1]} formations\u00a0: ${t[0].replace(/^Date/, "date")}.` : "";
}

function Fiche({ a, r, bourses, choix, basculer, liens }: { a: Avis; r: Reponses; bourses?: Avis[]; choix: string[]; basculer: (id: string) => void; liens: boolean }) {
  const f = a.fiche;
  const pris = choix.includes(f.id);
  const d = quand(a, r);
  const n = a.aVerifier.length;
  // Peu de places : le nombre vient de la page de l'ecole.
  const places = f.regles.conseils.map((t) => /^(\d+) places?(?: sur \d+| par cohorte)?/.exec(t)).find((m) => m && Number(m[1]) <= 30);
  const serre = places?.[0];
  return (
    <li className={pris ? "ccp-fiche est-prise" : "ccp-fiche"}>
      <p className="ccp-etiquettes">
        <span className={a.voisin ? "est-voisine" : n ? "est-averifier" : "est-bonne"}>{a.voisin ? "Piste proche" : n ? `${pluriel(n, "point", "points")} à vérifier` : "Correspond à ton profil"}</span>
        {serre ? <span className="est-haute">{serre}</span> : f.selectivite === "ambitieuse" ? <span className="est-haute">Très demandée</span> : null}
      </p>
      <h3>{f.nom}</h3>
      <p className="ccp-lieu">
        {f.etablissement}
        {/non trouvé/.test(f.ville) ? "" : `, ${f.ville.replace(/ \(.*/, "")}`}, {f.pays}
      </p>
      <dl className="ccp-faits">
        <div>
          <dt>{f.type === "bourse" ? "Montant" : "Études"}</dt>
          <dd>{a.prix.texte}</dd>
        </div>
        <div className={d.presse ? "est-presse" : undefined}>
          <dt>Dossier</dt>
          <dd>{d.texte}</dd>
        </div>
      </dl>
      <ul className="ccp-raisons">
        {a.raisons.slice(0, 3).map((t) => (
          <li key={t}>
            <Coche />
            <span>{t}</span>
          </li>
        ))}
        {a.aVerifier.slice(0, 2).map((t) => (
          <li key={t} className="est-question">
            <i aria-hidden="true">?</i>
            <span>{t}</span>
          </li>
        ))}
      </ul>
      <details>
        <summary>Tout voir</summary>
        {n > 2 ? <Bloc titre="À vérifier aussi">{a.aVerifier.slice(2).map((t) => <li key={t}>{t}</li>)}</Bloc> : null}
        {a.aPrevoir.length ? <Bloc titre="À prévoir">{a.aPrevoir.map((t) => <li key={t}>{t}</li>)}</Bloc> : null}
        {a.consignes.length ? <Bloc titre="Règles de l'école">{a.consignes.map((t) => <li key={t}>{t}</li>)}</Bloc> : null}
        {a.conseils.length ? <Bloc titre="Bon à savoir">{a.conseils.map((t) => <li key={t}>{t}</li>)}</Bloc> : null}
        <Bloc titre="Comment postuler">{etapesDepot(f.comment_postuler).map((t) => <li key={t}>{t}</li>)}</Bloc>
        <p className="ccp-aide">
          {f.type === "formation" ? `Durée\u00a0: ${sansPoint(f.duree)}. ` : ""}Coût relevé&nbsp;: {sansPoint(f.cout_scolarite)}. Date relevée&nbsp;: {sansPoint(f.date_limite)}. Lu le {dateLongue(f.verifie_le)} sur la page officielle.
        </p>
        {liens ? (
          <p>
            <a href={f.url} target="_blank" rel="noopener noreferrer">
              Ouvrir la page officielle
            </a>
          </p>
        ) : null}
        {f.type === "formation" ? <Copier texte={question(a, r)} /> : null}
      </details>
      {bourses?.length ? (
        <div className="ccp-liees">
          <p>Avec cette école, tu peux viser :</p>
          {bourses.map((b) => (
            <button type="button" key={b.fiche.id} aria-pressed={choix.includes(b.fiche.id)} onClick={() => basculer(b.fiche.id)}>
              <span>
                <b>{b.fiche.nom}</b>
                {b.prix.texte}
                {condition(b, f) ? <small>{condition(b, f)}</small> : null}
              </span>
              <em>{choix.includes(b.fiche.id) ? "Ajoutée" : "Ajouter"}</em>
            </button>
          ))}
        </div>
      ) : null}
      <button type="button" className={pris ? "cc-btn cc-btn--small" : "cc-btn cc-btn--ghost cc-btn--small"} aria-pressed={pris} onClick={() => basculer(f.id)}>
        {pris ? "Dans mon dossier" : "Ajouter à mon dossier"}
      </button>
    </li>
  );
}

function Bloc({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <div className="ccp-bloc">
      <h4>{titre}</h4>
      <ul>{children}</ul>
    </div>
  );
}

/** Cartes ajoutees a chaque appui : la page reste legere sur un telephone. */
const PAGE = 6;

function Liste({ titre, aide, avis, premier, b, ...p }: Omit<Props, "aller" | "changer" | "recommencer" | "ouvrir" | "jour"> & { titre: string; aide?: string; avis: Avis[]; premier: number; b: Bilan }) {
  const [vus, setVus] = useState(premier);
  const reste = avis.length - vus;
  if (!avis.length) return null;
  return (
    <section>
      <h2>{titre}</h2>
      {aide ? <p className="ccp-aide">{aide}</p> : null}
      <ul className="ccp-fiches">
        {avis.slice(0, vus).map((a) => (
          <Fiche key={a.fiche.id} a={a} bourses={a.fiche.type === "formation" ? boursesLiees(b, a.fiche) : undefined} {...p} />
        ))}
      </ul>
      {reste > 0 ? (
        <button type="button" className="ccp-plus" onClick={() => setVus(vus + PAGE)}>
          {reste === 1 ? "Voir la dernière" : reste <= PAGE ? `Voir les ${reste} autres` : `En voir ${PAGE} de plus, sur ${reste}`}
        </button>
      ) : null}
    </section>
  );
}

const OBSTACLE: Record<string, string> = {
  niveau: "La plupart demandent un diplôme plus avancé que le tien.",
  deja: "La plupart mènent à un niveau que tu as déjà.",
  entree: "L'entrée que tu as choisie en écarte la plupart.",
  domaine: "Notre sélection a encore peu de formations dans ce domaine.",
  nationalite: "La plupart ne prennent pas ta nationalité.",
  note: "La plupart demandent une moyenne plus haute.",
  equivalence: "Il manque l'équivalence de ton bac, demandée avant le dépôt.",
  age: "Une limite d'âge écarte la plupart.",
  date: "La plupart des dates limites sont passées pour 2027.",
};

function bilanCourt(b: Bilan): string {
  const c = b.formations.filter((a) => a.etat === "correspond").length;
  const v = b.formations.length - c;
  if (!c) return `${v > 1 ? "Elles ont" : "Elle a"} encore au moins un point à vérifier.`;
  return `${c} ${c > 1 ? "correspondent" : "correspond"} à ton profil${v ? `, ${v} ${v > 1 ? "restent" : "reste"} à vérifier` : ""}.`;
}

export default function Resultats(p: Props) {
  const { r, jour, choix, aller, changer, recommencer, ouvrir } = p;
  const b = bilan(r, jour, p.exclues?.length ? FICHES.filter((f) => !p.exclues!.includes(f.id)) : FICHES);
  const n = b.formations.length;
  const [pays, setPays] = useState<PaysEtude | null>(null);
  const parPays = PAYS_ETUDE.map((x) => [x, b.formations.filter((a) => a.fiche.pays === x).length] as const).filter(([, k]) => k);
  const filtre = n > 6 && parPays.length > 1 ? pays : null;
  const montrees = filtre ? b.formations.filter((a) => a.fiche.pays === filtre) : b.formations;
  const fermees = b.ecartees.filter((x) => x.blocages.length === 1 && x.limite?.campusFrance && x.blocages[0].code === "date");
  const bonnes = montrees.filter((a) => a.etat === "correspond");
  const ouvertes = montrees.filter((a) => a.etat === "verifier");
  const directes = boursesDirectes(b);
  const larges = n < 4 ? pistes(r, jour) : [];
  const o = n ? null : obstacle(b);
  const nf = choix.filter((id) => b.tous.some((x) => x.fiche.id === id && x.fiche.type === "formation")).length;
  const nb = choix.length - nf;
  const guidees = b.tous.filter((x) => choix.includes(x.fiche.id) && x.fiche.mode_du_pack === "guidage seul").length;
  const vises = domainesVises(r);
  const carte = { r, choix, basculer: p.basculer, liens: p.liens, b };
  // Les fiches ecartees de son domaine : les plus utiles a connaitre d'abord.
  const proches = b.ecartees.filter((x) => !x.blocages.some((k) => k.code === "pays" || k.code === "domaine")).slice(0, 8);
  return (
    <div className="ccp-resultats">
      <h1 tabIndex={-1}>{n ? `${pluriel(n, "formation", "formations")} à regarder pour toi` : b.voisines.length ? `Rien d'exact encore, mais ${pluriel(b.voisines.length, "piste proche", "pistes proches")}` : "Rien ne colle encore, voici comment avancer"}</h1>
      <p className="ccp-intro">{n ? `${bilanCourt(b)} Ajoute celles qui te plaisent, et ton dossier s'ouvre. Seule l'école décide de l'admission.` : `${o ? OBSTACLE[o.code] : ""} Change une réponse, ou élargis ta recherche.`}</p>
      <div className="ccp-reponses" role="group" aria-label="Modifier une réponse">
        {resume(r, jour).map((x) => (
          <button type="button" key={x.etape} onClick={() => aller(x.etape)}>
            {x.texte}
          </button>
        ))}
        <button type="button" className="ccp-lien" onClick={recommencer}>
          Recommencer
        </button>
      </div>
      <p className="ccp-aide">Touche une réponse pour la modifier, la liste se refait. Sélection relevée le {dateLongue(SELECTION.releve_le)} sur les pages officielles.</p>
      {larges.length ? (
        <div className="ccp-elargir">
          <h2>{n ? "Ta liste est courte. Tu peux l'élargir" : "Pour ouvrir ta liste"}</h2>
          {larges.map((x) => (
            <button type="button" key={x.id} onClick={() => changer(x.patch)}>
              <span>{x.texte}</span>
              <b>+{x.gain}</b>
            </button>
          ))}
        </div>
      ) : null}
      {fermees.length >= 2 ? (
        <div className="ccp-elargir">
          <h2>{`${fermees[0].blocages[0].texte}`}</h2>
          <button type="button" onClick={() => changer({ rentree: "2028" })}>
            <span>{`Préparer la rentrée 2028 pour ${fermees.length} formations en France`}</span>
          </button>
        </div>
      ) : null}
      {n > 6 && parPays.length > 1 ? (
        <div className="ccp-filtre" role="group" aria-label="Montrer un pays">
          <button type="button" aria-pressed={!filtre} onClick={() => setPays(null)}>{`Tout, ${n}`}</button>
          {parPays.map(([x, k]) => (
            <button type="button" key={x} aria-pressed={filtre === x} onClick={() => setPays(x)}>{`${x}, ${k}`}</button>
          ))}
        </div>
      ) : null}
      <Liste key={`c${filtre}`} titre="Correspond à ton profil" aide="Tu remplis les conditions publiées que nous pouvons comparer." avis={bonnes} premier={6} {...carte} />
      <Liste
        key={`v${filtre}`}
        titre="À vérifier avant de te lancer"
        aide={`Aucune condition lue ne t'écarte, mais il manque une information, écrite sur chaque carte.${raisonFrequente(ouvertes)}`}
        avis={ouvertes}
        premier={3}
        {...carte}
      />
      <Liste titre="Année préparatoire" aide="Un an de plus et un budget en plus, sans diplôme à la fin. Utile si l'école juge que ton niveau n'y est pas encore." avis={b.preparatoires} premier={3} {...carte} />
      <Liste titre="Pistes proches" aide={vises ? "Dans un domaine voisin, ou avec une troisième année à refaire." : undefined} avis={b.voisines} premier={3} {...carte} />
      {n || b.preparatoires.length || b.voisines.length ? <Liste titre="Bourses à demander toi-même" aide="Les bourses liées à une université sont affichées sous ses formations." avis={directes} premier={3} {...carte} /> : null}
      {n && !b.bourses.length ? <p className="ccp-sansBourse">Aucune bourse de notre sélection ne s'ouvre à ton niveau pour l'instant. La plupart commencent au master.</p> : null}
      {proches.length ? (
        <details className="ccp-ecartees">
          <summary>Pas cette fois, et pourquoi</summary>
          <ul>
            {proches.map((x) => (
              <li key={x.fiche.id}>
                <b>{x.fiche.nom}</b>
                <span>
                  {x.fiche.etablissement}, {enPays(x.fiche.pays)}. {x.blocages[0].texte}.{x.blocages[0].issue ? ` ${x.blocages[0].issue}.` : ""}
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {n || b.preparatoires.length || b.voisines.length ? (
        <div className="ccp-ouvrir">
          <p>
            <b>{choix.length ? [nf && pluriel(nf, "formation", "formations"), nb && pluriel(nb, "bourse", "bourses")].filter(Boolean).join(" et ") : "Choisis au moins une formation"}</b>
            {guidees && IA_OUVERTE ? `${guidees} sans texte écrit par l'IA\u00a0: l'école ou la bourse le demande.` : nf ? "Tes réponses remplissent déjà une partie du dossier." : choix.length ? "Ajoute une formation pour ouvrir ton dossier." : "Tu pourras en ajouter d'autres ensuite."}
          </p>
          <button type="button" className="cc-btn" disabled={!nf} onClick={ouvrir}>
            Ouvrir mon dossier
          </button>
        </div>
      ) : null}
    </div>
  );
}
