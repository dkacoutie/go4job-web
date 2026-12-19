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
    <section className="jr-notFound">
      <img src="/ama/ama-avatar.webp?v=5" alt="" width={64} height={64} className="jr-notFound__ama" />
      <p className="jr-eyebrow">{GUIDE_NAME}, l'assistante de JobRadar</p>
      <h1 className="jr-title">Je ne trouve pas cette page.</h1>
      <p className="jr-lead">
        Le lien est peut-être ancien, ou l'offre a été retirée par l'entreprise. Les offres récentes t'attendent
        sur la page des offres.
      </p>
      <div className="jr-notFound__actions">
        <Link to="/offres" className="btn btnPrimary btnLg">
          Voir les offres du jour
        </Link>
        <Link to="/" className="btn btnLg">
          Revenir à l'accueil
        </Link>
      </div>
    </section>
  );
}
