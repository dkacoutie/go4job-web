import { usePageMeta } from "./lib/usePageMeta";
import "./App.css";
import { IA_OUVERTE } from "./capcarriere/nouveau/ouverture.ts";

export default function PrivacyPage() {
  usePageMeta({
    title: "Politique de confidentialité",
    description: "Comment JobRadar collecte, utilise et protège tes données personnelles.",
    path: "/privacy",
  });

  return (
    <div className="app-narrow">
      <h1>Politique de confidentialité</h1>
      <p>Dernière mise à jour : décembre 2026</p>

      <h2>1. Données collectées</h2>
      <p>JobRadar peut collecter les données nécessaires au fonctionnement du service :</p>
      <ul>
        <li>données de compte et email ;</li>
        <li>préférences de recherche, poste recherché, localisation ou pays souhaités ;</li>
        <li>niveau d'expérience ;</li>
        <li>CV ou informations professionnelles si vous les fournissez ;</li>
        <li>offres sauvegardées et actions réalisées dans le service ;</li>
        <li>
          données nécessaires au traitement du paiement, sans stockage complet des informations de
          carte bancaire par JobRadar.
        </li>
      </ul>

      <h2>2. Finalités d'utilisation</h2>
      <p>Ces données sont utilisées pour :</p>
      <ul>
        <li>fournir le service JobRadar ;</li>
        <li>personnaliser les offres affichées ;</li>
        <li>gérer votre compte ;</li>
        <li>activer les pass après paiement ;</li>
        <li>assurer le support ;</li>
        <li>sécuriser le service ;</li>
        <li>améliorer l'expérience utilisateur.</li>
      </ul>

      <h2>3. Prestataires techniques</h2>
      <p>
        Go4Job s'appuie sur des prestataires nécessaires au fonctionnement du service, notamment
        Netlify pour l'hébergement frontend, Supabase pour le backend et la base de données,
        Paystack pour le paiement actuel, ainsi que des prestataires email ou support si nécessaire.
      </p>
      <p>
        Pour analyser votre CV et préparer vos candidatures, le texte de votre CV et celui de l'offre sont
        lus par un service d'intelligence artificielle (Google Gemini). Votre nom, votre e-mail, votre
        téléphone, vos liens et votre adresse sont retirés avant l'envoi. Le résultat vous est montré : vous
        le relisez, et c'est vous qui décidez de l'envoyer.
      </p>
      <h3>« Étudier à l'étranger » sur CapCarrière</h3>
      {IA_OUVERTE ? null : (
        <p>
          Les textes et l'entraînement à l'entretien avec l'IA ne sont pas ouverts pour le moment : aucune de vos réponses
          n'est transmise à une IA depuis cette partie du site. Les deux derniers points s'appliqueront à leur ouverture.
        </p>
      )}
      <ul>
        <li>
          Vos réponses au parcours, votre CV, vos textes, vos notes et votre nationalité sont gardés
          sur votre appareil. Un bulletin ou un CV que vous faites lire est lu sur votre appareil.
        </li>
        <li>
          Si vous avez un compte, la liste de vos écoles, l'état de vos pièces, vos dates de dépôt et
          les réponses des écoles y sont aussi gardés. Vous pouvez tout effacer depuis votre dossier.
        </li>
        <li>
          Quand vous demandez un texte ou un retour sur l'entretien, votre parcours est lu par
          l'IA d'OpenAI, aux États-Unis, après retrait des informations citées plus haut. OpenAI indique ne
          pas s'en servir pour entraîner ses modèles et garder ses journaux de sécurité 30 jours au plus,
          sauf obligation légale. Un détail inhabituel peut rester : relisez avant d'envoyer. Il faut avoir
          18 ans.
        </li>
        <li>
          La réponse à voix haute est transformée en texte par votre navigateur ou votre téléphone,
          selon les règles de son éditeur. CapCarrière ne reçoit que le texte.
        </li>
      </ul>

      <h2>4. Partage des données</h2>
      <p>
        JobRadar ne vend pas vos données personnelles. Le partage est limité aux prestataires
        nécessaires au fonctionnement du service ou aux situations où la loi l'exige.
      </p>

      <h2>5. Sécurité</h2>
      <p>
        Go4Job met en place des mesures raisonnables de sécurité technique et organisationnelle pour
        protéger les données, limiter les accès aux informations nécessaires et sécuriser les
        communications lorsque cela est applicable.
      </p>

      <h2>6. Cookies et mesure d'audience</h2>
      <p>
        Le site utilise des cookies et technologies similaires strictement nécessaires au fonctionnement
        du service, notamment pour la session, la sécurité et les préférences. Ceux-ci ne nécessitent pas
        votre consentement.
      </p>
      <p>
        JobRadar utilise aussi, uniquement avec votre accord préalable, des outils de mesure d'audience
        et de suivi publicitaire (Google Analytics, Meta Pixel) afin de comprendre l'usage du site et
        l'efficacité de ses campagnes. Ces outils peuvent traiter des informations techniques limitées,
        comme les pages consultées, le navigateur, l'appareil ou des événements de conversion.
      </p>
      <p>
        Un bandeau de consentement vous permet d'accepter ou de refuser ces outils dès votre première
        visite, les deux choix étant proposés au même niveau. Vous pouvez modifier votre choix à tout
        moment via le lien « Gérer les cookies » dans le pied de page du site.
      </p>

      <h2>7. Droits utilisateurs</h2>
      <p>
        Vous pouvez demander l'accès à vos données, leur correction, leur suppression, ou demander
        une opposition ou une limitation lorsque cela est applicable. Pour exercer vos droits,
        écrivez à <a href="mailto:contact@go4jobapp.com">contact@go4jobapp.com</a>.
      </p>

      <h2>8. Conservation</h2>
      <p>
        Les données sont conservées pendant la durée nécessaire au service. Certaines données peuvent
        être conservées plus longtemps pour des obligations légales, la sécurité, la preuve ou la
        gestion des paiements.
      </p>

      <h2>9. Contact</h2>
      <p>
        Pour toute question sur cette politique ou sur vos données personnelles, contactez{" "}
        <a href="mailto:contact@go4jobapp.com">contact@go4jobapp.com</a>.
      </p>
    </div>
  );
}
