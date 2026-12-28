import { useCallback, useMemo, useState } from "react";
import { departRecent, noterDepart, RETOUR_MS } from "../../lib/applySteps";

// Le temps que l'autre site ou la messagerie s'ouvre : la question attend le retour.
const DELAI_MS = 1200;

/** « As-tu envoyé ta candidature ? » : visible dès que la personne a touché « Postuler » pour cette offre. */
export function useApresPostuler(jobId: string | undefined) {
  const [ouvertPour, setOuvertPour] = useState<string | null>(null);
  const recent = useMemo(() => (jobId ? departRecent(jobId) : false), [jobId]);

  const retour = useMemo(() => (jobId ? departRecent(jobId, RETOUR_MS) : false), [jobId]);

  const partir = useCallback(() => {
    if (!jobId) return;
    noterDepart(jobId);
    window.setTimeout(() => setOuvertPour(jobId), DELAI_MS);
  }, [jobId]);

  const demander = useCallback(() => setOuvertPour(jobId ?? null), [jobId]);

  return { visible: Boolean(jobId) && (recent || ouvertPour === jobId), defiler: retour || ouvertPour === jobId, partir, demander };
}
