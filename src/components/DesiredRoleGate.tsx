import { useCallback, useEffect, useId, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { JobRadarBrand } from "./PublicHeader";
import { useSession } from "../lib/useSession";
import { supabase } from "../lib/supabaseClient";
import {
  EMPTY_JOBRADAR_ONBOARDING,
  mergeJobRadarOnboardingState,
  normalizeJobRadarOnboardingState,
  type JobRadarOnboardingState,
} from "../lib/jobradarOnboarding";
import "./DesiredRoleGate.css";
import PageLoader from "./ui/PageLoader";
import { useMetierReferentiel } from "../lib/metiersReferentiel";

type ProfileRow = {
  jobradar_onboarding?: JobRadarOnboardingState | null;
};

function normalizeDesiredRole(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function buildOnboardingFeedHref(desiredRole: string) {
  const role = normalizeDesiredRole(desiredRole);
  if (!role) return "/jobradar/feed";
  const params = new URLSearchParams({ q: role, source: "onboarding" });
  return `/jobradar/feed?${params.toString()}`;
}

function GateLoader() {
  return (
    <PageLoader label="On prépare ton espace…" />
  );
}

export default function DesiredRoleGate({ children }: { children: ReactNode }) {
  const { session, loading: sessionLoading } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const isAdminPath = location.pathname.startsWith("/admin");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [desiredRoleInput, setDesiredRoleInput] = useState("");
  const metierListId = useId();
  const metiers = useMetierReferentiel(desiredRoleInput);
  const [onboardingState, setOnboardingState] = useState<JobRadarOnboardingState>(EMPTY_JOBRADAR_ONBOARDING);

  const currentDesiredRole = useMemo(
    () => normalizeDesiredRole(onboardingState.profile?.desiredRole ?? ""),
    [onboardingState.profile?.desiredRole]
  );

  const needsDesiredRole = currentDesiredRole.length === 0;

  const loadDesiredRole = useCallback(async () => {
    if (!session?.user?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    const { data, error } = await supabase
      .from("profiles")
      .select("jobradar_onboarding")
      .eq("user_id", session.user.id)
      .maybeSingle();

    if (error) {
      setErrorMsg("Une erreur temporaire est survenue. Réessaie dans quelques instants.");
      setLoading(false);
      return;
    }

    const profile = (data as ProfileRow | null) ?? null;
    const nextOnboarding = normalizeJobRadarOnboardingState(profile?.jobradar_onboarding ?? EMPTY_JOBRADAR_ONBOARDING);

    setOnboardingState(nextOnboarding);
    setDesiredRoleInput(nextOnboarding.profile?.desiredRole ?? "");
    setLoading(false);
  }, [session?.user?.id]);

  useEffect(() => {
    if (sessionLoading || isAdminPath) return;
    void loadDesiredRole();
  }, [sessionLoading, isAdminPath, loadDesiredRole]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session?.user?.id || saving) return;

    const nextDesiredRole = normalizeDesiredRole(desiredRoleInput);
    if (!nextDesiredRole) {
      setErrorMsg("Renseigne le poste recherché pour continuer.");
      return;
    }

    setSaving(true);
    setErrorMsg(null);

    const nextOnboarding = mergeJobRadarOnboardingState(onboardingState, {
      profile: {
        desiredRole: nextDesiredRole,
      },
    });

    const { error } = await supabase
      .from("profiles")
      .upsert(
        {
          user_id: session.user.id,
          jobradar_onboarding: nextOnboarding,
        },
        { onConflict: "user_id" }
      );

    setSaving(false);

    if (error) {
      setErrorMsg("Une erreur temporaire est survenue. Réessaie dans quelques instants.");
      return;
    }

    setOnboardingState(nextOnboarding);
    setDesiredRoleInput(nextDesiredRole);

    navigate(buildOnboardingFeedHref(nextDesiredRole), { replace: true });
  }

  if (isAdminPath) {
    return <>{children}</>;
  }

  if (sessionLoading || loading) {
    return <GateLoader />;
  }

  if (!needsDesiredRole) {
    return <>{children}</>;
  }

  return (
    <div className="desiredRoleGate">
      <div className="desiredRoleGate__panel">
        <JobRadarBrand />
        <div className="desiredRoleGate__eyebrow">Bienvenue sur JobRadar</div>
        <h1 className="desiredRoleGate__title">Quel poste cherches-tu ?</h1>
        <p className="desiredRoleGate__body">
          Écris ton métier : je te montre tout de suite les offres qui y correspondent.
        </p>

        <form className="desiredRoleGate__form" onSubmit={handleSubmit}>
          <label className="desiredRoleGate__field">
            Poste recherché
            <input
              className="desiredRoleGate__input"
              value={desiredRoleInput}
              onChange={(event) => setDesiredRoleInput(event.target.value)}
              placeholder="Ex. : comptable, chauffeur, infirmière"
              autoFocus
              autoComplete="organization-title"
              spellCheck={false}
              list={metierListId}
            />
          </label>
          <datalist id={metierListId}>
            {metiers.suggestions.map((metier) => (
              <option key={metier} value={metier} />
            ))}
          </datalist>

          {errorMsg ? <div className="desiredRoleGate__error">{errorMsg}</div> : null}

          <button className="desiredRoleGate__submit" type="submit" disabled={saving}>
            {saving ? "Un instant…" : "Voir mes offres"}
          </button>
        </form>
      </div>
    </div>
  );
}
