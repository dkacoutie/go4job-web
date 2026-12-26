import { useState } from "react";
import { useSession } from "./lib/useSession";
import { markWantsApplication } from "./lib/wantsApplication";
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
  const { session } = useSession();
  const [fromPrice, setFromPrice] = useState<string | null>(null);
  usePageMeta({
    title: "Pass JobRadar : Ama écrit ta candidature",
    description:
      "Les offres sont gratuites. Avec le Pass, Ama écrit pour toi 30 candidatures en 30 jours. Tu relis, tu joins ton CV, tu envoies.",
    path: "/pass",
  });
  return (
    <div className="services pass-page">
      <header className="services-head pass-hero">
        <h1>Tu choisis l'offre. {GUIDE_NAME} écrit ta candidature.</h1>
        <p>Tu relis, tu ajoutes ton CV, tu envoies.</p>
      </header>

      <section className="pass-start" aria-label="Gratuit ou avec le Pass">
        <p>
          <strong>Gratuit :</strong> 1 candidature écrite par semaine
        </p>
        <p>
          <strong>Avec le Pass :</strong> 30 candidatures écrites{fromPrice ? `, dès ${fromPrice}` : ""}
        </p>
        <Link
          className="btn btnPrimary btnLg"
          to={session ? "/jobradar/feed" : "/offres?candidature=1"}
          onClick={markWantsApplication}
        >
          Commencer gratuitement
        </Link>
      </section>

      <PricingPlansBlock title="" subtitle="Tu paies une seule fois. Rien ne se renouvelle tout seul." onFromPrice={setFromPrice} />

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
          <summary>30 candidatures, c'est pour combien de temps ?</summary>
          <p>
            Le Pass 7 jours te laisse 7 jours pour utiliser tes 30 candidatures, le Pass 30 jours t'en laisse 30. Avec le Pass 90 jours, tu en as 30 par période de 30 jours, donc 90 en tout. La candidature gratuite de la semaine compte dans les 30.
          </p>
        </details>
        <details>
          <summary>Je dois payer pour lire les offres ?</summary>
          <p>
            Non, jamais. Lire, postuler et recevoir les offres par e-mail, c'est gratuit. Avec le Pass, Ama écrit plus de candidatures pour toi.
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
