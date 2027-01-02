import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { supabase } from "./lib/supabaseClient";
import { useSession } from "./lib/useSession";
import { trackLogin, trackSignUp } from "./lib/analytics";
import { trackMetaEvent } from "./lib/metaPixel";
import { QUICK_ALERT_FINISH_PATH, readPendingAlert, trackFunnel } from "./lib/quickAlert";
import { detectPwaPlatform } from "./lib/pwa";
import { JobRadarBrand } from "./components/PublicHeader";
import { GUIDE_AVATAR_URL, TRUST_LINE } from "./lib/jobradarVoice";
import { composerNumero, garderPaysDuNumero, motDePasseAChanger, paysDuNumero } from "./lib/telephone";
import { garderTelephoneDuProfil, LIEN_MOT_DE_PASSE_WHATSAPP } from "./lib/compteNumero";
import { cibleWhatsApp } from "./lib/ouvrirWhatsApp";
import { useNumeroOuvert } from "./lib/useNumeroOuvert";
import ChampNumero from "./components/ChampNumero";
import "./AuthPage.css";

type AuthLocationState = {
  from?: string;
  /** Numéro déjà écrit avant de partir vers une offre. */
  numero?: string;
  pays?: string;
};

const REDIRECT_STORAGE_KEY = "go4job_auth_redirect_to";
const AUTH_CREDENTIALS_ERROR = "L’adresse e-mail ou le mot de passe ne correspond pas. Vérifie les deux et réessaie.";
const GENERIC_NETWORK_ERROR = "Ça n'a pas marché. Vérifie ta connexion à internet et réessaie.";
const GENERIC_SERVER_ERROR = "Ça n'a pas marché cette fois. Réessaie dans une minute.";
const ACCOUNT_EXISTS_ERROR =
  "Tu as déjà un compte avec cette adresse. Touche « Connecte-toi » sous le formulaire. Si tu as oublié ton mot de passe, on t’envoie un lien.";

const NUMERO_EXISTS_ERROR =
  "Ce numéro a déjà un compte. Touche « Connecte-toi » sous le formulaire. Mot de passe oublié ? Tu pourras le changer là-bas.";
const NUMERO_CREDENTIALS_ERROR = "Le numéro ou le mot de passe ne correspond pas. Vérifie les deux et réessaie.";
const NUMERO_ERROR = "Ce numéro n’est pas complet. Choisis ton pays et vérifie les chiffres.";
const NUMERO_CLOSED_ERROR = "Le compte par numéro ne marche pas pour le moment. Utilise ton adresse e-mail.";

// Numéro ou adresse e-mail (28/12/2026) : le dernier choix est gardé, pour retrouver le bon champ à la connexion.
type Moyen = "numero" | "email";
const MOYEN_KEY = "jr_moyen_connexion";
function moyenGarde(): Moyen | null {
  try {
    const v = localStorage.getItem(MOYEN_KEY);
    return v === "numero" || v === "email" ? v : null;
  } catch {
    return null;
  }
}
function garderMoyen(moyen: Moyen) {
  try {
    localStorage.setItem(MOYEN_KEY, moyen);
  } catch {
    // ignore
  }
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

function readStoredRedirect(): string | null {
  try {
    const v = localStorage.getItem(REDIRECT_STORAGE_KEY);
    if (isSafeInternalPath(v)) return v;
    return null;
  } catch {
    return null;
  }
}

function storeRedirect(path: string) {
  try {
    if (isSafeInternalPath(path)) localStorage.setItem(REDIRECT_STORAGE_KEY, path);
  } catch {
    // ignore
  }
}

function clearStoredRedirect() {
  try {
    localStorage.removeItem(REDIRECT_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export default function AuthPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { session, loading } = useSession();

  // Inscription directe (19/12/2026) : /auth?inscription=1 vient d'un bouton
  // « Créer mon alerte gratuite ». Le visiteur est nouveau : on ouvre le
  // formulaire d'inscription tout de suite, au lieu de la connexion.
  const quickSignup = useMemo(() => new URLSearchParams(location.search).get("inscription") === "1", [location.search]);
  // Achat d'un pass commencé sans compte : on revient sur le pass choisi, pas sur une alerte en attente.
  const passPurchase = useMemo(() => new URLSearchParams(location.search).get("pass") === "1", [location.search]);
  // Inscription ouverte depuis une offre, pour préparer sa candidature : on revient sur cette offre.
  const forApplication = useMemo(() => new URLSearchParams(location.search).get("candidature") === "1", [location.search]);
  // Lien vers la partie WhatsApp du profil, ouvert sans être connecté : on y revient après la connexion.
  const forWhatsApp = /whatsapp/i.test(String(((location.state ?? {}) as AuthLocationState).from ?? ""));
  const pendingAlert = useMemo(
    () => (quickSignup && !passPurchase && !forApplication ? readPendingAlert() : null),
    [quickSignup, passPurchase, forApplication]
  );
  const [mode, setMode] = useState<"signin" | "signup">(quickSignup ? "signup" : "signin");
  // Google refuse la connexion depuis le navigateur intégré de Facebook,
  // Instagram ou WhatsApp (règle publiée par Google en 2021). Un visiteur venu
  // d'une publication tombait sur une page d'erreur : on lui montre directement
  // l'adresse e-mail (26/12/2026). Ailleurs, rien ne change.
  const googleBlocked = useMemo(() => detectPwaPlatform() === "in-app-browser", []);
  const [email, setEmail] = useState("");
  const [numero, setNumero] = useState(() => String(((location.state ?? {}) as AuthLocationState).numero ?? ""));
  const [pays, setPays] = useState(() => ((location.state ?? {}) as AuthLocationState).pays || paysDuNumero());
  // Nouveau visiteur : le numéro d'abord. Connexion : ce qui a servi la dernière fois, sinon l'adresse e-mail.
  const [moyen, setMoyen] = useState<Moyen>(() => (quickSignup ? "numero" : moyenGarde() ?? "email"));
  const numeroOuvert = useNumeroOuvert();
  const parNumero = moyen === "numero" && numeroOuvert === true;
  const [lienWhatsApp, setLienWhatsApp] = useState(false);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Empêche l'effet ci-dessous (déclenché par toute apparition de session) de
  // retracker un sign_up/login déjà suivi explicitement dans handleSubmit()
  // pour le parcours email. Reste à false pour le parcours Google OAuth, qui
  // quitte la page puis revient sur un nouveau montage du composant — cet
  // effet est alors le seul point où on peut détecter la connexion.
  const hasTrackedAuthRef = useRef(false);
  const authCardRef = useRef<HTMLElement | null>(null);

  const redirectTo = useMemo(() => {
    if (pendingAlert) return QUICK_ALERT_FINISH_PATH;
    const st = (location.state ?? {}) as AuthLocationState;
    if (isSafeInternalPath(st.from)) return st.from;

    const stored = readStoredRedirect();
    if (stored) return stored;

    return "/jobradar/feed";
  }, [location.state, pendingAlert]);

  useEffect(() => {
    // Arrivée depuis le bas d'une page d'offres (barre collante) : le
    // navigateur garde la position de défilement, on remonte au formulaire.
    window.scrollTo({ top: 0 });
    if (quickSignup) trackFunnel("page_inscription");
  }, [quickSignup]);

  useEffect(() => {
    if (!loading && session) {
      if (!hasTrackedAuthRef.current) {
        hasTrackedAuthRef.current = true;

        // Ne tracker que si cette apparition de session vient réellement d'un
        // retour Google OAuth (marqueur ?code= ou #access_token= dans l'URL,
        // ajoutés par le fournisseur/Supabase au retour). Sans ce garde, un
        // utilisateur déjà connecté qui atterrit simplement sur /auth (lien
        // direct, retour arrière...) déclencherait à tort un événement
        // login/sign_up alors qu'aucune authentification n'a eu lieu ici.
        const cameFromOAuthRedirect =
          window.location.hash.includes("access_token") || new URLSearchParams(window.location.search).has("code");

        if (cameFromOAuthRedirect) {
          // Pas de point d'appel explicite comme pour le formulaire email
          // (signInWithOAuth ne fait que rediriger vers Google) : on
          // distingue sign_up de login via l'écart entre la date de création
          // du compte et celle de cette connexion — un écart de quelques
          // secondes signale un compte tout juste créé.
          const createdAt = session.user.created_at ? new Date(session.user.created_at).getTime() : null;
          const lastSignInAt = session.user.last_sign_in_at
            ? new Date(session.user.last_sign_in_at).getTime()
            : null;
          const isBrandNew =
            createdAt !== null && lastSignInAt !== null && Math.abs(lastSignInAt - createdAt) < 15_000;

          if (isBrandNew) {
            trackSignUp({ method: "google" });
            trackMetaEvent("CompleteRegistration", { content_name: "google" });
          } else {
            trackLogin({ method: "google" });
          }
        }
      }

      clearStoredRedirect();
      navigate(redirectTo, { replace: true });
    }
  }, [loading, session, navigate, redirectTo]);

  const canSubmit = useMemo(() => {
    return (parNumero ? numero.trim().length > 3 : email.trim().length > 3) && password.length >= 6;
  }, [parNumero, numero, email, password]);

  /** Inscription ou connexion avec un numéro : aucun SMS, aucun code. Le message envoyé à Ama le confirme ensuite. */
  async function submitNumero() {
    setInfoMsg(null);
    const phone = composerNumero(pays, numero);
    if (!phone) {
      setErrorMsg(numero.trim() ? (pays || /^(\+|00)/.test(numero.trim()) ? NUMERO_ERROR : "Choisis le pays de ton numéro.") : "Écris ton numéro WhatsApp.");
      return;
    }
    const faible = mode === "signup" ? motDePasseAChanger(password, phone) : password ? null : "Écris ton mot de passe.";
    if (faible) {
      setErrorMsg(faible);
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      garderPaysDuNumero(pays);
      const { data, error } =
        mode === "signup" ? await supabase.auth.signUp({ phone, password }) : await supabase.auth.signInWithPassword({ phone, password });
      if (error) {
        const code = error.code ?? "";
        if (code === "phone_provider_disabled" || code === "sms_send_failed") {
          setMoyen("email");
          setErrorMsg(NUMERO_CLOSED_ERROR);
        } else if (error.status === 429) setErrorMsg("Trop d’essais d’un coup. Réessaie dans quelques minutes.");
        else if (!error.status) setErrorMsg(GENERIC_NETWORK_ERROR);
        else if (mode === "signin") setErrorMsg(NUMERO_CREDENTIALS_ERROR);
        else if (code === "user_already_exists" || code === "phone_exists" || /already/i.test(error.message)) setErrorMsg(NUMERO_EXISTS_ERROR);
        else if (code === "weak_password") setErrorMsg("Ce mot de passe est trop facile à deviner. Choisis-en un autre.");
        else setErrorMsg(GENERIC_SERVER_ERROR);
        return;
      }
      if (mode === "signup" && data.user && (data.user.identities ?? []).length === 0) {
        setErrorMsg(NUMERO_EXISTS_ERROR);
        return;
      }
      hasTrackedAuthRef.current = true;
      garderMoyen("numero");
      if (mode === "signup") {
        trackSignUp({ method: "phone" });
        trackMetaEvent("CompleteRegistration", { content_name: "phone" });
        trackFunnel("compte_cree");
        if (data.user) void garderTelephoneDuProfil(data.user.id, pays, phone);
      } else {
        trackLogin({ method: "phone" });
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit() {
    if (busy) return;
    if (parNumero) return submitNumero();
    if (!canSubmit) {
      setInfoMsg(null);
      setErrorMsg(
        email.trim().length > 3
          ? mode === "signup"
            ? "Choisis un mot de passe d'au moins 6 caractères."
            : "Écris ton mot de passe."
          : "Écris ton adresse e-mail.",
      );
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);

    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) {
          // Selon la configuration, GoTrue peut aussi repondre par une erreur
          // explicite "User already registered" (code user_already_exists).
          const alreadyExists =
            (error as { code?: string }).code === "user_already_exists" ||
            /already registered|already exists/i.test(error.message ?? "");
          setErrorMsg(alreadyExists ? ACCOUNT_EXISTS_ERROR : GENERIC_SERVER_ERROR);
          return;
        }

        // Quand l'e-mail a déjà un compte confirmé, Supabase ne renvoie pas
        // d'erreur (protection anti-énumération intégrée à GoTrue) : il renvoie
        // un utilisateur sans identité (identities: []). C'est le signal
        // documenté par Supabase pour distinguer "compte déjà existant" de
        // "nouveau compte créé", sans ajouter de nouvel endpoint qui
        // permettrait de tester l'existence d'un email indépendamment d'un
        // vrai essai d'inscription.
        const identities = data.user?.identities ?? [];
        if (data.user && identities.length === 0) {
          setErrorMsg(ACCOUNT_EXISTS_ERROR);
          return;
        }

        // Compte réellement créé (identities non vide) : on tracke ici, et on
        // marque le ref pour que l'effet de redirection ci-dessus ne retracke
        // pas une seconde fois quand la session apparaît juste après.
        hasTrackedAuthRef.current = true;
        garderMoyen("email");
        trackSignUp({ method: "email" });
        trackMetaEvent("CompleteRegistration", { content_name: "email" });
        trackFunnel("compte_cree");

        if (!data.session) {
          setInfoMsg("Ton compte est créé. Ouvre l’e-mail qu’on vient de t’envoyer pour confirmer ton adresse, puis connecte-toi.");
          return;
        }

        return;
      }

      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setErrorMsg(AUTH_CREDENTIALS_ERROR);
        return;
      }

      hasTrackedAuthRef.current = true;
      garderMoyen("email");
      trackLogin({ method: "email" });
    } finally {
      setBusy(false);
    }
  }

  async function signInWithGoogle() {
    if (busy) return;

    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);

    try {
      storeRedirect(redirectTo);

      const oauthRedirectTo = `${window.location.origin}/auth`;

      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: oauthRedirectTo },
      });

      if (error) {
        setErrorMsg(GENERIC_NETWORK_ERROR);
        clearStoredRedirect();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleForgotPassword() {
    if (parNumero) {
      setErrorMsg(null);
      setInfoMsg(null);
      setLienWhatsApp(true);
      return;
    }
    const e = email.trim();
    if (!e) {
      setErrorMsg("Écris d’abord ton adresse e-mail, on t’envoie le lien dessus.");
      setInfoMsg(null);
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);

    try {
      const redirectTo = `${window.location.origin}/reset-password`;
      const { error } = await supabase.auth.resetPasswordForEmail(e, { redirectTo });
      if (error) {
        setErrorMsg(GENERIC_NETWORK_ERROR);
        return;
      }

      setInfoMsg("C’est envoyé. Ouvre l’e-mail pour choisir un nouveau mot de passe (regarde aussi dans les spams).");
    } finally {
      setBusy(false);
    }
  }

  const scrollAuthCardIntoView = () => {
    if (!window.matchMedia("(max-width: 920px)").matches) return;

    window.requestAnimationFrame(() => {
      authCardRef.current?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "start",
      });
    });
  };

  const switchMode = (next: "signin" | "signup") => {
    setErrorMsg(null);
    setInfoMsg(null);
    setMode(next);
    setLienWhatsApp(false);
    if (next === "signup") setMoyen("numero");
    scrollAuthCardIntoView();
  };

  return (
    <div className={`auth-shell auth-shell--v2${quickSignup && mode === "signup" ? " auth-shell--quick" : ""}`}>
      <div className="auth-top">
        <button
          type="button"
          className="auth-brand"
          onClick={() => navigate("/")}
          aria-label="JobRadar, retour à l'accueil"
        >
          <JobRadarBrand />
        </button>
        <button type="button" className="auth-topLink" onClick={() => navigate("/offres")}>
          Voir les offres sans compte
        </button>
      </div>

      <div className="auth-main">
        <aside className="card" ref={authCardRef}>
          {!quickSignup && (
          <div className="auth-tabs" role="tablist" aria-label="Connexion ou inscription">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signin"}
              className={`auth-tab${mode === "signin" ? " is-on" : ""}`}
              onClick={() => switchMode("signin")}
            >
              Se connecter
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signup"}
              className={`auth-tab${mode === "signup" ? " is-on" : ""}`}
              onClick={() => switchMode("signup")}
            >
              Créer un compte
            </button>
          </div>
          )}

          <h1 className="auth-title">
            {mode === "signup"
              ? passPurchase
                ? "Ton compte, puis ton pass"
                : forApplication
                ? "Ama écrit ta candidature"
                : quickSignup
                ? "Où t'envoyer les offres ?"
                : "Crée ton compte gratuit"
              : "Content de te revoir"}
          </h1>

          <p className="sub">
            {forWhatsApp
              ? "Ensuite, tu arrives sur le bouton qui active Ama sur WhatsApp."
              : mode === "signup"
              ? passPurchase
                ? "Une minute suffit. Ensuite, tu reviens sur ton pass pour le payer par Mobile Money ou par carte."
                : forApplication
                ? "Crée ton compte gratuit pour la recevoir. Tu relis, tu ajoutes ton CV, tu envoies."
                : quickSignup
                ? `On crée ton compte gratuit et Ama t'envoie les ${pendingAlert?.keyword ? `offres « ${pendingAlert.keyword} »` : "nouvelles offres"} ${
                    parNumero ? "sur WhatsApp" : "le matin par e-mail"
                  }. Tu arrêtes quand tu veux.`
                : `Reçois les offres de ton métier ${parNumero ? "sur WhatsApp" : "le matin"}. Ama écrit aussi une candidature par semaine.`
              : "Retrouve tes offres, tes alertes et tes candidatures."}
          </p>

          {!googleBlocked && (
            <>
              <button className="btn wFull btnGoogle" type="button" disabled={busy} onClick={signInWithGoogle}>
                <svg className="googleIcon" viewBox="0 0 48 48" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.35 1.54 7.8 2.83l5.68-5.68C34.1 3.6 29.6 1.5 24 1.5 14.61 1.5 6.51 6.88 2.56 14.7l6.63 5.15C11.02 13.52 17.02 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.5 24.5c0-1.64-.15-3.22-.43-4.75H24v9h12.65c-.55 2.97-2.2 5.49-4.67 7.2l7.17 5.57C43.56 37.41 46.5 31.51 46.5 24.5z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M9.19 28.85A14.5 14.5 0 0 1 8.43 24c0-1.69.29-3.33.76-4.85L2.56 14.7A23.97 23.97 0 0 0 .5 24c0 3.89.93 7.58 2.56 10.9l6.13-6.05z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 46.5c5.6 0 10.29-1.85 13.72-5.03l-7.17-5.57c-1.99 1.34-4.53 2.13-6.55 2.13-6.98 0-12.98-4.02-14.81-10.33l-6.63 5.15C6.51 41.12 14.61 46.5 24 46.5z"
                  />
                </svg>
                Continuer avec Google
              </button>

              <div className="auth-divider">
                <span>{numeroOuvert === false ? "ou avec ton adresse e-mail" : "ou"}</span>
              </div>
            </>
          )}

          {numeroOuvert !== false && (
          <div className="auth-tabs" role="group" aria-label="Numéro ou adresse e-mail" style={numeroOuvert === null ? { visibility: "hidden" } : undefined}>
            {(["numero", "email"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={moyen === m}
                className={`auth-tab${moyen === m ? " is-on" : ""}`}
                onClick={() => {
                  setMoyen(m);
                  setErrorMsg(null);
                  setInfoMsg(null);
                  setLienWhatsApp(false);
                }}
              >
                {m === "numero" ? "Numéro WhatsApp" : "Adresse e-mail"}
              </button>
            ))}
          </div>
          )}

          <form
            className="form"
            style={numeroOuvert === null ? { visibility: "hidden" } : undefined}
            onSubmit={(e) => {
              e.preventDefault();
              handleSubmit();
            }}
          >
            {parNumero ? (
              <ChampNumero
                pays={pays}
                onPays={setPays}
                numero={numero}
                onNumero={setNumero}
                autoComplete={mode === "signin" ? "username" : "tel-national"}
              />
            ) : (
            <label className="label">
              Adresse e-mail
              <input
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="email"
                inputMode="email"
                placeholder="prenom.nom@exemple.com"
                autoComplete="email"
              />
            </label>
            )}

            <label className="label">
              <span className="auth-labelRow">
                {mode === "signup" ? "Choisis un mot de passe" : "Mot de passe"}
                {mode === "signin" && (
                  <button type="button" className="auth-linkBtn" onClick={handleForgotPassword} disabled={busy}>
                    Mot de passe oublié ?
                  </button>
                )}
              </span>
              <span className="auth-pwd">
                <input
                  className="input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  type={showPassword ? "text" : "password"}
                  placeholder={mode === "signup" ? `${parNumero ? 8 : 6} caractères minimum` : "Ton mot de passe"}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                />
                <button
                  type="button"
                  className="auth-pwdToggle"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                >
                  {showPassword ? "Masquer" : "Afficher"}
                </button>
              </span>
            </label>

            {errorMsg && (
              <div className="error" role="alert">
                {errorMsg}
              </div>
            )}
            {infoMsg && (
              <div className="auth-info" role="status">
                {infoMsg}
              </div>
            )}
            {lienWhatsApp && (
              <div className="auth-info" role="status">
                <p>WhatsApp s'ouvre avec un message déjà écrit pour Ama. Envoie-le depuis le numéro de ton compte : elle te répond avec un lien.</p>
                <a className="btn wFull" href={LIEN_MOT_DE_PASSE_WHATSAPP} {...cibleWhatsApp()}>
                  Recevoir mon lien sur WhatsApp
                </a>
              </div>
            )}

            <button className="btn btnPrimary btnLg wFull" disabled={busy} type="submit">
              {busy
                ? "Un instant…"
                : mode === "signup"
                  ? quickSignup && !passPurchase && !forApplication
                    ? "Recevoir mes offres"
                    : "Créer mon compte gratuit"
                  : "Se connecter"}
            </button>

            {parNumero && mode === "signup" && (
              <p className="auth-note">
                Ton numéro sert à te connecter et à recevoir les messages d'Ama. Personne d'autre ne le voit. <a href="/privacy">Confidentialité</a>
              </p>
            )}

            {googleBlocked && mode === "signin" && (
              <p className="auth-switch">
                Ton compte est lié à Google ? Ouvre cette page dans Chrome ou Safari pour te connecter.
              </p>
            )}

            <p className="auth-switch">
              {mode === "signin" ? "Pas encore de compte ? " : "Tu as déjà un compte ? "}
              <button type="button" className="auth-linkBtn" onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}>
                {mode === "signin" ? "Crée-le en une minute" : "Connecte-toi"}
              </button>
            </p>
          </form>
        </aside>

        <section className="hero" aria-label="Ce que ton compte t'apporte">
          <div className="hero-content">
            <div className="auth-ama">
              <img src={GUIDE_AVATAR_URL} alt="" width={48} height={48} decoding="async" />
              <p>
                <strong>Avec ton compte gratuit,</strong> je cherche les nouvelles offres pour toi.
              </p>
            </div>
            <ul className="auth-benefits">
              <li>
                <strong>Les offres de ton métier</strong>
                <span>{numeroOuvert ? "Elles arrivent sur WhatsApp ou par e-mail." : "Elles arrivent le matin par e-mail."}</span>
              </li>
              <li>
                <strong>Une candidature écrite chaque semaine</strong>
                <span>Tu choisis l'offre, je l'écris. Tu la relis et tu l'envoies.</span>
              </li>
              <li>
                <strong>Tes candidatures au même endroit</strong>
                <span>Tu vois à qui tu as écrit et quand relancer.</span>
              </li>
            </ul>
            <p className="auth-trust">{TRUST_LINE}</p>
          </div>
        </section>
      </div>
    </div>
  );
}
