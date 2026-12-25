import { Suspense, lazy, useEffect, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ToastProvider } from "../components/ToastCenter";
import AnalyticsTracker from "../components/AnalyticsTracker";
import MetaPixelTracker from "../components/MetaPixelTracker";
import ConsentBanner from "../components/ConsentBanner";
import { JOBRADAR_URL } from "../lib/brand";
import CapCarriereLayout from "./CapCarriereLayout";
import { EMPLOI_OUVERT } from "./nouveau/ouverture.ts";

// Site CapCarriere : servi par le meme build que JobRadar, choisi selon
// l'adresse (voir src/lib/brand.ts). Toute adresse que CapCarriere ne
// connait pas (connexion, offres, espace candidat...) part vers JobRadar,
// ou le compte du candidat existe deja.

const CapCarriereHomePage = lazy(() => import("./CapCarriereHomePage"));
const CapCarriereFormulePage = lazy(() => import("./CapCarriereFormulePage"));
const CapCarriereDossierPage = lazy(() => import("./CapCarriereDossierPage"));
const CapCarriereEntretienPage = lazy(() => import("./CapCarriereEntretienPage"));
const CapCarriereAtelierPage = lazy(() => import("./CapCarriereAtelierPage"));
const CapCarriereCalendrierPage = lazy(() => import("./CapCarriereCalendrierPage"));
const CapCarriereEtudesFrancePage = lazy(() => import("./CapCarriereEtudesFrancePage"));
const CapCarriereEspaceEtudesPage = lazy(() => import("./CapCarriereEspaceEtudesPage"));
const CapCarriereParcoursPage = lazy(() => import("./CapCarriereParcoursPage"));
// Connexion sur le site CapCarriere lui-meme : la session est propre a chaque
// adresse, un compte connecte sur JobRadar ne l'est pas ici.
const AuthPage = lazy(() => import("../AuthPage"));

// Atelier d'essai de l'outil IA : jamais sur le vrai site, seulement sur un
// apercu Netlify ou en local.
const ATELIER_VISIBLE =
  typeof window !== "undefined" &&
  (window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1" ||
    window.location.hostname.startsWith("deploy-preview-"));
// Nouvelle identite et pack « Etudier a l'etranger », ouverts le 24/12/2026. Les
// anciennes adresses du pack France menent au nouveau. Pour revenir en arriere,
// mettre false : l'ancien site reapparait.
const NOUVEAU_SITE = true;
// Formules emploi fermees : leurs pages menent a ce qui est ouvert.
const VENTE = !NOUVEAU_SITE || EMPLOI_OUVERT;
const NouveauLayout = lazy(() => import("./nouveau/Layout"));
const NouvelAccueil = lazy(() => import("./nouveau/AccueilPage"));
const EtrangerPage = lazy(() => import("./nouveau/EtrangerPage"));
const EspacePage = lazy(() => import("./nouveau/EspacePage"));
// Essai de l'IA : reserve aux comptes admin, verifie ici et par le serveur.
const EssaiIaPage = lazy(() => import("./nouveau/EssaiIaPage"));
const CvAtsLandingPage = lazy(() => import("../CvAtsLandingPage"));
const CvAtsThankYouPage = lazy(() => import("../CvAtsThankYouPage"));
const ContactPage = lazy(() => import("../ContactPage"));
const LegalPage = lazy(() => import("../LegalPage"));
const PrivacyPage = lazy(() => import("../PrivacyPage"));
const TermsPage = lazy(() => import("../TermsPage"));
const RefundPolicyPage = lazy(() => import("../RefundPolicyPage"));
const AboutPage = lazy(() => import("../AboutPage"));

function Loader() {
  return (
    <div style={{ minHeight: "40vh", display: "grid", placeItems: "center", padding: 24 }}>
      <div style={{ opacity: 0.75, fontWeight: 700 }}>Chargement…</div>
    </div>
  );
}

function Lazy({ children }: { children: ReactNode }) {
  return <Suspense fallback={<Loader />}>{children}</Suspense>;
}

function ToJobRadar() {
  const location = useLocation();
  useEffect(() => {
    window.location.replace(`${JOBRADAR_URL}${location.pathname}${location.search}${location.hash}`);
  }, [location]);
  return <Loader />;
}

function VersNouveau({ vers }: { vers: string }) {
  const { search, hash } = useLocation();
  return <Navigate to={`${vers}${search}${hash}`} replace />;
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function CapCarriereApp() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <AnalyticsTracker />
        <MetaPixelTracker />
        <ConsentBanner />
        <ScrollToTop />
        <Routes>
          <Route element={NOUVEAU_SITE ? <Lazy><NouveauLayout /></Lazy> : <CapCarriereLayout />}>
            <Route path="/" element={<Lazy>{NOUVEAU_SITE ? <NouvelAccueil /> : <CapCarriereHomePage />}</Lazy>} />
            {NOUVEAU_SITE && <Route path="/etudes" element={<Lazy><EtrangerPage /></Lazy>} />}
            {NOUVEAU_SITE && <Route path="/etudes/espace" element={<Lazy><EspacePage /></Lazy>} />}
            <Route path="/formule-30-jours" element={VENTE ? <Lazy><CapCarriereFormulePage /></Lazy> : <Navigate to="/#offres" replace />} />
            {/* Ancienne page : plus aucune relecture par une personne. */}
            <Route path="/relecture-cv" element={<Navigate to="/dossier-complet" replace />} />
            <Route path="/dossier-complet" element={VENTE ? <Lazy><CapCarriereDossierPage /></Lazy> : <Navigate to="/#offres" replace />} />
            <Route path="/entretien" element={VENTE ? <Lazy><CapCarriereEntretienPage /></Lazy> : <Navigate to="/etudes" replace />} />
            {/* Ancien pack France : ses adresses restent bonnes, avec la reference d'un paiement en cours. */}
            <Route path="/etudes-en-france" element={NOUVEAU_SITE ? <VersNouveau vers="/etudes" /> : <Lazy><CapCarriereEtudesFrancePage /></Lazy>} />
            <Route path="/etudes-en-france/espace" element={NOUVEAU_SITE ? <VersNouveau vers="/etudes/espace" /> : <Lazy><CapCarriereEspaceEtudesPage /></Lazy>} />
            {NOUVEAU_SITE && <Route path="/essai-ia" element={<Lazy><EssaiIaPage /></Lazy>} />}
            {NOUVEAU_SITE && <Route path="/refund-policy" element={<Lazy><RefundPolicyPage /></Lazy>} />}
            {ATELIER_VISIBLE && <Route path="/atelier" element={<Lazy><CapCarriereAtelierPage /></Lazy>} />}
            {NOUVEAU_SITE && <Route path="/etudes/parcours" element={<Lazy><CapCarriereParcoursPage /></Lazy>} />}
            {/* Calendrier : sur l'apercu seulement tant qu'il n'est pas valide et mis en ligne. */}
            {ATELIER_VISIBLE && <Route path="/calendrier" element={<Lazy><CapCarriereCalendrierPage /></Lazy>} />}
            <Route path="/contact" element={<Lazy><ContactPage /></Lazy>} />
            <Route path="/legal" element={<Lazy><LegalPage /></Lazy>} />
            <Route path="/privacy" element={<Lazy><PrivacyPage /></Lazy>} />
            <Route path="/terms" element={<Lazy><TermsPage /></Lazy>} />
            <Route path="/qui-sommes-nous" element={<Lazy><AboutPage /></Lazy>} />
          </Route>

          {/* Page du guide CV gratuit : elle a deja son propre habillage CapCarriere. */}
          <Route path="/guide-cv" element={<Lazy><CvAtsLandingPage /></Lazy>} />
          <Route path="/cv-ats" element={<Lazy><CvAtsLandingPage /></Lazy>} />
          <Route path="/cv-ats/merci" element={<Lazy><CvAtsThankYouPage /></Lazy>} />
          <Route path="/guide-cv/merci" element={<Navigate to="/cv-ats/merci" replace />} />

          <Route path="/auth" element={<Lazy><AuthPage /></Lazy>} />
          <Route path="*" element={<ToJobRadar />} />
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  );
}
