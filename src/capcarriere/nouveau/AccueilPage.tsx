import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { usePageMeta } from "../../lib/usePageMeta";
import { CC_LINKS, CC_SHOWN_DURATIONS, ccDurationWhatsappLink, ccDurationXof, ccSavingPct } from "../capcarriereContent";
import { CHEMINS, EMPLOI_OUVERT, IA_OUVERTE, AVEC_PACK, NB_BOURSES, NB_FORMATIONS, PACK, prixPack, SANS_PAYER } from "./contenu.ts";
import { cvDoc } from "./dossier.ts";
import { MAYA, MAYA_VISE } from "./exemple.ts";
import { EntretienExemple, Exemple, FeuilleCv, Photo, Ticks } from "./ui.tsx";

const CODES: [string, string, string, string][] = [
  ["France", "Une page", "Sans photo ni âge", "Pour une formation, les études passent avant l'expérience"],
  ["Canada anglophone", "Deux pages au plus", "Jamais de photo ni d'âge", "En anglais, chaque ligne commence par un verbe d'action"],
  ["Belgique", "Une à deux pages", "Photo au choix du candidat", "Le niveau dans chaque langue compte beaucoup"],
  ["Nations unies", "Formulaire en ligne", "Rubrique par rubrique", "Des exemples précis pour chaque compétence demandée"],
];
const EXIGER: [string, string][] = [
  ["Un dossier vrai", "S'il manque une date ou un résultat, on te le demande. Rien n'est inventé à ta place."],
  ["Le dernier mot", "Tu relis, tu corriges, et c'est toi qui envoies."],
  IA_OUVERTE
    ? ["Un paiement unique", "L'accès s'arrête à la date prévue. Rien ne se renouvelle tout seul."]
    : ["Des prix clairs", "Ce qui est ouvert aujourd'hui est gratuit. Si une option payante arrive, son prix sera affiché avant."],
  ["Une réponse honnête", "Personne ne peut garantir une admission, un visa ou un emploi. Nous ne le ferons pas non plus."],
];

export default function AccueilPage() {
  usePageMeta({
    title: EMPLOI_OUVERT ? "Dossier pour étudier à l'étranger, une ONG ou un concours" : IA_OUVERTE ? "Étudier à l'étranger : formations, bourses et dossier prêt" : "Étudier à l'étranger : formations, bourses et dossier gratuits",
    description:
      EMPLOI_OUVERT
        ? "CV, lettres et entretien préparés selon les codes de ceux qui vont te lire : une université, un recruteur, un jury. Trouve tes formations et tes bourses gratuitement."
        : IA_OUVERTE
        ? "Trouve gratuitement tes formations et tes bourses en France, au Canada et en Belgique. Prépare ensuite ton CV, tes textes et ton entretien selon les habitudes du pays."
        : "Trouve des formations et des bourses en France, au Canada et en Belgique, construis ton CV, réunis tes pièces et envoie ta candidature. Gratuit et sans compte.",
    path: "/",
    site: "capcarriere",
  });
  // Une ancienne adresse mene a « #offres » : la page arrive apres le menu, on y descend ici.
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);
  const [i, setI] = useState(1);
  const d = CC_SHOWN_DURATIONS[i] ?? CC_SHOWN_DURATIONS[0];
  const euro = `environ ${Math.round(d.xof / 655.957)}\u00a0€`;
  return (
    <div className="ccn">
      <section className="hero">
        <Photo nom="campus" className="face" alt="Quatre étudiants rient ensemble en marchant sur un campus" vite />
        <div className="w">
          <div className="txt">
            <h1>Un bon parcours mérite un dossier qui le montre.</h1>
            <p className="lead">
              {EMPLOI_OUVERT
                ? "CapCarrière prépare ton CV, tes lettres et ton entretien selon les codes de ceux qui vont te lire\u00a0: une université, un recruteur, un jury."
                : IA_OUVERTE
                ? `Choisis parmi ${NB_FORMATIONS} formations et ${NB_BOURSES} bourses en France, au Canada et en Belgique. CapCarrière prépare ensuite avec toi ton CV, tes textes et ton entretien.`
                : `CapCarrière t'aide à choisir parmi ${NB_FORMATIONS} formations et ${NB_BOURSES} bourses, à construire ton CV et à réunir tes pièces, jusqu'à l'envoi.`}
            </p>
            <div className="acts">
              <Link className="btn white" to={CHEMINS.parcours}>
                Je veux étudier à l'étranger
              </Link>
              <a className="btn line on-blue" href="#offres">
                {EMPLOI_OUVERT ? "Je postule à un emploi ou un concours" : "Je cherche un emploi"}
              </a>
            </div>
            <p className="small">Écris ce que tu étudies avec tes mots, et vois les formations et les bourses qui te correspondent. C'est gratuit et sans compte.</p>
          </div>
        </div>
      </section>

      <section className="band">
        <div className="w turn">
          <div>
            <h2>{IA_OUVERTE ? "Tu racontes, CapCarrière met en forme." : "Tu réponds, ton CV se met en page."}</h2>
            <p className="lead">Pas besoin d'un beau CV au départ. {IA_OUVERTE ? "Tes mots suffisent, même en désordre." : "Tu remplis des cases simples, et la page s'occupe de la présentation."}</p>
            <p className="haut">
              <Exemple />
            </p>
            <div className="note" style={{ marginTop: 10 }}>
              <b>Un extrait de ce que Maya a écrit</b>
              {IA_OUVERTE
                ? "licence eco 3e annee, 14.2 de moyenne l'an dernier. stage de 3 mois dans une coopérative, j'ai fait 320 questionnaires avec les producteurs et un tableau excel pour les prix. bénévole : cours de maths à des lycéens"
                : "Ce que tu as fait : Collecte et contrôle de 320 questionnaires auprès de producteurs. Création d'un tableau de suivi des prix sur Excel, repris par l'équipe après le stage."}
            </div>
            <p className="small haut">Et voici son CV. Chaque ligne vient de ses réponses, rien n'est ajouté.</p>
          </div>
          <div className="crop">
            <FeuilleCv cv={cvDoc(MAYA, `Candidate au ${MAYA_VISE}`)} />
          </div>
        </div>
      </section>

      <section className="band codes">
        <div className="w">
          <div className="top2">
            <h2>Un même CV ne passe pas partout.</h2>
            <p>Longueur, photo, langue, ordre des rubriques&nbsp;: les habitudes changent d'un pays à l'autre. {IA_OUVERTE ? "CapCarrière suit celles de ta destination." : "Regarde celles de ta destination avant d'envoyer le tien."}</p>
          </div>
          <ul>
            {CODES.map(([p, a, b, c]) => (
              <li key={p}>
                <b>{p}</b>
                <span>{a}</span>
                <span>{b}</span>
                <span>{c}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {IA_OUVERTE ? (
      <section className="band coach">
        <div className="w turn">
          <div>
            <h2>Répète l'entretien avant le vrai</h2>
            <p className="lead">Ama te pose les questions du jury et tu réponds à voix haute ou au clavier. Elle te dit ce qui passe, ce qui coince, et comment mieux le dire.</p>
            <Link className="btn" to={`${CHEMINS.espace}?essai=1`}>
              Faire ma séance gratuite
            </Link>
            <p className="small" style={{ marginTop: 14 }}>
              {PACK.essaiQuestions} questions, sans paiement. Ama est une assistante IA.
            </p>
          </div>
          <div className="talk demo-ama" style={{ background: "var(--mist)", boxShadow: "none" }}>
            <EntretienExemple />
          </div>
        </div>
      </section>
      ) : null}

      <section className="band" id="offres" style={IA_OUVERTE ? { paddingTop: 0 } : undefined}>
        <div className="w">
          <h2>Choisis selon ton projet</h2>
          <div className="offers">
            <article className="offer a">
              <h3>Étudier à l'étranger</h3>
              {IA_OUVERTE ? (
                <p className="price">
                  {prixPack()}
                  <small>une seule fois, pour les trois pays, jusqu'au {PACK.fin}</small>
                </p>
              ) : (
                <p className="price">
                  Gratuit
                  <small>en France, au Canada et en Belgique</small>
                </p>
              )}
              <Ticks
                lignes={!IA_OUVERTE ? [
                  "Les formations et les bourses qui te correspondent, avec la raison",
                  "Le budget de ta première année, à partager avec ta famille",
                  "Ton CV d'une page, en PDF et en Word",
                  "Tes pièces à cocher, puis l'envoi expliqué",
                ] : [
                  `Jusqu'à ${PACK.candidatures} candidatures en France, au Canada et en Belgique`,
                  "Un CV et un texte de motivation pour chacune",
                  "L'entraînement à l'entretien, à voix haute",
                  "Tes pièces à cocher, puis l'envoi expliqué",
                  `Remboursé sous ${PACK.remboursementJours} jours si tu n'as rien utilisé`,
                ]}
              />
              <Link className="btn white" to={CHEMINS.pack}>
                Voir les pays et les formations
              </Link>
            </article>
            {EMPLOI_OUVERT ? (
            <article className="offer">
              <h3>Emploi, ONG, concours, bourse</h3>
              <div className="seg" role="group" aria-label="Durée de la formule">
                {CC_SHOWN_DURATIONS.map((x, k) => (
                  <button type="button" key={x.code} aria-pressed={k === i} onClick={() => setI(k)}>
                    {x.label}
                  </button>
                ))}
              </div>
              <p className="price" aria-live="polite">
                {ccDurationXof(d).replace(/ /g, "\u00a0")}
                <small>{ccSavingPct(d) ? `${euro}, soit ${ccSavingPct(d)}\u00a0% de moins qu'au mois` : `${euro}, pour ${d.days} jours`}</small>
              </p>
              <Ticks
                lignes={[
                  `${d.dossiers} dossiers et ${d.entretiens} entraînements à l'entretien${d.months > 1 ? " chaque mois" : ""}`,
                  "CV au format du pays ou de l'organisation",
                  "Une lettre écrite pour chaque offre",
                  "Une note de lecture par les logiciels de tri",
                ]}
              />
              <a className="btn" href={ccDurationWhatsappLink(d)} target="_blank" rel="noopener noreferrer">
                Prendre la formule sur WhatsApp
              </a>
            </article>
            ) : (
              <article className="offer">
                <h3>Trouver un emploi ou un stage</h3>
                <p className="price">
                  Gratuit
                  <small>avec JobRadar, notre autre service</small>
                </p>
                <Ticks lignes={["Des offres d'emploi et de stage de plusieurs pays", "Une alerte quand une offre correspond à ton métier", "Un guide pour que les logiciels de tri lisent ton CV"]} />
                <a className="btn" href={CC_LINKS.offers}>
                  Voir les offres d'emploi
                </a>
                <p className="small haut">
                  <Link to="/guide-cv">Lire le guide CV gratuit</Link>
                </p>
              </article>
            )}
          </div>
          {EMPLOI_OUVERT ? <p className="small haut">Formule emploi&nbsp;: tout JobRadar est compris, pour la même durée. Rien ne se renouvelle tout seul. Depuis l'étranger, la carte est débitée en francs CFA et ta banque convertit.</p> : IA_OUVERTE ? <><p className="haut">Tu as sans payer {SANS_PAYER}. Le pack ajoute {AVEC_PACK}.</p><p className="small haut">Paiement par Wave, Orange Money, MTN ou carte. Depuis l'étranger, la carte est débitée en francs CFA et ta banque convertit.</p></> : <p className="small haut">L'écriture des lettres et l'entraînement à l'entretien avec l'IA ne sont pas encore ouverts.</p>}
        </div>
      </section>

      <section className="band never">
        <div className="w">
          <div>
            <h2>Ce que tu peux exiger de nous</h2>
            <Photo nom="famille" alt="Une étudiante relit une lettre avec sa mère, à la table de la cuisine" />
          </div>
          <ul>
            {EXIGER.map(([t, x]) => (
              <li key={t}>
                <b>{t}</b>
                {x}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="leave">
        <div className="w">
          <div>
            <h2>Commence ton dossier ce soir.</h2>
            <p className="lead">{IA_OUVERTE ? "Trouve tes formations, puis fais ta première séance d'entretien. Les deux sont gratuits." : "Quelques questions, et tu vois les formations et les bourses qui te correspondent."}</p>
            <div className="acts">
              <Link className="btn" to={CHEMINS.parcours}>
                Trouver mes formations
              </Link>
            </div>
          </div>
        </div>
        <Photo nom="depart" className="" alt="Une étudiante avec sa valise attend le tramway au lever du soleil" />
      </section>
    </div>
  );
}
