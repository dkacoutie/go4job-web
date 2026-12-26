import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { usePageMeta } from "../../lib/usePageMeta";
import { PAYS_ETUDE, type Fiche, type PaysEtude } from "../parcours/types.ts";
import { SELECTION } from "../parcours/donnees.ts";
import { garderSouvenir, lireSouvenir } from "../parcours/memoire.ts";
import { dateLongue } from "../parcours/moteur.ts";
import { CHEMINS, COMMENT, FAQ, GARANTIE, IA_OUVERTE, INDEPENDANT, NB_BOURSES, NB_FORMATIONS, PACK, prixPack, VITRINE } from "./contenu.ts";
import { ajouter, cvDoc, depuisFiche, garderDossier, lireDossier } from "./dossier.ts";
import { MAYA, MAYA_VISE } from "./exemple.ts";
import { Ama, EntretienExemple, Exemple, FeuilleCv, Photo, Ticks } from "./ui.tsx";

const ETAPES: [string, string][] = [
  ["Tes réponses", "Pays, niveau, filière, envies, notes, budget. Une question par écran, et tu peux en passer."],
  ["Tes formations", "Tu vois les formations et les bourses qui correspondent à ton profil, avec la raison."],
  ["Ta candidature", IA_OUVERTE ? "CV, texte de motivation et entretien, préparés pour la formation que tu as choisie." : "Ton CV se met en page à partir de tes réponses. Tu écris ton texte, et la page le contrôle."],
  ["L'envoi guidé", "Ta liste de pièces à cocher, puis où déposer. Tu gardes la main sur le bouton Envoyer."],
];
const ONGLETS = ["Le CV", "Le projet d'études", "Le texte de motivation", "L'entretien"] as const;
const DIRE: [string, string][] = [
  ["Un CV d'une page, formation en premier", IA_OUVERTE ? "Il part de tes réponses et s'adapte à la formation visée. Tu le reçois en PDF et en Word." : "Il reprend tes réponses, sans rien ajouter. Tu le télécharges en PDF ou en Word, sans payer."],
  ["Le fil qui relie tout", "D'où tu viens, ce que tu veux apprendre, ce que tu feras ensuite. Le conseiller s'appuie dessus pendant l'entretien."],
  ["Jamais deux fois la même lettre", "Chaque texte parle de cette formation-là : ses cours, son terrain, ce qu'elle change pour toi."],
  ["Répète avant le jour J", "Des questions sur ton dossier, tes réponses à voix haute ou au clavier, une note et une façon de mieux le dire."],
];

export default function EtrangerPage() {
  usePageMeta({
    title: "Étudier en France, au Canada ou en Belgique : formations, bourses et dossier",
    description: `${NB_FORMATIONS} formations et ${NB_BOURSES} bourses lues sur les pages officielles. Réponds à quelques questions, vois ce qui te correspond, puis prépare ${IA_OUVERTE ? "ton CV, tes lettres et ton entretien. Résultat gratuit" : "ton CV et tes pièces. Gratuit"}.`,
    path: CHEMINS.pack,
    site: "capcarriere",
  });
  const navigate = useNavigate();
  // « #prix » depuis JobRadar : la page arrive apres l'adresse, on y descend ici.
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);
  const [pays, setPays] = useState<PaysEtude>("France");
  const [onglet, setOnglet] = useState(0);
  const v = VITRINE[pays];
  const commencer = (p: PaysEtude[]) => {
    // Changer de pays garde les autres reponses et les formations deja choisies : rien a refaire.
    const s = lireSouvenir();
    garderSouvenir({ reponses: { ...s?.reponses, pays: p }, choix: s?.choix ?? [], etape: "etudes" });
    navigate(`${CHEMINS.parcours}?etape=etudes`);
  };
  const preparer = (f: Fiche) => {
    const { dossier } = ajouter(lireDossier(), [depuisFiche(f)]);
    garderDossier({ ...dossier, ouverte: dossier.candidatures.some((c) => c.id === f.id) ? f.id : dossier.ouverte });
    navigate(`${CHEMINS.espace}?vue=candidature`);
  };
  return (
    <div className="ccn">
      <section className="phero">
        <div className="w">
          <div>
            <h1>Trouve où étudier, puis prépare ton dossier.</h1>
            <p className="lead">Réponds à quelques questions. Tu vois celles qui te correspondent parmi {NB_FORMATIONS} formations et {NB_BOURSES} bourses en France, au Canada et en Belgique. CapCarrière t'accompagne ensuite jusqu'à l'envoi.</p>
            <div className="acts">
              <Link className="btn" to={CHEMINS.parcours}>
                Trouver mes formations
              </Link>
              {IA_OUVERTE ? (
                <Link className="btn line" to={`${CHEMINS.espace}?essai=1`}>
                  Essayer l'entretien
                </Link>
              ) : (
                <a className="btn line" href={CHEMINS.guide}>
                  Lire le guide gratuit
                </a>
              )}
            </div>
            <p className="terms">{IA_OUVERTE ? "Le résultat est gratuit et s'affiche sans compte. L'essai d'entretien est offert aussi, il demande un compte." : "Tout est gratuit et s'ouvre sans compte."}</p>
          </div>
          <div className="oral">
            <Photo nom="oral" alt="Un étudiant parle à voix haute devant son téléphone, le soir chez lui" vite />
            <div className="talk q1">
              <Ama>
                <span>Première question</span>
              </Ama>
              <p className="q">Où veux-tu étudier&nbsp;?</p>
              <div className="opts">
                {PAYS_ETUDE.map((p) => (
                  <button type="button" key={p} onClick={() => commencer([p])}>
                    {p}
                  </button>
                ))}
                <button type="button" onClick={() => commencer([])}>
                  Je ne sais pas
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="band" id="pays">
        <div className="w">
          <h2>Tu préfères regarder d'abord&nbsp;?</h2>
          <p className="lead haut fin">Choisis un pays et parcours les formations. Ta candidature se prépare à partir de celle que tu retiens.</p>
          <div className="dest" role="group" aria-label="Pays">
            {PAYS_ETUDE.map((p) => (
              <button type="button" key={p} aria-pressed={p === pays} onClick={() => setPays(p)}>
                <b>{p}</b>
                <span>{VITRINE[p].total} formations dans notre sélection</span>
              </button>
            ))}
          </div>
          <p className="lead" style={{ marginBottom: 20 }}>
            {COMMENT[pays]} Voici {v.exemples.length} formations sur les {v.total} de notre sélection.
          </p>
          <ul className="forms">
            {v.exemples.map((f) => (
              <li key={f.id}>
                <h4>{f.nom}</h4>
                <p>
                  {f.etablissement}, {f.ville}
                </p>
                <button type="button" className="btn s line" onClick={() => preparer(f)}>
                  Préparer ma candidature
                </button>
              </li>
            ))}
          </ul>
          <div className="acts" style={{ marginTop: 22 }}>
            <button type="button" className="btn" onClick={() => commencer([pays])}>
              Voir celles qui me correspondent
            </button>
          </div>
          <p className="small haut">
            Informations relevées le {dateLongue(SELECTION.releve_le)} sur les pages officielles des écoles. CapCarrière choisit ces formations seul&nbsp;: aucune de ces écoles n'est partenaire et aucune ne nous paie.
          </p>
        </div>
      </section>

      <section className="band" style={{ background: "var(--mist)" }}>
        <div className="w">
          <h2>{IA_OUVERTE ? "Regarde ce que tu reçois" : "Ton CV se construit pendant que tu réponds"}</h2>
          <p className="lead haut fin">Voici {IA_OUVERTE ? "le dossier" : "celui"} de Maya, qui vise un master en économie du développement.</p>
          <p style={{ marginTop: 14, marginBottom: IA_OUVERTE ? undefined : 14 }}>
            <Exemple />
          </p>
          {IA_OUVERTE ? (
            <div className="tabs" role="group" aria-label="Partie du dossier">
              {ONGLETS.map((t, k) => (
                <button type="button" key={t} aria-pressed={k === onglet} onClick={() => setOnglet(k)}>
                  {t}
                </button>
              ))}
            </div>
          ) : null}
          <div className="show">
            <div className="say">
              <h3>{DIRE[onglet][0]}</h3>
              <p>{DIRE[onglet][1]}</p>
            </div>
            <div className={onglet ? "pic" : "pic cut"}>
              {onglet === 0 && <FeuilleCv cv={cvDoc(MAYA, `Candidate au ${MAYA_VISE}`)} />}
              {onglet === 1 && (
                <div className="paper">
                  <h4>Financer la récolte suivante</h4>
                  <p>Pendant mon stage dans une coopérative, j'ai interrogé des producteurs qui savaient vendre leur récolte, mais n'arrivaient pas à financer la suivante. Mon projet vient de là&nbsp;: comprendre quels prêts aident une petite exploitation, et comment on le mesure.</p>
                  <p>Ma licence m'a donné les bases en statistiques. Mon mémoire sur l'accès au crédit m'a appris à construire une enquête et à analyser 45 entretiens. Il me manque les méthodes d'évaluation, que ce master enseigne.</p>
                  <p>Je veux ensuite travailler comme chargée d'évaluation dans un programme de développement rural.</p>
                </div>
              )}
              {onglet === 2 && (
                <div className="paper">
                  <h4>Pour le {MAYA_VISE}, Université d'Arcanges</h4>
                  <p>Votre première année consacre un semestre à l'évaluation de projets et se termine par une enquête de terrain. C'est l'étape qui manque à mon parcours.</p>
                  <p>En stage, j'ai collecté et contrôlé 320 questionnaires auprès de producteurs. Je savais décrire leurs difficultés. Je ne savais pas encore mesurer ce qu'un prêt changeait pour eux. Votre cours de méthodes d'enquête répond à cette question.</p>
                  <p className="small">Étudiante et établissement fictifs. L'outil rappelle ici&nbsp;: «&nbsp;Vérifie que ce cours est bien au programme cette année.&nbsp;»</p>
                </div>
              )}
              {onglet === 3 && (
                <div className="talk">
                  <EntretienExemple />
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="band">
        <div className="w">
          <h2>Du profil à l'envoi, depuis ton téléphone</h2>
          <ol className="steps">
            {ETAPES.map(([t, x]) => (
              <li key={t}>
                <h3>{t}</h3>
                <p>{x}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {IA_OUVERTE ? (
      <section className="band buy" id="prix">
        <div className="w">
          <div>
            <h2>Un prix, un seul paiement</h2>
            <p className="lead haut">Tu prépares tes dossiers à ton rythme, jusqu'au {PACK.fin}. Si une école te refuse, tu continues avec une autre sans repayer.</p>
            <p className="haut">
              <b>{GARANTIE}</b>
            </p>
            <p className="small haut">
              <Link to="/refund-policy">Lire les règles de remboursement</Link>
            </p>
            <p className="haut">Wave, Orange Money, MTN ou carte bancaire. Rien ne se renouvelle tout seul.</p>
            <p className="small haut">Depuis l'étranger, la carte est débitée en francs CFA et ta banque convertit, soit environ {PACK.eur}&nbsp;€.</p>
          </div>
          <article className="offer a">
            <h3>{PACK.nom}</h3>
            <p className="price">
              {prixPack()}
              <small>une seule fois, accès jusqu'au {PACK.fin}</small>
            </p>
            <Ticks
              lignes={[
                "France, Canada et Belgique",
                `Jusqu'à ${PACK.candidatures} candidatures, bourses comprises`,
                "Un CV d'une page, en PDF et en Word",
                "Un texte de motivation pour chaque école, et ton projet d'études",
                "L'entraînement à l'entretien, à voix haute",
                `${PACK.textes} textes et ${PACK.seances} séances d'entretien en tout`,
                `Le Pass JobRadar compris pendant ${PACK.joursJobradar} jours`,
              ]}
            />
            <Link className="btn white" to={`${CHEMINS.espace}?essai=1`}>
              Commencer par la séance gratuite
            </Link>
          </article>
        </div>
      </section>
      ) : (
        <section className="band buy" id="gratuit">
          <div className="w">
            <div>
              <h2>Rien à payer aujourd'hui</h2>
              <p className="lead haut">Tu peux aller de ta première réponse au dépôt de ta candidature sans donner de carte. Le compte est facultatif&nbsp;: il garde ta liste d'écoles et de pièces d'un appareil à l'autre.</p>
              <p className="haut">L'écriture des textes et l'entraînement à l'entretien avec l'IA ne sont pas encore ouverts. Quand ils le seront, leur prix sera affiché avant tout paiement.</p>
            </div>
            <article className="offer a">
              <h3>Ton dossier, gratuitement</h3>
              <Ticks
                lignes={[
                  `${NB_FORMATIONS} formations et ${NB_BOURSES} bourses triées selon ton profil`,
                  "Un budget de première année, à partager avec ta famille",
                  "Un CV d'une page, en PDF et en Word",
                  "Le contrôle de ton texte de motivation",
                  "La liste de tes pièces à cocher, puis le dépôt expliqué",
                ]}
              />
              <Link className="btn white" to={CHEMINS.parcours}>
                Commencer mon dossier
              </Link>
            </article>
          </div>
        </section>
      )}

      <section className="band faq">
        <div className="w">
          <h2>Tes questions</h2>
          <div>
            {FAQ.map(([q, r], k) => (
              <details key={q} open={!k}>
                <summary>{q}</summary>
                <p>{r}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
      <section className="band guide">
        <div className="w">
          <div>
            <h2>Tu veux d'abord comprendre les démarches&nbsp;?</h2>
            <p className="lead">Le guide gratuit explique les étapes, les dates, les bourses et le budget des trois pays. Tu le lis en ligne ou en PDF, sans donner ton e-mail.</p>
          </div>
          <a className="btn line" href={CHEMINS.guide}>
            Lire le guide gratuit
          </a>
        </div>
      </section>
      <section className="w" style={{ paddingBlock: "40px 64px" }}>
        <p className="small">{INDEPENDANT}</p>
      </section>
    </div>
  );
}
