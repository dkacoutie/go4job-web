import type { RegionLock } from "../../lib/regionLock";
import { employerSearchUrl } from "../../lib/regionLock";
import "./RegionLockNotice.css";

// Prévient, avant le clic, que le site d'origine réserve le bouton Postuler
// aux visiteurs d'un pays.
export function RegionLockNotice({
  lock,
  title,
  company,
  compact = false,
}: {
  lock: RegionLock;
  title: string | null | undefined;
  company: string | null | undefined;
  compact?: boolean;
}) {
  return (
    <div className={`rlock ${compact ? "rlock--compact" : ""}`} role="note">
      <p className="rlock-title">Le bouton Postuler s’ouvre seulement depuis : {lock.country}</p>
      <p className="rlock-text">
        Cette offre vient {/^[aeiouy]/i.test(lock.source) ? "d’" : "de "}
        {lock.source}, qui ne laisse postuler que les personnes qui se trouvent dans ce pays. Ailleurs, sa page
        affiche « Sorry, this job is not available in your region ». Si tu n’y es pas, cherche l’annonce chez
        l’employeur : elle y est souvent publiée aussi.
      </p>
      <a
        className="btn btnGhost rlock-btn"
        href={employerSearchUrl(title, company)}
        target="_blank"
        rel="noopener noreferrer nofollow"
      >
        Chercher l’offre chez l’employeur
      </a>
    </div>
  );
}

export function RegionLockChip({ lock }: { lock: RegionLock }) {
  return (
    <span className="rlock-chip" title={`Le site d'origine ouvre cette offre seulement depuis : ${lock.country}`}>
      Postuler depuis : {lock.country}
    </span>
  );
}
