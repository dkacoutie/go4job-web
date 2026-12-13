import { Link } from "react-router-dom";
import { formatContract, formatRelativeDate, formatSalary } from "../../lib/publicJobFormat";
import type { PublicJobPreview } from "../../lib/publicJobsPreview";
import { trackSelectContent } from "../../lib/analytics";
import "./PublicJobCard.css";
import VerifiedRecruiterBadge from "../recruiter/VerifiedRecruiterBadge";

type Props = {
  job: PublicJobPreview & { source_name?: string | null };
  compact?: boolean;
};

export default function PublicJobCard({ job, compact = false }: Props) {
  const salary = formatSalary(job);
  const contract = formatContract(job.contract_type);
  const when = formatRelativeDate(job.posted_at);
  const place = job.location?.trim() || null;

  return (
    <Link
      to={`/offres/${job.id}`}
      className={`pjCard${compact ? " pjCard--compact" : ""}`}
      onClick={() => trackSelectContent({ itemId: job.id })}
    >
      <div className="pjCard__top">
        <h3 className="pjCard__title">{job.title ?? "Offre d'emploi"}</h3>
        {when && <span className="pjCard__when">{when}</span>}
      </div>
      <p className="pjCard__company">{job.company_name ?? "Entreprise non précisée"}</p>
      <VerifiedRecruiterBadge jobId={job.id} />
      <div className="pjCard__tags">
        {place && <span className="pjCard__tag">{place}</span>}
        {contract && <span className="pjCard__tag pjCard__tag--contract">{contract}</span>}
        {salary && <span className="pjCard__tag pjCard__tag--salary">{salary}</span>}
      </div>
      {job.source_name && <p className="pjCard__source">Source : {job.source_name}</p>}
    </Link>
  );
}
