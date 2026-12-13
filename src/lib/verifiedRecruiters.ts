import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";

// Badge « Recruteur vérifié » : offre déposée dans l'espace recruteur par un
// compte dont l'e-mail a été confirmé par un code, et passée par le contrôle
// anti-arnaque avant publication. La base décide (fonction
// jobradar_recruteurs_verifies) ; ici on regroupe les demandes d'une même
// page en un seul appel et on garde la réponse le temps de la visite.

export const VERIFIED_RECRUITER_TEXT =
  "Recruteur vérifié : son adresse e-mail a été confirmée par un code et son offre a passé le contrôle anti-arnaque de JobRadar avant d'être publiée.";

const known = new Map<string, boolean>();
const waiting = new Map<string, Array<(v: boolean) => void>>();
let timer: ReturnType<typeof setTimeout> | null = null;

function flush() {
  timer = null;
  const ids = Array.from(waiting.keys());
  const callbacks = new Map(waiting);
  waiting.clear();
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    void supabase.rpc("jobradar_recruteurs_verifies", { p_job_ids: chunk }).then(
      ({ data, error }) => {
        const ok = new Set(error || !Array.isArray(data) ? [] : (data as unknown[]).map(String));
        for (const id of chunk) {
          const v = ok.has(id);
          if (!error) known.set(id, v);
          callbacks.get(id)?.forEach((cb) => cb(v));
        }
      },
      () => chunk.forEach((id) => callbacks.get(id)?.forEach((cb) => cb(false))),
    );
  }
}

function lookup(id: string): Promise<boolean> {
  const cached = known.get(id);
  if (cached !== undefined) return Promise.resolve(cached);
  return new Promise((resolve) => {
    const list = waiting.get(id) ?? [];
    list.push(resolve);
    waiting.set(id, list);
    if (!timer) timer = setTimeout(flush, 30);
  });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Vrai si l'offre vient d'un recruteur vérifié. Faux tant que la réponse n'est pas arrivée. */
export function useVerifiedRecruiter(jobId: string | null | undefined): boolean {
  const [verified, setVerified] = useState(() => (jobId ? known.get(jobId) === true : false));
  useEffect(() => {
    if (!jobId || !UUID.test(jobId)) {
      setVerified(false);
      return;
    }
    let alive = true;
    void lookup(jobId).then((v) => {
      if (alive) setVerified(v);
    });
    return () => {
      alive = false;
    };
  }, [jobId]);
  return verified;
}
