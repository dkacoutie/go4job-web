import { Link } from "react-router-dom";
import { cleanJobTitle, formatContract, formatRelativeDate, formatSalary } from "../../lib/publicJobFormat";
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
  // Certaines sources envoient une zone technique (« AFRICA_WEST ») au lieu
  // d'une ville : on ne l'affiche pas (19/12/2026).
  const rawPlace = job.location?.trim() || null;
  const place = /^(global|worldwide|anywhere|remote)$/i.test(rawPlace ?? "")
    ? "Télétravail"
    : rawPlace && !/^[A-Z]+(_[A-Z]+)+$/.test(rawPlace)
      ? rawPlace
      : null;
  const { title, company } = cleanJobTitle(job.title, job.company_name);

  return (
    <Link
      to={`/offres/${job.id}`}
      className={`pjCard${compact ? " pjCard--compact" : ""}`}
      onClick={() => trackSelectContent({ itemId: job.id })}
    >
      <div className="pjCard__top">
        <h3 className="pjCard__title">{title}</h3>
        {when && <span className="pjCard__when">{when}</span>}
      </div>
      {company && <p className="pjCard__company">{company}</p>}
      <VerifiedRecruiterBadge jobId={job.id} />
      <div className="pjCard__tags">
        {place && <span className="pjCard__tag">{place}</span>}
        {contract && <span className="pjCard__tag pjCard__tag--contract">{contract}</span>}
        {salary && <span className="pjCard__tag pjCard__tag--salary">{salary}</span>}
      </div>
    </Link>
  );
}
