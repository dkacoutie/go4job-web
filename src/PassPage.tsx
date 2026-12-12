import { Link } from "react-router-dom";
import PricingPlansBlock from "./components/PricingPlansBlock";
import { usePageMeta } from "./lib/usePageMeta";
import "./ServicesPage.css";

// Le pass ne bloque plus les offres : il donne jusqu'à 30 candidatures prêtes.
export default function PassPage() {
  usePageMeta({
    title: "Pass JobRadar : jusqu'à 30 candidatures prêtes",
    description:
      "Les offres JobRadar sont gratuites. Le pass donne jusqu'à 30 candidatures prêtes pendant sa durée.",
    path: "/pass",
  });
  return (
    <div className="services">
      <header className="services-head">
        <p>
          Une candidature prête par semaine est gratuite. Le pass sert si tu veux postuler à plus
          d'offres. <Link to="/services">Voir tous les services</Link>.
        </p>
      </header>
      <PricingPlansBlock />
    </div>
  );
}
