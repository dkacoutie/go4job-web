import { Link } from "react-router-dom";
import { GUIDE_NAME } from "./lib/jobradarVoice";
import PackEtudesCard from "./components/PackEtudesCard";
import PricingPlansBlock from "./components/PricingPlansBlock";
import { usePageMeta } from "./lib/usePageMeta";
import "./ServicesPage.css";
import "./PassPage.css";

// Page de vente du pass (19/12/2026) : promesse, comparaison gratuit / pass,
// étapes, puis les prix et quelques réponses. Les prix viennent de la base.
export default function PassPage() {
  usePageMeta({
    title: "Pass JobRadar : Ama écrit tes e-mails aux recruteurs",
    description:
      "Les offres sont gratuites. Avec le Pass, Ama écrit pour toi 30 e-mails aux recruteurs en 30 jours. Tu relis, tu joins ton CV, tu envoies.",
    path: "/pass",
  });
  return (
    <div className="services pass-page">
      <header className="services-head pass-hero">
        <h1>{GUIDE_NAME} écrit, tu envoies.</h1>
      </header>

      <section className="pass-compare" aria-label="Gratuit ou avec le Pass">
        <div className="pass-compare__col">
          <div className="pass-compare__label">Gratuit</div>
          <div className="pass-compare__big">1 e-mail</div>
          <div className="pass-compare__small">au recruteur, par semaine</div>
        </div>
        <div className="pass-compare__col pass-compare__col--pass">
          <div className="pass-compare__label">Avec le Pass</div>
          <div className="pass-compare__big">30 e-mails</div>
          <div className="pass-compare__small">aux recruteurs, en 30 jours</div>
        </div>
      </section>

      <PricingPlansBlock title="" subtitle="Tu paies une seule fois. Rien ne se renouvelle tout seul." />

      <ol className="pass-steps" aria-label="Comment ça marche">
        <li>Choisis une offre.</li>
        <li>{GUIDE_NAME} écrit ton e-mail au recruteur.</li>
        <li>Relis, joins ton CV, envoie.</li>
      </ol>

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
          <summary>30 e-mails, c'est pour combien de temps ?</summary>
          <p>
            30 e-mails sur 30 jours, au maximum. Le Pass 7 jours te laisse 7 jours pour les utiliser. Avec le Pass 90 jours, tu en as 30 tous les 30 jours. L'e-mail gratuit de la semaine compte dans les 30.
          </p>
        </details>
        <details>
          <summary>Je dois payer pour lire les offres ?</summary>
          <p>
            Non, jamais. Lire, postuler et recevoir les offres par e-mail, c'est gratuit. Avec le Pass, Ama écrit plus d'e-mails aux recruteurs pour toi.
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
