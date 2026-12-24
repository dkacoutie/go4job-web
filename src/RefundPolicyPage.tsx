import { usePageMeta } from "./lib/usePageMeta";
import "./App.css";
import { IA_OUVERTE } from "./capcarriere/nouveau/ouverture.ts";

export default function RefundPolicyPage() {
  usePageMeta({
    title: "Politique de remboursement et d'annulation",
    description: "Conditions de remboursement et d'annulation des services payants de JobRadar.",
    path: "/refund-policy",
  });

  return (
    <div className="app-narrow">
      <h1>Politique de remboursement et d'annulation</h1>
      <p>Dernière mise à jour : décembre 2026</p>

      <h2>1. Pass JobRadar</h2>
      <p>
        Les pass JobRadar sont des paiements uniques. Il n'y a pas de renouvellement automatique
        actuellement. Une fois le pass activé, vous accédez au service pendant la durée choisie.
      </p>
      <p>Les durées actuelles sont 7 jours, 30 jours et 90 jours.</p>

      <h2>2. Cas de remboursement possibles</h2>
      <p>Une demande de remboursement peut être étudiée dans les cas suivants :</p>
      <ul>
        <li>double paiement ;</li>
        <li>paiement prélevé mais pass non activé ;</li>
        <li>
          problème technique majeur empêchant l'accès au service et non corrigé dans un délai
          raisonnable.
        </li>
      </ul>
      <p>Les demandes sont étudiées au cas par cas.</p>

      <h2>3. Pack Étudier à l'étranger de CapCarrière</h2>
      {IA_OUVERTE ? null : (
        <p>
          <strong>Ce pack n'est pas en vente pour le moment.</strong> Les règles ci-dessous s'appliqueront à son ouverture. Le
          reste de CapCarrière est gratuit.
        </p>
      )}
      <p>
        Ce pack a sa propre règle, qui passe avant le « cas par cas ». Il est remboursé en entier si vous changez d'avis dans
        les 7 jours (168 heures) qui suivent le paiement, à deux conditions : n'avoir demandé aucun texte à l'outil, et ne pas
        avoir fait une séance d'entretien complète, soit cinq retours. L'essai gratuit ne compte pas. Une préparation qui a
        échoué ne compte pas non plus.
      </p>
      <p>
        La demande se fait en un clic dans « Mon dossier ». L'accès aux préparations s'arrête alors. Comptez jusqu'à 10 jours
        ouvrés après notre envoi pour recevoir l'argent sur le moyen de paiement utilisé. Un double paiement ou un accès jamais
        ouvert est remboursé dans tous les cas.
      </p>

      <h2>4. Limites</h2>
      <p>
        Aucun remboursement n'est garanti simplement parce que vous n'avez pas obtenu d'emploi,
        d'entretien ou de réponse positive. JobRadar aide à organiser et améliorer votre recherche,
        mais ne garantit pas les résultats de recherche d'emploi.
      </p>

      <h2>5. Demander un remboursement</h2>
      <p>
        Pour demander un remboursement, écrivez à{" "}
        <a href="mailto:contact@go4jobapp.com">contact@go4jobapp.com</a> avec :
      </p>
      <ul>
        <li>l'e-mail du compte ;</li>
        <li>la date du paiement ;</li>
        <li>le plan acheté ;</li>
        <li>la preuve ou référence de paiement ;</li>
        <li>la description du problème.</li>
      </ul>
      <p>Le délai de réponse indicatif est de 5 à 10 jours ouvrés.</p>

      <h2>6. Prestataires de paiement futurs</h2>
      <p>
        Si un prestataire de paiement international comme 2Checkout/Verifone est activé à l'avenir,
        certains remboursements pourront aussi être soumis aux règles du prestataire de paiement
        concerné.
      </p>
    </div>
  );
}
