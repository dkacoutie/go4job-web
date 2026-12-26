import { useEffect, useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { supabase } from "./lib/supabaseClient";
import { useSession } from "./lib/useSession";
import {
  EMPTY_JOBRADAR_ONBOARDING,
  mergeJobRadarOnboardingState,
  normalizeJobRadarOnboardingState,
  type JobRadarOnboardingState,
} from "./lib/jobradarOnboarding";
import { activateOnboardingAlert } from "./lib/onboardingAlert";
import { clearPendingAlert, readPendingAlert, trackFunnel } from "./lib/quickAlert";
import { trackAlertCreated } from "./lib/analytics";
import { GUIDE_AVATAR_URL } from "./lib/jobradarVoice";

// /jobradar/alerte-creee (19/12/2026) : juste après l'inscription, crée
// l'alerte demandée sur la page d'offres, enregistre le métier dans le profil
// (pour ne pas reposer la question), puis ouvre le fil d'offres du métier.

export default function QuickAlertFinishPage() {
  const { session, loading } = useSession();
  const navigate = useNavigate();
  const started = useRef(false);
  const [message, setMessage] = useState("Ama crée ton alerte…");

  useEffect(() => {
    if (loading || !session?.user || started.current) return;
    started.current = true;

    const pending = readPendingAlert();
    const keyword = pending?.keyword ?? "";

    // Compte Google tout juste créé : l'inscription par e-mail est déjà
    // comptée sur la page d'inscription, celle-ci se compte ici.
    const user = session.user;
    const createdAt = user.created_at ? new Date(user.created_at).getTime() : 0;
    if (pending && user.app_metadata?.provider === "google" && Date.now() - createdAt < 10 * 60 * 1000) {
      trackFunnel("compte_cree");
    }

    void (async () => {
      if (!keyword) {
        clearPendingAlert();
        navigate("/jobradar/onboarding", { replace: true });
        return;
      }

      try {
        const { data } = await supabase
          .from("profiles")
          .select("jobradar_onboarding")
          .eq("user_id", session.user.id)
          .maybeSingle();
        const current = normalizeJobRadarOnboardingState(
          ((data as { jobradar_onboarding?: JobRadarOnboardingState | null } | null)?.jobradar_onboarding ??
            EMPTY_JOBRADAR_ONBOARDING) as JobRadarOnboardingState
        );
        if (!(current.profile?.desiredRole ?? "").trim()) {
          const next = mergeJobRadarOnboardingState(current, {
            profile: {
              desiredRole: keyword,
              ...(pending?.country ? { countryCodes: [pending.country] } : {}),
            },
          });
          await supabase.from("profiles").upsert({ user_id: session.user.id, jobradar_onboarding: next }, { onConflict: "user_id" });
        }
      } catch {
        // le profil se complètera plus tard, l'alerte passe d'abord
      }

      const alert = await activateOnboardingAlert({
        desiredRole: keyword,
        countryCodes: pending?.country ? [pending.country] : [],
        alertDrafts: [],
        frequency: "daily",
      });
      clearPendingAlert();

      if (alert) {
        trackFunnel("alerte_creee");
        trackAlertCreated({ hasCountryFilter: Boolean(pending?.country), frequency: "daily", channel: "email", source: "onboarding" });
        setMessage("Ton alerte est prête.");
      }

      const params = new URLSearchParams({ q: keyword, source: "onboarding" });
      if (alert) params.set("alerte", "creee");
      navigate(`/jobradar/feed?${params.toString()}`, { replace: true });
    })();
  }, [loading, session, navigate]);

  if (!loading && !session) return <Navigate to="/auth?inscription=1" replace />;

  return (
    <div style={{ minHeight: "60vh", display: "grid", placeItems: "center", padding: 24 }}>
      <div style={{ display: "grid", justifyItems: "center", gap: 12, textAlign: "center" }}>
        <img src={GUIDE_AVATAR_URL} alt="" width={56} height={56} style={{ borderRadius: "50%" }} />
        <p style={{ margin: 0, fontWeight: 700 }} aria-live="polite">
          {message}
        </p>
      </div>
    </div>
  );
}
