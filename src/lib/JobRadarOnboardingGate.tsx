import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import PageLoader from "../components/ui/PageLoader";
import { buildJobRadarOnboardingHref } from "./jobradarOnboarding";
import { useJobRadarOnboarding } from "./useJobRadarOnboarding";

function Loader() {
  return <PageLoader label="On prépare ton espace…" />;
}

export default function JobRadarOnboardingGate({
  children,
  when = "protected",
}: {
  children: ReactNode;
  when?: "protected" | "home";
}) {
  const location = useLocation();
  const onboarding = useJobRadarOnboarding();

  if (onboarding.loading) return <Loader />;

  if (!onboarding.isOnboarded) {
    const target = buildJobRadarOnboardingHref(onboarding.nextStep);
    const alreadyOnboarding = location.pathname.startsWith("/jobradar/onboarding");
    if (!alreadyOnboarding && (when === "home" || onboarding.nextStep !== "done")) {
      return <Navigate to={target} replace />;
    }
  }

  return <>{children}</>;
}
