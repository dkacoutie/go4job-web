import { Suspense, lazy, useEffect, type ReactNode } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate, Outlet } from "react-router-dom";

import ProtectedRoute from "./lib/ProtectedRoute";
import { QUICK_ALERT_FINISH_PATH, readPendingAlert } from "./lib/quickAlert";
import AdminRoute from "./lib/AdminRoute";
import JobRadarOnboardingGate from "./lib/JobRadarOnboardingGate";
import { useSession } from "./lib/useSession";

import AppLayout from "./AppLayout";
import PublicHeader from "./components/PublicHeader";
import PageLoader from "./components/ui/PageLoader";
import PartnerReferralNotice from "./components/PartnerReferralNotice";
import SiteFooter from "./components/SiteFooter";
import DesiredRoleGate from "./components/DesiredRoleGate";
import "./App.css";
import "./AppLayout.css";
import { ToastProvider } from "./components/ToastCenter";
import { PartnerReferralProvider } from "./lib/PartnerReferralProvider";
import { PassProvider } from "./lib/PassProvider";

import AnalyticsTracker from "./components/AnalyticsTracker";
import MetaPixelTracker from "./components/MetaPixelTracker";
import ConsentBanner from "./components/ConsentBanner";
import AmaGuide from "./components/guide/AmaGuide";
import ShareReferralCapture from "./components/share/ShareReferralCapture";
import { isCapCarriere } from "./lib/brand";

const CapCarriereApp = lazy(() => import("./capcarriere/CapCarriereApp"));

const AuthPage = lazy(() => import("./AuthPage"));
const AlertLandingPage = lazy(() => import("./AlertLandingPage"));
const HomePage = lazy(() => import("./HomePage"));
const AlertsPage = lazy(() => import("./AlertsPage"));
const ThanksPage = lazy(() => import("./ThanksPage"));
const PasPourMoiPage = lazy(() => import("./PasPourMoiPage"));
const PrivacyPage = lazy(() => import("./PrivacyPage"));
const TermsPage = lazy(() => import("./TermsPage"));
const ContactPage = lazy(() => import("./ContactPage"));
const LegalPage = lazy(() => import("./LegalPage"));
const AboutPage = lazy(() => import("./AboutPage"));
const ObservatoirePage = lazy(() => import("./ObservatoirePage"));
const CareerArticlesPage = lazy(() => import("./CareerArticlesPage"));
const CareerArticleDetailPage = lazy(() => import("./CareerArticleDetailPage"));
const RefundPolicyPage = lazy(() => import("./RefundPolicyPage"));
const LandingPage = lazy(() => import("./LandingPage"));
const NotFoundPage = lazy(() => import("./NotFoundPage"));
const PublicOffersPreviewPage = lazy(() => import("./PublicOffersPreviewPage"));
const PublicJobDetailPage = lazy(() => import("./PublicJobDetailPage"));
const QuickAlertFinishPage = lazy(() => import("./QuickAlertFinishPage"));
const PassPage = lazy(() => import("./PassPage"));
const PublicLocationPage = lazy(() => import("./PublicLocationPage"));
const CvAtsLandingPage = lazy(() => import("./CvAtsLandingPage"));
const CvAtsThankYouPage = lazy(() => import("./CvAtsThankYouPage"));
const ResetPasswordPage = lazy(() => import("./ResetPasswordPage"));
const ProfilePage = lazy(() => import("./ProfilePage"));
const ApplicationsPage = lazy(() => import("./ApplicationsPage"));
const JobRadarFeedPage = lazy(() => import("./JobRadarFeedPage"));
const JobDetailsPage = lazy(() => import("./JobDetailsPage"));
const NotificationsPage = lazy(() => import("./NotificationsPage"));
const JobRadarDigestsPage = lazy(() => import("./JobRadarDigestsPage"));
const JobRadarDigestDetailPage = lazy(() => import("./JobRadarDigestDetailPage"));
const MyCvPage = lazy(() => import("./MyCvPage"));
const SubscriptionPage = lazy(() => import("./SubscriptionPage"));
const ServicesPage = lazy(() => import("./ServicesPage"));
const RecruiterSpacePage = lazy(() => import("./RecruiterSpacePage"));
const AdminHealthPage = lazy(() => import("./AdminHealthPage"));
const AdminSourcesPage = lazy(() => import("./AdminSourcesPage"));
const AdminPartnersPage = lazy(() => import("./AdminPartnersPage"));
const AdminCapcarriereDraftPage = lazy(() => import("./AdminCapcarriereDraftPage"));
const AdminTestimonialsPage = lazy(() => import("./AdminTestimonialsPage"));
const PartnerPortalPage = lazy(() => import("./PartnerPortalPage"));
const JobRadarOnboardingPage = lazy(() => import("./JobRadarOnboardingPage"));
const BecomePartnerPage = lazy(() => import("./BecomePartnerPage"));

type AuthLocationState = {
  from?: string;
};

const REDIRECT_STORAGE_KEY = "go4job_auth_redirect_to";

function RouteLoader() {
  return <PageLoader />;
}

function LazyRoute({ children }: { children: ReactNode }) {
  return <Suspense fallback={<RouteLoader />}>{children}</Suspense>;
}

function isSafeInternalPath(path: unknown): path is string {
  if (typeof path !== "string") return false;

  if (!path.startsWith("/")) return false;
  if (path.startsWith("//")) return false;
  if (path.includes("://")) return false;
  if (path.includes("..")) return false;
  if (path.startsWith("/auth")) return false;
  if (path.startsWith("/reset-password")) return false;

  return true;
}

function readStoredRedirect() {
  try {
    const value = localStorage.getItem(REDIRECT_STORAGE_KEY);
    return isSafeInternalPath(value) ? value : null;
  } catch {
    return null;
  }
}

function clearStoredRedirect() {
  try {
    localStorage.removeItem(REDIRECT_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function AuthRedirect({ to }: { to: string }) {
  const navigate = useNavigate();

  useEffect(() => {
    clearStoredRedirect();
    navigate(to, { replace: true });
  }, [navigate, to]);

  return <RouteLoader />;
}

function AuthGate() {
  const { session, loading } = useSession();
  const location = useLocation();

  if (loading) {
    return <RouteLoader />;
  }

  if (session) {
    const st = (location.state ?? {}) as AuthLocationState;
    // Une alerte demandée sur une page d'offres passe avant tout le reste.
    const redirectTo = readPendingAlert()
      ? QUICK_ALERT_FINISH_PATH
      : isSafeInternalPath(st.from)
        ? st.from
        : readStoredRedirect() ?? "/jobradar/onboarding";
    return <AuthRedirect to={redirectTo} />;
  }

  return (
    <LazyRoute>
      <AuthPage />
    </LazyRoute>
  );
}

function PublicLayout({ children }: { children?: ReactNode }) {
  const location = useLocation();
  const hideHeader = location.pathname === "/auth" || location.pathname === "/reset-password";

  return (
    <div className="app-shell">
      {!hideHeader && (
        <header className="app-header">
          <div className="app-container">
            <PublicHeader />
          </div>
        </header>
      )}
      <div className="app-container">
        <main className="app-main">
          <PartnerReferralNotice compact />
          {children ?? <Outlet />}
        </main>
      </div>
      <SiteFooter variant="public" />
    </div>
  );
}

export default function App() {
  // capcarriere.go4jobapp.com : site CapCarriere (voir src/lib/brand.ts).
  if (isCapCarriere()) {
    return (
      <Suspense fallback={<RouteLoader />}>
        <CapCarriereApp />
      </Suspense>
    );
  }

  return (
    <ToastProvider>
      <PassProvider>
        <BrowserRouter>
          <PartnerReferralProvider>
            <AnalyticsTracker />
            <MetaPixelTracker />
            <ConsentBanner />
            <AmaGuide />
            <ShareReferralCapture />
            <Routes>
              <Route element={<PublicLayout />}>
                <Route path="/auth" element={<AuthGate />} />
                <Route
                  path="/jobradar/alerte-creee"
                  element={
                    <LazyRoute>
                      <QuickAlertFinishPage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/reset-password"
                  element={
                    <LazyRoute>
                      <ResetPasswordPage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/thanks"
                  element={
                    <LazyRoute>
                      <ThanksPage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/jobradar/pas-pour-moi"
                  element={
                    <LazyRoute>
                      <PasPourMoiPage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/privacy"
                  element={
                    <LazyRoute>
                      <PrivacyPage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/terms"
                  element={
                    <LazyRoute>
                      <TermsPage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/legal"
                  element={
                    <LazyRoute>
                      <LegalPage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/qui-sommes-nous"
                  element={
                    <LazyRoute>
                      <AboutPage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/observatoire-emploi"
                  element={
                    <LazyRoute>
                      <ObservatoirePage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/conseils-carriere"
                  element={
                    <LazyRoute>
                      <CareerArticlesPage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/conseils-carriere/:slug"
                  element={
                    <LazyRoute>
                      <CareerArticleDetailPage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/refund-policy"
                  element={
                    <LazyRoute>
                      <RefundPolicyPage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/contact"
                  element={
                    <LazyRoute>
                      <ContactPage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/devenir-partenaire"
                  element={
                    <LazyRoute>
                      <BecomePartnerPage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/services"
                  element={
                    <LazyRoute>
                      <ServicesPage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/recruteurs"
                  element={
                    <LazyRoute>
                      <RecruiterSpacePage />
                    </LazyRoute>
                  }
                />
                {/* Ancienne page des pass : les offres sont gratuites depuis le 11/12/2026. */}
                <Route path="/pricing" element={<Navigate to="/services" replace />} />
                <Route
                  path="/pass"
                  element={
                    <LazyRoute>
                      <PassPage />
                    </LazyRoute>
                  }
                />
                {/* La vitrine vit sur "/" depuis le 17/12/2026 (301 dans public/_redirects). */}
                <Route path="/landing" element={<Navigate to="/" replace />} />
                <Route
                  path="/alerte"
                  element={
                    <LazyRoute>
                      <AlertLandingPage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/offres"
                  element={
                    <LazyRoute>
                      <PublicOffersPreviewPage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/offres/:id"
                  element={
                    <LazyRoute>
                      <PublicJobDetailPage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/offres/cote-divoire"
                  element={
                    <LazyRoute>
                      <PublicLocationPage slug="cote-divoire" />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/offres/abidjan"
                  element={
                    <LazyRoute>
                      <PublicLocationPage slug="abidjan" />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/offres/bouake"
                  element={
                    <LazyRoute>
                      <PublicLocationPage slug="bouake" />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/offres/yamoussoukro"
                  element={
                    <LazyRoute>
                      <PublicLocationPage slug="yamoussoukro" />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/offres/france"
                  element={
                    <LazyRoute>
                      <PublicLocationPage slug="france" />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/offres/paris"
                  element={
                    <LazyRoute>
                      <PublicLocationPage slug="paris" />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/offres/lyon"
                  element={
                    <LazyRoute>
                      <PublicLocationPage slug="lyon" />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/offres/toulouse"
                  element={
                    <LazyRoute>
                      <PublicLocationPage slug="toulouse" />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/offres/nantes"
                  element={
                    <LazyRoute>
                      <PublicLocationPage slug="nantes" />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/offres/lille"
                  element={
                    <LazyRoute>
                      <PublicLocationPage slug="lille" />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/offres/bordeaux"
                  element={
                    <LazyRoute>
                      <PublicLocationPage slug="bordeaux" />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/offres/marseille"
                  element={
                    <LazyRoute>
                      <PublicLocationPage slug="marseille" />
                    </LazyRoute>
                  }
                />
              </Route>

              <Route
                path="/cv-ats"
                element={
                  <LazyRoute>
                    <CvAtsLandingPage />
                  </LazyRoute>
                }
              />
              <Route
                path="/cv-ats/merci"
                element={
                  <LazyRoute>
                    <CvAtsThankYouPage />
                  </LazyRoute>
                }
              />

              <Route path="/capcarriere/applications" element={<Navigate to="/jobradar/feed" replace />} />
              <Route path="/capcarriere/applications/:draftId" element={<Navigate to="/jobradar/feed" replace />} />

              <Route
                element={
                  <ProtectedRoute
                    publicRoot={
                      <PublicLayout>
                        <LazyRoute>
                          <LandingPage />
                        </LazyRoute>
                      </PublicLayout>
                    }
                  >
                    <DesiredRoleGate>
                      <AppLayout />
                    </DesiredRoleGate>
                  </ProtectedRoute>
                }
              >
                <Route
                  path="/"
                  element={
                    <JobRadarOnboardingGate when="home">
                      <LazyRoute>
                        <HomePage />
                      </LazyRoute>
                    </JobRadarOnboardingGate>
                  }
                />
                <Route
                  path="/jobradar/onboarding"
                  element={
                    <LazyRoute>
                      <JobRadarOnboardingPage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/profile"
                  element={
                    <LazyRoute>
                      <ProfilePage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/applications"
                  element={
                    <JobRadarOnboardingGate>
                      <LazyRoute>
                        <ApplicationsPage />
                      </LazyRoute>
                    </JobRadarOnboardingGate>
                  }
                />
                <Route
                  path="/alerts"
                  element={
                    <LazyRoute>
                      <AlertsPage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/admin/health"
                  element={
                    <AdminRoute>
                      <LazyRoute>
                        <AdminHealthPage />
                      </LazyRoute>
                    </AdminRoute>
                  }
                />
                <Route
                  path="/admin/partners"
                  element={
                    <AdminRoute>
                      <LazyRoute>
                        <AdminPartnersPage />
                      </LazyRoute>
                    </AdminRoute>
                  }
                />
                <Route
                  path="/admin/sources"
                  element={
                    <AdminRoute>
                      <LazyRoute>
                        <AdminSourcesPage />
                      </LazyRoute>
                    </AdminRoute>
                  }
                />
                <Route
                  path="/admin/capcarriere/drafts/:draftId"
                  element={
                    <AdminRoute>
                      <LazyRoute>
                        <AdminCapcarriereDraftPage />
                      </LazyRoute>
                    </AdminRoute>
                  }
                />
                <Route
                  path="/admin/testimonials"
                  element={
                    <AdminRoute>
                      <LazyRoute>
                        <AdminTestimonialsPage />
                      </LazyRoute>
                    </AdminRoute>
                  }
                />
                <Route
                  path="/me/cv"
                  element={
                    <LazyRoute>
                      <MyCvPage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/me/subscription"
                  element={
                    <LazyRoute>
                      <SubscriptionPage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/me/partner"
                  element={
                    <LazyRoute>
                      <PartnerPortalPage />
                    </LazyRoute>
                  }
                />
                <Route path="/jobradar" element={<Navigate to="/jobradar/feed" replace />} />
                <Route path="/jobradar/profile" element={<Navigate to="/profile" replace />} />
                <Route
                  path="/jobradar/alerts"
                  element={
                    <LazyRoute>
                      <AlertsPage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/jobradar/applications"
                  element={
                    <JobRadarOnboardingGate>
                      <LazyRoute>
                        <ApplicationsPage />
                      </LazyRoute>
                    </JobRadarOnboardingGate>
                  }
                />
                <Route
                  path="/jobradar/notifications"
                  element={
                    <LazyRoute>
                      <NotificationsPage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/jobradar/digests"
                  element={
                    <LazyRoute>
                      <JobRadarDigestsPage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/jobradar/digests/:runId"
                  element={
                    <LazyRoute>
                      <JobRadarDigestDetailPage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/jobradar/feed"
                  element={
                    <LazyRoute>
                      <JobRadarFeedPage />
                    </LazyRoute>
                  }
                />
                <Route
                  path="/jobradar/jobs/:id"
                  element={
                    <JobRadarOnboardingGate>
                      <LazyRoute>
                        <JobDetailsPage />
                      </LazyRoute>
                    </JobRadarOnboardingGate>
                  }
                />
              </Route>

              <Route element={<PublicLayout />}>
                <Route
                  path="*"
                  element={
                    <LazyRoute>
                      <NotFoundPage />
                    </LazyRoute>
                  }
                />
              </Route>
            </Routes>
          </PartnerReferralProvider>
        </BrowserRouter>
      </PassProvider>
    </ToastProvider>
  );
}
