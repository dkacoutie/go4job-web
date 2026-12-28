import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import PaymentMarketPanel from "./PaymentMarketPanel";
import { clearPartnerReferral, readPartnerReferral } from "../lib/partnerReferral";
import { usePaymentMarket } from "../lib/paymentMarket";
import { supabase } from "../lib/supabaseClient";
import { trackMetaEvent } from "../lib/metaPixel";
import { trackBeginCheckout, trackPassSelected } from "../lib/analytics";
import { useSession } from "../lib/useSession";
import { sansEmail } from "../lib/compteNumero";
import EmailAvantPaiement from "./EmailAvantPaiement";
import { buildJobRadarOnboardingHref } from "../lib/jobradarOnboarding";
import { useJobRadarOnboarding } from "../lib/useJobRadarOnboarding";
import { usePass } from "../lib/usePass";
import {
  FEATURED_PLAN_CODE,
  PRICING_CURRENCY_MESSAGE,
  PRICING_SECTION_SUBTITLE,
  PRICING_SECTION_TITLE,
  getPlanMarketing,
} from "../lib/pricingHelpers";
import { getPremiumDisplayPrice } from "../lib/premiumPricing";
import "../PricingPage.css";
import "./PricingPlansBlock.css";

type BillingSettings = {
  payments_enabled: boolean;
  maintenance_message: string | null;
};

type BillingPlanPrice = {
  id: string;
  currency: string;
  amount_minor: number;
  country_group: string | null;
  payment_method_type: string | null;
  is_active: boolean;
};

type BillingPlan = {
  id: string;
  code: string;
  name: string;
  duration_days: number;
  is_active: boolean;
  sort_order: number;
  billing_plan_prices?: BillingPlanPrice[];
};

type PricingPlansBlockProps = {
  title?: string;
  subtitle?: string;
  showActions?: boolean;
  postCheckoutPrimaryTo?: string;
  postCheckoutSecondaryTo?: string;
  postCheckoutPrimaryLabel?: string;
  /** Prix le plus bas de la grille, pour écrire « dès … » au-dessus des cartes. */
  onFromPrice?: (label: string | null) => void;
};

const GENERIC_SERVER_ERROR = "Les pass ne s'affichent pas. Réessaie dans une minute.";
// Avant l'ouverture de la page de paiement : rien n'a pu être débité.
const PAYMENT_OPEN_ERROR = "La page de paiement ne s'ouvre pas. Rien n'a été débité. Réessaie dans une minute.";
// Au retour du paiement : l'argent est peut-être déjà parti, on ne dit pas le contraire.
const PAYMENT_CHECK_ERROR =
  "Je ne vois pas encore ton paiement. Si l'argent est parti de ton téléphone, ne paie pas une deuxième fois : ton pass s'active dès que c'est confirmé. Rien après 30 minutes ? Écris-nous.";

// Le paiement précédent avait réussi : on ouvre le Pass au lieu de faire payer encore.
const PAYMENT_FOUND = "Ton paiement est bien arrivé. Ton Pass est ouvert. Rien de plus à payer.";
const PAYMENT_RUNNING =
  "Un paiement est déjà en cours sur ton compte. Ne paie pas une deuxième fois. Regarde ton téléphone, puis réessaie dans 30 minutes.";

export default function PricingPlansBlock({
  title = PRICING_SECTION_TITLE,
  subtitle = PRICING_SECTION_SUBTITLE,
  showActions = true,
  postCheckoutPrimaryTo,
  postCheckoutSecondaryTo = "/me/subscription",
  postCheckoutPrimaryLabel,
  onFromPrice,
}: PricingPlansBlockProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { session } = useSession();
  const [emailRequis, setEmailRequis] = useState(false);
  const paymentMarket = usePaymentMarket(session?.user?.id);
  const { refreshPass, hasActivePass } = usePass();
  const onboarding = useJobRadarOnboarding();
  const cardsLogoSrc = `${import.meta.env.BASE_URL}logo-visa-mastercard.png`;

  const paystackPublicKey = (import.meta.env.VITE_PAYSTACK_PUBLIC_KEY ?? "").trim();
  const paystackEnabled = Boolean(paystackPublicKey);
  const isPaystackTest = paystackPublicKey.startsWith("pk_test_");

  const [settings, setSettings] = useState<BillingSettings | null>(null);
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [showPostCheckout, setShowPostCheckout] = useState(false);
  const [hasRecentTestPayment, setHasRecentTestPayment] = useState(false);
  const lastVerifiedRef = useRef<string | null>(null);
  const intentRef = useRef<HTMLDivElement | null>(null);
  const intendedPlanCode = useMemo(() => {
    const code = new URLSearchParams(location.search).get("plan");
    return code && /^[a-z0-9_]{2,40}$/.test(code) ? code : null;
  }, [location.search]);
  const isSubmittingRef = useRef(false);

  const loadData = async () => {
    setLoading(true);
    setErrorMsg(null);

    const { data: sData, error: sErr } = await supabase
      .from("billing_settings")
      .select("payments_enabled, maintenance_message")
      .maybeSingle();
    if (sErr) setErrorMsg(GENERIC_SERVER_ERROR);
    setSettings((sData as BillingSettings) ?? null);

    const { data: pData, error: pErr } = await supabase
      .from("billing_plans")
      .select(
        "id, code, name, duration_days, is_active, sort_order, billing_plan_prices(id, currency, amount_minor, country_group, payment_method_type, is_active)"
      )
      // Les offres CapCarriere (codes cc_) ne sont pas des Pass JobRadar.
      .not("code", "like", "cc\\_%")
      .order("sort_order", { ascending: true });
    if (pErr) setErrorMsg((prev) => prev ?? GENERIC_SERVER_ERROR);
    setPlans((pData as BillingPlan[]) ?? []);

    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!session?.user) {
      setHasRecentTestPayment(false);
      return;
    }

    const loadRecentTest = async () => {
      const recentCutoff = new Date(Date.now() - 30 * 60 * 1000).toISOString();
      const { data, error } = await supabase
        .from("billing_payments")
        .select("id, updated_at")
        .eq("user_id", session.user.id)
        .eq("provider_code", "paystack")
        .eq("status", "paid_test")
        .gte("updated_at", recentCutoff)
        .order("updated_at", { ascending: false })
        .maybeSingle();
      if (error) {
        setHasRecentTestPayment(false);
        return;
      }
      setHasRecentTestPayment(Boolean(data?.id));
    };

    loadRecentTest();
  }, [session?.user]);

  useEffect(() => {
    if (!session?.user) return;

    const params = new URLSearchParams(window.location.search);
    const refFromUrl = params.get("reference") || params.get("trxref");
    const refFromStorage = sessionStorage.getItem("paystack_ref");
    const reference = refFromUrl || refFromStorage;

    if (!reference) return;
    if (lastVerifiedRef.current === reference) return;

    lastVerifiedRef.current = reference;
    if (refFromUrl) {
      window.history.replaceState({}, "", window.location.pathname);
    }

    const runVerify = async () => {
      setIsVerifying(true);
      setInfoMsg("Je vérifie ton paiement…");
      setErrorMsg(null);
      setShowPostCheckout(false);

      const { data, error } = await supabase.functions.invoke("paystack_verify", {
        body: { reference },
      });

      if (error) {
        setErrorMsg(PAYMENT_CHECK_ERROR);
      } else if (data?.ok) {
        setInfoMsg(
          data?.status === "paid_test"
            ? "Pass de test actif."
            : "C'est payé, ton pass est actif. Choisis une offre et touche « Ama écrit ma candidature »."
        );
        setShowPostCheckout(true);
        clearPartnerReferral();
        await refreshPass();
      } else {
        setErrorMsg(PAYMENT_CHECK_ERROR);
      }

      setIsVerifying(false);
      sessionStorage.removeItem("paystack_ref");
    };

    runVerify();
  }, [session?.user, refreshPass]);

  const paymentsEnabled = settings?.payments_enabled !== false;
  const maintenanceMessage =
    settings?.maintenance_message || "Le paiement est en pause. Reviens un peu plus tard.";
  const isBusy = isCheckingOut || isVerifying;
  const checkoutPrimaryTo =
    postCheckoutPrimaryTo ??
    (onboarding.isOnboarded ? "/jobradar/feed" : buildJobRadarOnboardingHref("complete-profile"));
  const checkoutPrimaryLabelResolved =
    postCheckoutPrimaryLabel ?? "Voir les offres pour moi";
  const displayMarket = paymentMarket.resolution.market;

  const handleSelectPaymentMarket = async (market: "eur" | "xof") => {
    try {
      await paymentMarket.setPreference(market);
      setInfoMsg(
        market === "eur"
          ? "Les prix s'affichent en euros. Le paiement se fait en francs CFA."
          : "Les prix s'affichent en francs CFA."
      );
      setErrorMsg(null);
    } catch (error) {
      console.error("[JobRadar] payment preference save failed", error);
      setErrorMsg(
        "Ton choix n'est pas enregistré. Tu peux continuer quand même."
      );
    }
  };

  const onBuy = async (plan: BillingPlan, price: BillingPlanPrice | null) => {
    trackPassSelected({ planId: plan.code, planName: plan.name });
    if (!session?.user) {
      // Achat commencé sans compte (19/12/2026) : on ouvre l'inscription, et on revient
      // sur ce même pass après, au lieu de perdre le choix sur l'écran de connexion.
      navigate("/auth?inscription=1&pass=1", { state: { from: `/pass?plan=${encodeURIComponent(plan.code)}` } });
      return;
    }
    if (isSubmittingRef.current || isBusy || busyCode) return;
    if (!price) return;
    if (!paystackEnabled) {
      setErrorMsg("Le paiement ne répond pas. Réessaie dans quelques minutes.");
      return;
    }

    if (hasActivePass) {
      setInfoMsg("Ton pass est déjà actif. Choisis une offre.");
      setShowPostCheckout(true);
      return;
    }

    // Compte ouvert avec un numéro : adresse d'abord. Elle a pu être confirmée dans un autre onglet.
    if (sansEmail(session.user)) {
      const { data } = await supabase.auth.refreshSession();
      if (sansEmail(data.user ?? session.user)) {
        setEmailRequis(true);
        return;
      }
      setEmailRequis(false);
    }

    if (hasRecentTestPayment) {
      setInfoMsg("Un paiement test r\u00e9cent existe d\u00e9j\u00e0. Attends quelques minutes avant de recommencer.");
      setShowPostCheckout(false);
      return;
    }

    const pendingRef = sessionStorage.getItem("paystack_ref");
    if (pendingRef) {
      setInfoMsg("Un paiement est déjà en cours. Termine-le avant d'en commencer un autre.");
      setShowPostCheckout(false);
      return;
    }

    isSubmittingRef.current = true;
    setBusyCode(plan.code);
    setIsCheckingOut(true);
    setInfoMsg(null);
    setErrorMsg(null);
    setShowPostCheckout(false);

    try {
      const partnerReferral = readPartnerReferral();

      trackMetaEvent("Subscribe", {
        value: price.currency === "XOF" || price.currency === "XAF" ? price.amount_minor : price.amount_minor / 100,
        currency: price.currency,
        content_name: plan.name,
        content_ids: [plan.code],
      });
      // Ajustement 9 : ce composant est un second point d'entree vers le
      // checkout (en plus de PricingPage.tsx) qui n'envoyait jusqu'ici que
      // l'evenement Meta, jamais begin_checkout GA4 — trou de mesure comble
      // ici pour que le funnel soit complet quel que soit l'ecran d'origine.
      trackBeginCheckout({
        planId: plan.code,
        planName: plan.name,
        value: price.currency === "XOF" || price.currency === "XAF" ? price.amount_minor : price.amount_minor / 100,
        currency: price.currency,
      });

      const { data, error } = await supabase.functions.invoke("paystack_initialize", {
        body: {
          plan_code: plan.code,
          currency: price.currency,
          payment_method_type: price.payment_method_type ?? "any",
          partner_referral_code: partnerReferral?.code ?? null,
          partner_referral_captured_at: partnerReferral?.capturedAt ?? null,
          partner_referral_source_path: partnerReferral?.sourcePath ?? null,
        },
      });

      // Un refus (409) porte sa raison dans la réponse : on la lit au lieu d'annoncer une panne.
      type Reponse = { authorization_url?: string; reference?: string; error?: string; paiement_retrouve?: boolean } | null;
      let r = data as Reponse;
      const ctx = (error as { context?: unknown } | null)?.context;
      if (!r && ctx instanceof Response) r = (await ctx.json().catch(() => null)) as Reponse;

      if (r?.error === "pass_already_active") {
        setInfoMsg(r.paiement_retrouve ? PAYMENT_FOUND : "Ton Pass est déjà ouvert.");
        setShowPostCheckout(true);
        await refreshPass();
      } else if (r?.error === "payment_received_not_opened") {
        setErrorMsg(PAYMENT_CHECK_ERROR);
      } else if (r?.error === "payment_pending") {
        setErrorMsg(PAYMENT_RUNNING);
      } else if (r?.authorization_url) {
        if (r.reference) sessionStorage.setItem("paystack_ref", r.reference);
        setInfoMsg("Ouverture du paiement sécurisé…");
        window.location.assign(r.authorization_url);
      } else {
        setErrorMsg(PAYMENT_OPEN_ERROR);
      }
    } finally {
      setBusyCode(null);
      setIsCheckingOut(false);
      isSubmittingRef.current = false;
    }
  };

  const fromPriceLabel = (() => {
    const options = plans
      .filter((plan) => plan.is_active)
      .map((plan) => ({
        code: plan.code,
        price: (plan.billing_plan_prices ?? []).find((entry) => entry.currency === "XOF" && entry.is_active),
      }))
      .filter((entry) => entry.price)
      .sort((a, b) => a.price!.amount_minor - b.price!.amount_minor);
    const lowest = options[0];
    return lowest ? getPremiumDisplayPrice(lowest.code, lowest.price!.amount_minor, displayMarket).primaryLabel : null;
  })();
  useEffect(() => {
    onFromPrice?.(fromPriceLabel);
  }, [fromPriceLabel, onFromPrice]);

  const intendedPlan = (() => {
    if (!intendedPlanCode) return null;
    const plan = plans.find((p) => p.code === intendedPlanCode);
    if (!plan) return null;
    const price = (plan.billing_plan_prices ?? []).find((entry) => entry.currency === "XOF") ?? null;
    const marketing = getPlanMarketing(plan.code, plan.name, plan.duration_days);
    const displayPrice = price ? getPremiumDisplayPrice(plan.code, price.amount_minor, displayMarket) : null;
    const canBuy =
      paymentsEnabled && plan.is_active && Boolean(price?.is_active) && !hasActivePass && !hasRecentTestPayment && paystackEnabled;
    return { plan, price, marketing, displayPrice, canBuy };
  })();

  const showIntent = Boolean(intendedPlan && session?.user && !hasActivePass && !showPostCheckout);
  useEffect(() => {
    if (showIntent) intentRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [showIntent]);

  return (
    <section className="pricing-embed" aria-label="Plans JobRadar">
      {(title || subtitle) && (
        <header className="pricing-embed__head">
          {title && <div className="pricing-embed__title">{title}</div>}
          {subtitle && <div className="pricing-embed__sub">{subtitle}</div>}
        </header>
      )}

      {settings && !paymentsEnabled && <div className="pricing-banner">{maintenanceMessage}</div>}

      {isPaystackTest && (
        <div className="pricing-info">
          <strong>Mode test actif.</strong> Aucun d\u00e9bit r\u00e9el n'est effectu\u00e9.
        </div>
      )}
      {!paystackEnabled && (
        <div className="pricing-error">Le paiement ne répond pas. Réessaie dans quelques minutes.</div>
      )}
      {errorMsg && <div className="pricing-error" role="alert">{errorMsg}</div>}
      {emailRequis && sansEmail(session?.user) && <EmailAvantPaiement />}
      {infoMsg && <div className="pricing-info">{infoMsg}</div>}

      {showIntent && intendedPlan && (
        <div className="pricing-intent" ref={intentRef} role="status">
          <p>
            <strong>Dernière étape :</strong> prends ton{" "}
            {intendedPlan.marketing.title}
            {intendedPlan.displayPrice ? ` : ${intendedPlan.displayPrice.primaryLabel}` : ""}.
          </p>
          <button
            type="button"
            className="pricing-card__cta"
            disabled={!intendedPlan.canBuy || busyCode === intendedPlan.plan.code || isBusy}
            onClick={() => onBuy(intendedPlan.plan, intendedPlan.price)}
          >
            {busyCode === intendedPlan.plan.code || isBusy ? "Un instant…" : "Payer mon pass"}
          </button>
        </div>
      )}

      {showPostCheckout && showActions && (
        <div className="pricing-success-actions" aria-label="Suite après achat">
          <button
            type="button"
            className="pricing-success-actions__primary"
            onClick={() => navigate(checkoutPrimaryTo)}
          >
            {checkoutPrimaryLabelResolved}
          </button>
          <button
            type="button"
            className="pricing-success-actions__secondary"
            onClick={() => navigate(postCheckoutSecondaryTo)}
          >
            Voir mon pass
          </button>
        </div>
      )}

      {loading ? (
        <div className="pricing-loading">Un instant…</div>
      ) : (
        <>
          <section className="pricing-grid">
            {plans.map((plan) => {
              const prices = plan.billing_plan_prices ?? [];
              const price = prices.find((entry) => entry.currency === "XOF") ?? null;
              const marketing = getPlanMarketing(plan.code, plan.name, plan.duration_days);
              const displayPrice = price
                ? getPremiumDisplayPrice(plan.code, price.amount_minor, displayMarket)
                : null;

              const planActive = plan.is_active;
              const priceActive = Boolean(price?.is_active);
              const canBuy =
                paymentsEnabled &&
                planActive &&
                priceActive &&
                !hasActivePass &&
                !hasRecentTestPayment &&
                paystackEnabled;

              let statusLabel = marketing.badge;
              let statusTone = marketing.badgeTone;
              if (!paymentsEnabled) {
                statusLabel = "Indisponible temporairement";
                statusTone = "paused";
              } else if (!planActive || !priceActive) {
                statusLabel = "Bient\u00f4t disponible";
                statusTone = "soon";
              }

              const isFeatured = plan.code === FEATURED_PLAN_CODE;

              return (
                <div
                  key={plan.id}
                  className={`pricing-card pricing-card--court ${isFeatured ? "is-featured" : ""}`}
                  data-disabled={!canBuy}
                >
                  {(isFeatured || statusTone === "paused" || statusTone === "soon") && (
                    <div className={`pricing-card__status pricing-card__status--${statusTone}`}>{statusLabel}</div>
                  )}
                  <div className="pricing-card__row">
                    <div>
                      <div className="pricing-card__title">{plan.duration_days} jours</div>
                      <div className="pricing-card__access">{marketing.headline}</div>
                    </div>
                    <div className="pricing-card__price">{displayPrice?.primaryLabel ?? "--"}</div>
                  </div>

                  <button
                    type="button"
                    className="pricing-card__cta"
                    disabled={!canBuy || busyCode === plan.code || isBusy}
                    onClick={() => onBuy(plan, price)}
                  >
                    {busyCode === plan.code || isBusy
                      ? "Un instant…"
                      : displayPrice?.ctaLabel ?? marketing.ctaLabel}
                  </button>
                </div>
              );
            })}
          </section>

          <p className="pricing-card__footnote">{PRICING_CURRENCY_MESSAGE}</p>

          <section className="pricing-payments" aria-label={"Comment payer"}>
            <div className="pricing-payments__head">
              <div className="pricing-payments__title">{"Comment payer"}</div>
              <div className="pricing-payments__sub">
                {"Orange Money, MTN MoMo, Wave, Visa ou Mastercard, sur la page sécurisée de Paystack."}
              </div>
            </div>
            <div className="pricing-payments__logos">
                <div className="pricing-payments__logoCard">
                  <img
                    className="pricing-payments__logo pricing-payments__logo--cards"
                    src={cardsLogoSrc}
                    alt="Visa et Mastercard"
                    loading="lazy"
                  />
              </div>
              <div className="pricing-payments__logoCard pricing-payments__logoCard--mobile">
              <div className="pricing-payments__chips" aria-label="Mobile Money : Orange Money, MTN Mobile Money et Wave">
                <span className="pricing-payments__chip pricing-payments__chip--orange">Orange Money</span>
                <span className="pricing-payments__chip pricing-payments__chip--mtn">MTN MoMo</span>
                <span className="pricing-payments__chip pricing-payments__chip--wave">Wave</span>
              </div>
            </div>
            </div>
          </section>

          <PaymentMarketPanel
            resolution={paymentMarket.resolution}
            loading={paymentMarket.loading}
            savingPreference={paymentMarket.savingPreference}
            error={paymentMarket.error}
            canPersistPreference={paymentMarket.canPersistPreference}
            onSelect={handleSelectPaymentMarket}
          />
        </>
      )}
    </section>
  );
}
