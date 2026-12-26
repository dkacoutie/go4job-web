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
      "Les offres JobRadar sont gratuites. Avec le pass, Ama prépare jusqu'à 30 candidatures : l'objet, le message adapté au poste et la relance.",
    path: "/pass",
  });
  return (
    <div className="services pass-page">
      <header className="services-head pass-hero">
        <h1>Jusqu'à 30 candidatures prêtes à envoyer</h1>
        <p>
          Tu choisis l'offre. Ama écrit l'e-mail pour le recruteur, avec l'objet et un message adapté au poste. Tu relis, tu ajoutes ton CV, tu envoies. Sept jours après, ta relance est prête.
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
          <summary>Est-ce que je vais encore payer le mois prochain ?</summary>
          <p>
            Non. Tu paies une fois. À la fin, tu gardes ton compte, tes alertes et tes candidatures, et tu continues gratuitement.
          </p>
        </details>
        <details>
          <summary>Je dois payer pour lire les offres ?</summary>
          <p>
            Non, jamais. Lire, postuler et recevoir les offres par e-mail, c'est gratuit. Le pass sert à préparer plus de candidatures.
          </p>
        </details>
        <details>
          <summary>Est-ce que je suis sûr d'avoir un emploi ?</summary>
          <p>
            Non, et méfie-toi de ceux qui le promettent. Ama t'aide à postuler vite et bien, le recruteur choisit.
          </p>
        </details>
        <details>
          <summary>Et si le paiement ne passe pas ?</summary>
          <p>
            Si rien n'est débité, réessaie. Si l'argent est parti de ton téléphone, ne paie pas une deuxième fois : <Link to="/contact">écris-nous</Link>, on retrouve ton paiement. Voir aussi la{" "}
            <Link to="/refund-policy">politique de remboursement</Link>.
          </p>
        </details>
      </section>
    </div>
  );
}
