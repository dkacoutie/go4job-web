import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fetchFeaturedOffers, type FeaturedOffer } from "../lib/recruiterOffers";
import "./FeaturedOffers.css";
import VerifiedRecruiterBadge from "./recruiter/VerifiedRecruiterBadge";

// Offres mises « À la une » par leur recruteur (option payante de l'espace
// recruteur, 7 jours). Affichées en tête de l'accueil, de la page des offres,
// des pages pays et ville, et du fil connecté. Rien ne s'affiche s'il n'y en a pas.
export default function FeaturedOffers({
  countryCode,
  countries,
  compact = false,
  query = "",
}: {
  /** Code pays (CI, FR…), comme sur la page des offres. */
  countryCode?: string;
  /** Libellés de pays (pages pays/ville), si on les a déjà. */
  countries?: string[];
  /** Variante plus serrée pour le fil connecté. */
  compact?: boolean;
  /** Recherche en cours : on ne garde que les offres à la une qui y répondent. */
  query?: string;
}) {
  const [offres, setOffres] = useState<FeaturedOffer[]>([]);
  const cle = (countries && countries.length ? countries : [countryCode || "CI"]).join("|");

  useEffect(() => {
    let cancelled = false;
    fetchFeaturedOffers(cle.split("|")).then((r) => {
      if (!cancelled) setOffres(r);
    });
    return () => {
      cancelled = true;
    };
  }, [cle]);

  const visibles = query.trim() ? offres.filter((o) => repondA(o, query)) : offres;
  if (visibles.length === 0) return null;

  return (
    <section className={`une-block${compact ? " une-block--compact" : ""}`} aria-labelledby="une-block-title">
      <div className="une-block__head">
        <h2 id="une-block-title">À la une</h2>
        <p>Des recruteurs vérifiés qui embauchent en ce moment</p>
      </div>
      <ul>
        {visibles.map((o) => (
          <li key={o.id}>
            <Link to={`/offres/${o.id}`} className="une-card">
              <span className="une-card__pill">À la une</span>
              <strong className="une-card__title">{o.title}</strong>
              <VerifiedRecruiterBadge jobId={o.id} />
              <span className="une-card__meta">
                {[o.company_name, o.location, o.contract_type].filter(Boolean).join(" · ")}
              </span>
              <span className="une-card__cta">Voir l'offre</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function normaliser(v: string) {
  return v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

// Une offre à la une répond à la recherche si l'un des mots cherchés (3 lettres
// ou plus) se trouve dans son intitulé, son entreprise ou son lieu.
function repondA(o: FeaturedOffer, query: string) {
  const texte = normaliser([o.title, o.company_name, o.location, o.contract_type].filter(Boolean).join(" "));
  const mots = normaliser(query).split(/[^a-z0-9]+/).filter((m) => m.length >= 3);
  if (mots.length === 0) return true;
  return mots.some((m) => texte.includes(m));
}
