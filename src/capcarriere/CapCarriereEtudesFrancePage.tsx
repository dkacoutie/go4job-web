import { Link } from "react-router-dom";
import { usePageMeta } from "../lib/usePageMeta";
import { CC_EEF, ccEefPriceXof } from "./capcarriereContent";

// Page de vente du pack Etudes en France.
// Rien n'est promis qui ne soit construit : projet d'etudes, textes des voeux,
// CV et entrainement a l'entretien existent dans l'espace du candidat.

const FAQ = [
  {
    q: "CapCarrière remplace-t-il Campus France ?",
    r: "Non. CapCarrière est un outil de préparation indépendant. Vous créez votre dossier, vous payez les frais officiels et vous passez l'entretien vous-même, sur la plateforme et auprès de l'espace Campus France de votre pays. Personne ne peut vous garantir une admission ni un visa, et nous non plus.",
  },
  {
    q: "Mes textes seront-ils les mêmes que ceux des autres candidats ?",
    r: "Non. Chaque texte part de vos réponses : votre diplôme, vos matières fortes, vos stages, ce que vous voulez faire après. L'outil retire tout ce que vous n'avez pas dit, puis l'entraînement vous fait défendre ce qui est écrit.",
  },
  {
    q: "Je n'ai pas encore choisi toutes mes formations.",
    r: "Commencez par le projet d'études et l'entraînement. Vous ajoutez vos vœux au fur et à mesure, pendant les 30 jours du pack.",
  },
  {
    q: "Comment se passe le paiement ?",
    r: "Un seul paiement, par Wave, Orange Money, MTN ou carte bancaire. Rien ne se renouvelle tout seul.",
  },
  {
    q: "Je suis hors de Côte d'Ivoire.",
    r: "Le pack sert pour toute candidature Études en France, quel que soit votre pays. Le paiement se fait en francs CFA, la carte bancaire est acceptée.",
  },
];

export default function CapCarriereEtudesFrancePage() {
  usePageMeta({
    title: "Pack Études en France : projet d'études, lettres et entretien",
    description:
      "Préparez votre candidature Études en France : projet d'études, texte de motivation pour chaque vœu, CV au format français et entraînement à l'entretien, à voix haute. 9 900 FCFA, essai gratuit.",
    path: CC_EEF.path,
    site: "capcarriere",
  });

  return (
    <div className="cc-container cc-page">
      <p className="cc-eyebrow">Études en France</p>
      <h1>Arrivez à l'entretien avec un projet clair et des réponses prêtes</h1>
      <p className="cc-lead">
        Chaque année, des milliers d'étudiants déposent un dossier Études en France. Beaucoup ont de bonnes notes et
        sont refusés quand même, parce que le projet manque de fil rouge ou que les réponses à l'entretien sonnent
        récitées. CapCarrière vous aide à écrire un dossier qui vous ressemble, puis à le défendre à voix haute.
      </p>

      <div className="cc-priceBox">
        <p className="cc-price">
          <span className="cc-price__main">{ccEefPriceXof()}</span>
          <span className="cc-price__alt">environ {CC_EEF.eur} €, payables par carte depuis l'étranger, en une seule fois</span>
        </p>
        <p>
          Accès pendant {CC_EEF.days} jours. Paiement par Wave, Orange Money, MTN ou carte. JobRadar est compris
          pendant la même durée.
        </p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link className="cc-btn" to={CC_EEF.espacePath}>
            Essayer l'entretien gratuitement
          </Link>
          <Link className="cc-btn cc-btn--ghost" to={`${CC_EEF.espacePath}?achat=1`}>
            Prendre le pack
          </Link>
        </div>
        <p style={{ fontSize: 14, marginBottom: 0 }}>
          L'essai gratuit : une séance de {CC_EEF.essaiQuestions} questions d'entretien, avec un retour sur chaque
          réponse.
        </p>
      </div>

      <h2>Ce que contient le pack</h2>
      <ul className="cc-list">
        <li>
          <strong>Votre projet d'études</strong>, le texte qui relie votre parcours, vos formations et le métier que
          vous visez.
        </li>
        <li>
          <strong>Un texte de motivation pour chaque vœu</strong>, jusqu'à {CC_EEF.voeux} formations, chacun écrit
          pour la formation et l'établissement choisis.
        </li>
        <li>
          <strong>Un CV d'une page au format français</strong>, formation en premier, sans photo ni âge.
        </li>
        <li>
          <strong>L'entraînement à l'entretien</strong> : jusqu'à {CC_EEF.entretiens} séances, des questions comme
          celles du conseiller (parcours, choix des formations, projet, financement, plan en cas de refus), vos
          réponses à voix haute et un retour écrit sur chacune.
        </li>
      </ul>

      <h2>Comment ça se passe</h2>
      <ol className="cc-steps">
        <li>
          <strong>Vous décrivez votre parcours</strong> : diplômes, matières fortes, stages, langues. Copier votre CV
          suffit.
        </li>
        <li>
          <strong>Vous ajoutez vos vœux</strong> : intitulé de la formation, établissement, ville, et si vous l'avez,
          la présentation de la formation.
        </li>
        <li>
          <strong>Vous recevez vos textes en quelques minutes</strong>, avec la liste de ce qu'il faut relire et
          compléter.
        </li>
        <li>
          <strong>Vous vous entraînez</strong> depuis votre téléphone jusqu'à ce que vos réponses soient fluides.
        </li>
      </ol>

      <h2>Vous restez l'auteur de votre dossier</h2>
      <p>
        L'outil travaille seulement avec ce que vous lui donnez. Il n'ajoute ni note, ni stage, ni diplôme. Vous relisez
        chaque texte, vous le corrigez si besoin, et vous le déposez vous-même sur la plateforme. Aucun texte n'est
        envoyé à votre place.
      </p>

      <h2>Questions fréquentes</h2>
      {FAQ.map((f) => (
        <div key={f.q} style={{ margin: "14px 0" }}>
          <h3 style={{ marginBottom: 4 }}>{f.q}</h3>
          <p style={{ marginTop: 0 }}>{f.r}</p>
        </div>
      ))}

      <p style={{ fontSize: 13, opacity: 0.8 }}>
        CapCarrière est un service indépendant de GLOBAL DREAMS &amp; CO. Il n'est ni Campus France, ni agréé par Campus
        France ou par un établissement.
      </p>

      <Link className="cc-btn" to={CC_EEF.espacePath}>
        Commencer par l'essai gratuit
      </Link>
    </div>
  );
}
