import { Link, useLocation } from "react-router-dom";
import { usePageMeta } from "./lib/usePageMeta";
import { GUIDE_NAME } from "./lib/jobradarVoice";

// Page introuvable : avant, toute adresse inconnue renvoyait sans un mot vers
// l'accueil, ce qui laissait croire qu'un lien partage menait a l'accueil.
export default function NotFoundPage() {
  const location = useLocation();
  usePageMeta({
    title: "Page introuvable",
    description: "Cette page n'existe pas ou plus sur JobRadar.",
    path: location.pathname,
    noindex: true,
  });

  return (
    <section style={{ maxWidth: 560, margin: "48px auto", padding: "0 4px", textAlign: "left" }}>
      <p style={{ margin: 0, fontWeight: 700, color: "var(--leaf-700)" }}>{GUIDE_NAME}</p>
      <h1 style={{ margin: "8px 0 12px", fontFamily: "var(--font-display)", fontSize: 30, lineHeight: 1.15 }}>
        Je ne trouve pas cette page.
      </h1>
      <p style={{ margin: "0 0 24px", lineHeight: 1.6, color: "rgba(15, 23, 42, 0.74)" }}>
        Le lien est peut-être ancien, ou l'offre a été retirée par l'entreprise. Les offres récentes sont toujours
        sur la page des offres.
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
        <Link to="/offres" className="btn btnPrimary">
          Voir les offres
        </Link>
        <Link to="/landing" className="btn">
          Revenir à l'accueil
        </Link>
      </div>
    </section>
  );
}
