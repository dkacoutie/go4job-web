import { usePageMeta } from "./lib/usePageMeta";
import "./App.css";

export default function PrivacyPage() {
  usePageMeta({
    title: "Politique de confidentialité",
    description: "Comment JobRadar collecte, utilise et protège tes données personnelles.",
    path: "/privacy",
  });

  return (
    <div className="app-narrow">
      <h1>Politique de confidentialité</h1>
      <p>Dernière mise à jour : 28 décembre 2026</p>

      <h2>1. Données collectées</h2>
      <p>JobRadar peut collecter les données nécessaires au fonctionnement du service :</p>
      <ul>
        <li>données de compte : adresse e-mail ou numéro de téléphone ;</li>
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
        Nos e-mails passent par deux prestataires. Resend envoie notamment l'e-mail de bienvenue et les
        alertes d'offres. Brevo envoie les messages d'Ama, l'assistante de JobRadar, et les rappels de
        paiement. Ils reçoivent votre adresse e-mail et le contenu du message à envoyer.
      </p>
      <p>
        Si vous ouvrez un compte avec votre numéro, il sert à vous connecter et à recevoir les messages d'Ama
        sur WhatsApp. Ces messages passent par WhatsApp (société Meta), qui reçoit votre numéro et le contenu
        du message. Ama ne vous écrit qu'après votre premier message, et vous arrêtez en répondant STOP. Si
        vous activez WhatsApp sur un compte ouvert avec une adresse e-mail, ce numéro sert aussi à vous
        connecter.
      </p>
      <p>
        Pour analyser votre CV et préparer vos candidatures, le texte de votre CV et celui de l'offre sont
        lus par un service d'intelligence artificielle (Google Gemini). Votre nom, votre e-mail, votre
        téléphone, vos liens et votre adresse sont retirés avant l'envoi. Le résultat vous est montré : vous
        le relisez, et c'est vous qui décidez de l'envoyer.
      </p>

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
      <h3 id="suivi-emails">Ouvertures et clics dans nos e-mails</h3>
      <p>
        Les e-mails envoyés par Brevo contiennent une image invisible et des liens qui passent par Brevo.
        Quand vous ouvrez le message ou suivez un lien, Brevo l'enregistre avec la date, votre adresse
        e-mail et votre adresse IP. Cet enregistrement sert à mesurer les ouvertures et les clics de nos
        envois. JobRadar ne l'utilise pas pour choisir les offres qui vous sont proposées. Les e-mails
        envoyés par Resend ne contiennent pas ce suivi.
      </p>
      <p>
        Pour ne plus recevoir les e-mails suivis par Brevo, utilisez le lien de désinscription placé en bas
        de chacun d'eux. Si votre messagerie bloque l'affichage des images, l'ouverture n'est pas
        enregistrée, mais les clics le restent. Vous pouvez aussi demander l'effacement de ces
        enregistrements à <a href="mailto:contact@go4jobapp.com">contact@go4jobapp.com</a>.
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
