import { useCallback, useEffect, useId, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { JobRadarBrand } from "./PublicHeader";
import { useSession } from "../lib/useSession";
import { supabase } from "../lib/supabaseClient";
import { sansEmail } from "../lib/compteNumero";
import {
  EMPTY_JOBRADAR_ONBOARDING,
  mergeJobRadarOnboardingState,
  ONBOARDING_COUNTRY_OPTIONS,
  normalizeJobRadarOnboardingState,
  type JobRadarOnboardingState,
} from "../lib/jobradarOnboarding";
import { activateOnboardingAlert } from "../lib/onboardingAlert";
import { trackAlertCreated } from "../lib/analytics";
import { isKnownCity, suggestCountryCode } from "../lib/publicCountries";
import { readRoleHint, trackFunnel } from "../lib/quickAlert";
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
  const [countryCode, setCountryCode] = useState(() => {
    const suggested = suggestCountryCode();
    return ONBOARDING_COUNTRY_OPTIONS.some((option) => option.code === suggested) ? (suggested as string) : "";
  });
  const metierListId = useId();
  const metiers = useMetierReferentiel(desiredRoleInput);
  const [onboardingState, setOnboardingState] = useState<JobRadarOnboardingState>(EMPTY_JOBRADAR_ONBOARDING);

  const currentDesiredRole = useMemo(
    () => normalizeDesiredRole(onboardingState.profile?.desiredRole ?? ""),
    [onboardingState.profile?.desiredRole]
  );

  const parNumero = sansEmail(session?.user);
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
      setErrorMsg("Ça n'a pas marché cette fois. Réessaie dans une minute.");
      setLoading(false);
      return;
    }

    const profile = (data as ProfileRow | null) ?? null;
    const nextOnboarding = normalizeJobRadarOnboardingState(profile?.jobradar_onboarding ?? EMPTY_JOBRADAR_ONBOARDING);

    setOnboardingState(nextOnboarding);
    setDesiredRoleInput(nextOnboarding.profile?.desiredRole || readRoleHint());
    setLoading(false);
  }, [session?.user?.id]);

  useEffect(() => {
    if (sessionLoading || isAdminPath) return;
    void loadDesiredRole();
  }, [sessionLoading, isAdminPath, loadDesiredRole]);

  // Constat du 25/12/2026 : la moitié des inscrits passés par cet écran
  // n'avaient aucune alerte. L'alerte se crée ici, en même temps que le métier.
  // Le bouton principal l'annonce, le second lien permet de s'en passer.
  async function save(withAlert: boolean) {
    if (!session?.user?.id || saving) return;

    const nextDesiredRole = normalizeDesiredRole(desiredRoleInput);
    if (!nextDesiredRole) {
      setErrorMsg("Écris le poste que tu cherches pour continuer.");
      return;
    }
    if (isKnownCity(nextDesiredRole)) {
      setErrorMsg(`${nextDesiredRole} est une ville. Écris le poste que tu cherches, par exemple comptable.`);
      return;
    }
    if (withAlert && !countryCode) {
      setErrorMsg("Choisis le pays où tu cherches, ou « Tous pays ».");
      return;
    }

    setSaving(true);
    setErrorMsg(null);

    const nextOnboarding = mergeJobRadarOnboardingState(onboardingState, {
      profile: {
        desiredRole: nextDesiredRole,
        ...(countryCode ? { countryCodes: [countryCode] } : {}),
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

    if (error) {
      setSaving(false);
      setErrorMsg("Ça n'a pas marché cette fois. Réessaie dans une minute.");
      return;
    }

    if (withAlert) {
      const alert = await activateOnboardingAlert({
        desiredRole: nextDesiredRole,
        countryCodes: [countryCode],
        alertDrafts: [],
        frequency: "daily",
      });
      if (alert) {
        trackFunnel("alerte_creee");
        trackAlertCreated({ hasCountryFilter: countryCode !== "ALL", frequency: "daily", channel: "email", source: "onboarding" });
      }
    }

    setSaving(false);
    setOnboardingState(nextOnboarding);
    setDesiredRoleInput(nextDesiredRole);

    // Venu d'une offre pour préparer sa candidature : on reste sur cette offre.
    if (location.pathname.startsWith("/jobradar/jobs/")) return;
    navigate(buildOnboardingFeedHref(nextDesiredRole), { replace: true });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save(true);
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
          Je te montre les offres tout de suite, et je t'envoie les nouvelles {parNumero ? "sur WhatsApp" : "chaque matin par e-mail"}. C'est
          gratuit, et tu arrêtes quand tu veux.
        </p>

        <form className="desiredRoleGate__form" onSubmit={handleSubmit}>
          <label className="desiredRoleGate__field">
            Poste que tu cherches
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

          <label className="desiredRoleGate__field">
            Pays où tu cherches
            <select
              className="desiredRoleGate__input"
              value={countryCode}
              onChange={(event) => setCountryCode(event.target.value)}
            >
              <option value="">Choisis un pays</option>
              {ONBOARDING_COUNTRY_OPTIONS.map((option) => (
                <option key={option.code} value={option.code}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          {errorMsg ? <div className="desiredRoleGate__error">{errorMsg}</div> : null}

          <button className="desiredRoleGate__submit" type="submit" disabled={saving}>
            {saving ? "Un instant…" : "Voir et recevoir mes offres"}
          </button>
          <button className="desiredRoleGate__skip" type="button" disabled={saving} onClick={() => void save(false)}>
            {parNumero ? "Voir seulement les offres" : "Voir les offres sans e-mail"}
          </button>
        </form>
      </div>
    </div>
  );
}
