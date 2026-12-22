import { useVerifiedRecruiter, VERIFIED_RECRUITER_TEXT } from "../../lib/verifiedRecruiters";
import "./VerifiedRecruiterBadge.css";

type Props = {
  jobId: string | null | undefined;
  /** Affiche la phrase qui explique le badge (fiche d'offre). */
  explain?: boolean;
};

export default function VerifiedRecruiterBadge({ jobId, explain = false }: Props) {
  const verified = useVerifiedRecruiter(jobId);
  if (!verified) return null;
  if (!explain) {
    return (
      <span className="vrb" title={VERIFIED_RECRUITER_TEXT}>
        Recruteur vérifié
      </span>
    );
  }
  return (
    <p className="vrb-line">
      <span className="vrb">Recruteur vérifié</span>
      <span className="vrb-text">
        Son adresse e-mail a été confirmée par un code et son offre a passé le contrôle anti-arnaque de JobRadar avant
        d'être publiée.
      </span>
    </p>
  );
}
