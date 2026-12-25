import { Link } from "react-router-dom";
import PackEtudesCard from "./components/PackEtudesCard";
import PricingPlansBlock from "./components/PricingPlansBlock";
import { usePageMeta } from "./lib/usePageMeta";
import "./ServicesPage.css";
import "./PassPage.css";

// Page de vente du pass (19/12/2026) : promesse, comparaison gratuit / pass,
// étapes, puis les prix et quelques réponses. Les prix viennent de la base.
export default function PassPage() {
  usePageMeta({
    title: "Pass JobRadar : jusqu'à 30 candidatures prêtes",
    description:
      "Les offres JobRadar sont gratuites. Avec le pass, Ama prépare jusqu'à 30 candidatures : l'adresse du recruteur, l'objet, le message et la relance.",
    path: "/pass",
  });
  return (
    <div className="services pass-page">
      <header className="services-head pass-hero">
        <h1>Postule à beaucoup plus d'offres, sans passer tes soirées à écrire.</h1>
        <p>
          Tu choisis une offre. Ama te prépare l'e-mail de candidature avec l'adresse du recruteur,
          l'objet et sa référence, et un message adapté au poste. Il te reste à le relire et à
          l'envoyer avec ton CV. Sept jours plus tard, elle te prépare la relance.
        </p>
      </header>

      <section className="pass-compare" aria-label="Gratuit ou pass">
        <div className="pass-compare__col">
          <div className="pass-compare__label">Gratuit</div>
          <div className="pass-compare__big">1 candidature prête</div>
          <div className="pass-compare__small">par semaine</div>
        </div>
        <div className="pass-compare__col pass-compare__col--pass">
          <div className="pass-compare__label">Avec le pass</div>
          <div className="pass-compare__big">Jusqu'à 30</div>
          <div className="pass-compare__small">candidatures prêtes</div>
        </div>
      </section>

      <ol className="pass-steps" aria-label="Comment ça marche">
        <li>
          <strong>Choisis ta durée</strong> et paie une seule fois, par Mobile Money ou par carte.
        </li>
        <li>
          <strong>Ton pass s'active</strong> dès que le paiement est confirmé.
        </li>
        <li>
          <strong>Sur chaque offre</strong>, touche « Préparer ma candidature » et Ama s'en occupe.
        </li>
      </ol>

      <PricingPlansBlock />

      <PackEtudesCard />

      <section className="pass-faq" aria-label="Questions fréquentes">
        <h2>Tes questions</h2>
        <details>
          <summary>Le pass se renouvelle-t-il tout seul ?</summary>
          <p>
            Non. Tu paies une fois. À la fin, tu reviens à la formule gratuite et tu gardes ton
            compte, tes alertes et tes offres sauvegardées.
          </p>
        </details>
        <details>
          <summary>Les offres sont-elles payantes ?</summary>
          <p>
            Non. Toutes les offres et les alertes restent gratuites. Le pass sert seulement à
            préparer plus de candidatures.
          </p>
        </details>
        <details>
          <summary>JobRadar me garantit-il un emploi ?</summary>
          <p>
            Non. Ama t'aide à postuler plus vite et plus proprement, et le choix reste celui du
            recruteur. JobRadar ne te demandera jamais d'argent pour obtenir un poste.
          </p>
        </details>
        <details>
          <summary>Et si le paiement ne passe pas ?</summary>
          <p>
            Rien n'est activé et rien n'est débité tant que le paiement n'est pas confirmé. Tu peux
            réessayer, ou <Link to="/contact">nous écrire</Link>. Voir aussi la{" "}
            <Link to="/refund-policy">politique de remboursement</Link>.
          </p>
        </details>
      </section>
    </div>
  );
}
