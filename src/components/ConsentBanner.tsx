import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { initGoogleAnalytics, trackPageView, updateAnalyticsConsent } from "../lib/analytics";
import { initMetaPixel, trackMetaPageView } from "../lib/metaPixel";
import {
  CONSENT_CHANGE_EVENT,
  OPEN_CONSENT_BANNER_EVENT,
  hasConsentChoice,
  setAnalyticsConsent,
} from "../lib/consent";
import "./ConsentBanner.css";

/**
 * Bandeau de consentement cookies. Une seule catégorie non essentielle :
 * mesure d'audience et publicité (GA4 + Meta Pixel). Les deux boutons
 * (accepter / refuser) sont au même niveau visuel, comme l'exige la CNIL —
 * refuser doit être aussi simple qu'accepter.
 *
 * GA4 et Meta Pixel restent bloqués (voir analytics.ts / metaPixel.ts, qui
 * vérifient hasAnalyticsConsent() avant tout script ou tout événement) tant
 * qu'aucun choix n'a été fait ou en cas de refus. En cas d'acceptation, on
 * les active immédiatement ici, sans attendre un changement de route.
 *
 * Texte court depuis le 25/12/2026 : sur téléphone, l'ancien bandeau cachait
 * le bouton d'inscription de /alerte.
 */
export default function ConsentBanner() {
  const [visible, setVisible] = useState(() => !hasConsentChoice());

  useEffect(() => {
    const openHandler = () => setVisible(true);
    window.addEventListener(OPEN_CONSENT_BANNER_EVENT, openHandler);
    return () => window.removeEventListener(OPEN_CONSENT_BANNER_EVENT, openHandler);
  }, []);

  // Le bandeau cachait le bouton « Postuler » collé en bas sur téléphone, à la
  // toute première visite (28/12/2026) : on donne sa hauteur, le bouton se pose au-dessus.
  const boite = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const racine = document.documentElement;
    const el = boite.current;
    if (!visible || !el) return;
    const mesurer = () => racine.style.setProperty("--bandeau-h", `${el.offsetHeight}px`);
    mesurer();
    const obs = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(mesurer);
    obs?.observe(el);
    return () => {
      obs?.disconnect();
      racine.style.removeProperty("--bandeau-h");
    };
  }, [visible]);

  function activateAnalytics() {
    // initGoogleAnalytics() est idempotente : si le script est déjà amorcé
    // (cas normal, voir AnalyticsTracker monté au démarrage de l'app), cet
    // appel se contente d'informer gtag.js du consentement désormais accordé
    // (voir updateAnalyticsConsent dans analytics.ts) ; sinon il charge le
    // script maintenant, avec le consentement déjà accordé.
    initGoogleAnalytics();
    trackPageView(window.location.pathname, window.location.search);
    initMetaPixel();
    trackMetaPageView(window.location.pathname, window.location.search);
  }

  function accept() {
    setAnalyticsConsent("accepted");
    window.dispatchEvent(new Event(CONSENT_CHANGE_EVENT));
    activateAnalytics();
    setVisible(false);
  }

  function reject() {
    setAnalyticsConsent("rejected");
    // Explicite même si le script était déjà en état "refusé" par défaut :
    // couvre le cas d'un changement d'avis après une acceptation précédente
    // (lien "Gérer les cookies" en pied de page).
    updateAnalyticsConsent(false);
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div ref={boite} className="consentBanner" role="dialog" aria-live="polite" aria-label="Préférences cookies">
      <div className="consentBanner__inner">
        <p className="consentBanner__text">
          Tu acceptes qu'on compte les visites et l'effet de nos publicités (Google, Meta) ?{" "}
          <Link to="/privacy">En savoir plus</Link>
        </p>
        <div className="consentBanner__actions">
          <button type="button" className="btn btnGhost" onClick={reject}>
            Refuser
          </button>
          <button type="button" className="btn btnPrimary" onClick={accept}>
            Accepter
          </button>
        </div>
      </div>
    </div>
  );
}
