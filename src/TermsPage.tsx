import { usePageMeta } from "./lib/usePageMeta";
import "./App.css";
import { IA_OUVERTE } from "./capcarriere/nouveau/ouverture.ts";

export default function TermsPage() {
  usePageMeta({
    title: "Conditions d'utilisation et de vente",
    description: "Conditions d'utilisation et de vente du service JobRadar.",
    path: "/terms",
  });

  return (
    <div className="app-narrow">
      <h1>Conditions d'utilisation et de vente</h1>
      <p>Dernière mise à jour : décembre 2026</p>

      <h2>1. Acceptation des conditions</h2>
      <p>
        En utilisant Go4Job / JobRadar, vous acceptez les présentes conditions d'utilisation et de
        vente. Si vous n'êtes pas d'accord avec ces conditions, vous ne devez pas utiliser le
        service.
      </p>

      <h2>2. Description du service JobRadar</h2>
      <p>
        JobRadar est un service en ligne côté candidat qui vous aide à découvrir, filtrer,
        sauvegarder et suivre des offres d'emploi pertinentes selon votre profil et vos critères de
        recherche.
      </p>
      <p>
        JobRadar peut vous aider à mieux organiser ou préparer votre recherche d'emploi, mais vous
        restez responsable de vos candidatures, de vos documents, des informations que vous
        fournissez et de vos échanges avec les recruteurs.
      </p>

      <h2>3. Rôle limité de JobRadar</h2>
      <p>
        JobRadar n'est pas une agence de recrutement, ne vend pas d'annonces aux employeurs et ne
        prend aucune décision d'embauche. Le service ne garantit pas l'obtention d'un emploi, d'un
        entretien ou d'une réponse positive d'un recruteur.
      </p>
      <p>
        Aujourd'hui, JobRadar n'envoie pas de candidatures au nom de l'utilisateur. Vous restez seul
        responsable de l'envoi de vos candidatures et de leur contenu.
      </p>

      <h2>4. Compte utilisateur</h2>
      <p>
        Vous êtes responsable de votre compte, de vos identifiants et des informations fournies dans
        le service. Vous devez fournir des informations sincères, exactes et à jour.
      </p>

      <h2>5. Pass payants</h2>
      <p>
        JobRadar propose actuellement des pass payants de 7 jours, 30 jours et 90 jours. Ces pass
        sont des paiements uniques. Aucun renouvellement automatique n'est appliqué actuellement.
      </p>
      <p>
        Le pass est activé après confirmation du paiement réussi. Le paiement actuel est effectué en
        FCFA (XOF) via Paystack. Le site pourra proposer à l'avenir d'autres moyens de paiement,
        devises ou prestataires.
      </p>

      <h2 id="recruteurs">5 bis. Espace recruteur</h2>
      <p>
        L'espace recruteur permet de publier gratuitement une offre d'emploi sur JobRadar. La connexion se fait
        avec un code envoyé à l'adresse e-mail du recruteur. Un compte correspond à une adresse e-mail vérifiée.
      </p>
      <p>
        Ama, l'assistante automatique de JobRadar, peut rédiger l'offre à partir des documents fournis (TDR,
        fiche de poste). Trois rédactions sont offertes par mois et par compte, dans la limite de cinq essais
        par jour. Ce service sert uniquement à publier sur JobRadar. Le recruteur relit et corrige l'offre : il
        reste seul responsable de son contenu.
      </p>
      <p>
        Avant la mise en ligne, un contrôle automatique vérifie notamment qu'aucun argent n'est demandé aux
        candidats. Une offre qui ne respecte pas ces règles est refusée, avec les raisons, et peut être
        corrigée. JobRadar peut retirer une offre ou bloquer un compte en cas d'abus.
      </p>
      <p>
        Pour améliorer Ama, JobRadar conserve le brouillon rédigé par Ama, la version publiée après correction
        et l'avis éventuel du recruteur. Ces éléments sont analysés sans les noms, adresses e-mail, numéros de
        téléphone et liens qu'ils contiennent. Les offres les mieux notées peuvent servir d'exemples de forme,
        anonymisés, pour la rédaction d'autres offres.
      </p>
      <p>
        La mise « À la une » est une option payante, réglée en une fois, sans renouvellement automatique. Son prix
        est affiché avant tout paiement. Elle dure 30 jours : l'offre s'affiche en tête de l'accueil, des
        recherches qui lui correspondent, des pages ville et du fil des candidats connectés, avec le badge « À la
        une ». Garantie : si l'offre gagne moins de 100 vues pendant ces 30 jours, elle reste à la une 15 jours de
        plus, sans frais, une fois par achat. Une vue est l'ouverture de la page de l'offre, comptée une fois par
        visite. À la fin, l'offre reste publiée gratuitement.
      </p>

      <h2 id="etudier-a-l-etranger">5 ter. Pack « Étudier à l'étranger » de CapCarrière</h2>
      {IA_OUVERTE ? null : (
        <p>
          <strong>Ce pack n'est pas en vente pour le moment.</strong> Les règles ci-dessous s'appliqueront à son ouverture. Le
          reste de CapCarrière est gratuit.
        </p>
      )}
      <p>
        Le pack coûte 9 900 FCFA, payés une seule fois. Il donne accès, jusqu'au 30 septembre 2027, à
        la préparation de 7 candidatures en cours au plus, en France, au Canada et en Belgique, avec
        20 textes et 40 séances d'entretien au total. Il comprend un Pass JobRadar de 30 jours. Rien
        ne se renouvelle tout seul.
      </p>
      <p>
        Restent gratuits, sans le pack : la recherche de formations et de bourses, le budget de la première année, la
        fiche pour la famille, l'aperçu du CV, une séance d'entretien de cinq questions et le guide des études. Le pack
        ajoute les textes, les fichiers PDF et Word du CV, les autres séances d'entretien et le suivi des pièces et des
        dépôts.
      </p>
      <p>
        Vous relisez chaque document et vous déposez vous-même vos candidatures. Les textes et
        l'entraînement utilisent une intelligence artificielle et demandent d'avoir 18 ans. Quand une
        école interdit cet usage, aucun texte n'est écrit pour elle. CapCarrière ne garantit ni une
        admission, ni une bourse, ni un visa, et ne donne pas de conseil personnel d'immigration.
      </p>
      <p>
        Les conditions de remboursement sont sur la page <a href="/refund-policy">Remboursement</a>.
      </p>

      <h2>6. Usages interdits</h2>
      <p>
        Sont interdits : la fraude, l'usage abusif du service, toute tentative d'accès non autorisé,
        l'extraction massive non autorisée de données et toute action visant à perturber le service.
      </p>
      <p>
        Go4Job peut suspendre un compte en cas d'usage abusif ou contraire aux présentes conditions.
      </p>

      <h2>7. Propriété intellectuelle</h2>
      <p>
        Les marques, textes, interfaces, éléments graphiques, contenus, fonctionnalités et éléments
        techniques du site sont protégés. Toute reproduction, extraction ou utilisation non
        autorisée est interdite.
      </p>
      <p>
        Vous conservez les droits sur les informations, documents et contenus personnels que vous
        fournissez dans le service.
      </p>

      <h2>8. Responsabilité</h2>
      <p>
        Go4Job fournit un outil d'aide à la recherche d'emploi. Le service peut évoluer, être
        modifié ou interrompu pour maintenance. Go4Job ne peut pas être tenu responsable des
        décisions des recruteurs, des réponses reçues ou non reçues, ni du résultat final de votre
        recherche d'emploi.
      </p>

      <h2>9. Modification du service ou des conditions</h2>
      <p>
        Go4Job peut modifier le service ou les présentes conditions pour les adapter à l'évolution du
        produit, de la loi ou des moyens de paiement. Les changements importants pourront être
        signalés dans le service ou par e-mail.
      </p>

      <h2>10. Contact</h2>
      <p>
        Pour toute question concernant ces conditions, vous pouvez écrire à{" "}
        <a href="mailto:contact@go4jobapp.com">contact@go4jobapp.com</a>.
      </p>
    </div>
  );
}
