import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fetchFeaturedOffers, type FeaturedOffer } from "../lib/recruiterOffers";
import "./FeaturedOffers.css";
import VerifiedRecruiterBadge from "./recruiter/VerifiedRecruiterBadge";

// Offres mises « À la une » par leur recruteur. Rien ne s'affiche s'il n'y en a pas.
export default function FeaturedOffers({ countryCode }: { countryCode: string }) {
  const [offres, setOffres] = useState<FeaturedOffer[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetchFeaturedOffers(countryCode).then((r) => {
      if (!cancelled) setOffres(r);
    });
    return () => {
      cancelled = true;
    };
  }, [countryCode]);

  if (offres.length === 0) return null;

  return (
    <section className="une-block" aria-label="Offres à la une">
      <h2>À la une</h2>
      <ul>
        {offres.map((o) => (
          <li key={o.id}>
            <Link to={`/offres/${o.id}`}>
              <strong>{o.title}</strong>
              <VerifiedRecruiterBadge jobId={o.id} />
              <span>{[o.company_name, o.location, o.contract_type].filter(Boolean).join(" · ")}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
