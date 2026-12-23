import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { supabase } from "./lib/supabaseClient";
import { isCapCarriere } from "./lib/brand";
import { useSession } from "./lib/useSession";
import { trackLogin, trackSignUp } from "./lib/analytics";
import { trackMetaEvent } from "./lib/metaPixel";
import { QUICK_ALERT_FINISH_PATH, readPendingAlert, trackFunnel } from "./lib/quickAlert";
import { JobRadarBrand } from "./components/PublicHeader";
import { GUIDE_AVATAR_URL, TRUST_LINE } from "./lib/jobradarVoice";
import capCarriereLogo from "./assets/capcarriere-logo.png";
import "./AuthPage.css";

type AuthLocationState = {
  from?: string;
};

const REDIRECT_STORAGE_KEY = "go4job_auth_redirect_to";
const AUTH_CREDENTIALS_ERROR = "L’adresse e-mail ou le mot de passe ne correspond pas. Vérifie les deux et réessaie.";
const GENERIC_NETWORK_ERROR = "Une erreur est survenue. Vérifie ta connexion et réessaie.";
const GENERIC_SERVER_ERROR = "Une erreur temporaire est survenue. Réessaie dans quelques instants.";
const ACCOUNT_EXISTS_ERROR =
  "Un compte existe déjà avec cette adresse email. Touche « Se connecter » en haut du formulaire. Si tu as oublié ton mot de passe, on t’envoie un lien.";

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
  const pendingAlert = useMemo(() => (quickSignup && !passPurchase ? readPendingAlert() : null), [quickSignup, passPurchase]);
  const [mode, setMode] = useState<"signin" | "signup">(quickSignup ? "signup" : "signin");
  const [email, setEmail] = useState("");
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

    // Sur l'adresse CapCarrière, les pages JobRadar renvoient vers jobradar.go4jobapp.com :
    // on ramène donc le candidat dans son espace Études en France.
    const surCapCarriere = isCapCarriere();
    const stored = readStoredRedirect();
    if (stored && !(surCapCarriere && stored.startsWith("/jobradar"))) return stored;

    return surCapCarriere ? "/etudes-en-france/espace" : "/jobradar/feed";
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
    return email.trim().length > 3 && password.length >= 6;
  }, [email, password]);

  async function handleSubmit() {
    if (!canSubmit || busy) return;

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
        trackSignUp({ method: "email" });
        trackMetaEvent("CompleteRegistration", { content_name: "email" });
        trackFunnel("compte_cree");

        if (!data.session) {
          setInfoMsg(isCapCarriere() ? "Votre compte est créé. Ouvrez l’e-mail que nous venons de vous envoyer pour confirmer votre adresse, puis connectez-vous." : "Ton compte est créé. Ouvre l’e-mail qu’on vient de t’envoyer pour confirmer ton adresse, puis connecte-toi.");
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
    const e = email.trim();
    if (!e) {
      setErrorMsg(isCapCarriere() ? "Écrivez d’abord votre adresse e-mail : nous y envoyons le lien." : "Écris d’abord ton adresse e-mail, on t’envoie le lien dessus.");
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

      setInfoMsg(isCapCarriere() ? "C’est envoyé. Ouvrez l’e-mail pour choisir un nouveau mot de passe (regardez aussi dans les spams)." : "C’est envoyé. Ouvre l’e-mail pour choisir un nouveau mot de passe (regarde aussi dans les spams).");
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
    scrollAuthCardIntoView();
  };

  // Sur l'adresse CapCarrière, la page garde l'habillage et le vouvoiement de CapCarrière.
  const cc = isCapCarriere();

  return (
    <div className={`auth-shell auth-shell--v2${quickSignup && mode === "signup" ? " auth-shell--quick" : ""}`}>
      <div className="auth-top">
        <button
          type="button"
          className="auth-brand"
          onClick={() => navigate("/")}
          aria-label={cc ? "CapCarrière, retour à l'accueil" : "JobRadar, retour à l'accueil"}
        >
          {cc ? <img src={capCarriereLogo} alt="CapCarrière" width={70} height={53} /> : <JobRadarBrand />}
        </button>
        {cc ? (
          <button type="button" className="auth-topLink" onClick={() => navigate("/etudes-en-france")}>
            Voir le pack Études en France
          </button>
        ) : (
          <button type="button" className="auth-topLink" onClick={() => navigate("/offres")}>
            Voir les offres sans compte
          </button>
        )}
      </div>

      <div className="auth-main">
        <aside className="card" ref={authCardRef}>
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

          <h1 className="auth-title">
            {cc
              ? mode === "signup"
                ? "Créez votre compte gratuit"
                : "Bon retour sur CapCarrière"
              : mode === "signup"
              ? passPurchase
                ? "Crée ton compte pour activer ton pass"
                : quickSignup
                ? "Dernière étape : où t'envoyer tes offres ?"
                : "Crée ton compte gratuit"
              : "Content de te revoir"}
          </h1>

          <p className="sub">
            {cc
              ? mode === "signup"
                ? "Une minute suffit. Votre compte donne accès à l'essai gratuit : une séance de 5 questions d'entretien, avec un retour sur chaque réponse."
                : "Retrouvez votre espace Études en France : votre parcours, vos vœux et vos séances d'entretien."
              : mode === "signup"
              ? passPurchase
                ? "Une minute suffit. Ensuite, tu reviens sur ton pass pour le payer par Mobile Money ou par carte."
                : quickSignup
                ? pendingAlert?.keyword
                  ? `Les nouvelles offres pour « ${pendingAlert.keyword} » arriveront dès que ton compte est créé. Gratuit, et tu arrêtes quand tu veux.`
                  : "Tes nouvelles offres arriveront dès que ton compte est créé. Gratuit, et tu arrêtes quand tu veux."
                : "Une minute suffit. Tu recevras les offres de ton métier et tu suivras tes candidatures."
              : "Retrouve tes offres, tes alertes et tes candidatures."}
          </p>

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
            <span>{cc ? "ou avec votre adresse e-mail" : "ou avec ton adresse e-mail"}</span>
          </div>

          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              handleSubmit();
            }}
          >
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

            <label className="label">
              <span className="auth-labelRow">
                Mot de passe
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
                  placeholder={mode === "signup" ? "6 caractères minimum" : cc ? "Votre mot de passe" : "Ton mot de passe"}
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

            <button className="btn btnPrimary btnLg wFull" disabled={!canSubmit || busy} type="submit">
              {busy
                ? "Un instant…"
                : mode === "signup"
                  ? quickSignup && !passPurchase
                    ? "Créer mon compte gratuit"
                    : "Créer mon compte gratuit"
                  : "Se connecter"}
            </button>

            <p className="auth-switch">
              {mode === "signin" ? "Pas encore de compte ? " : cc ? "Vous avez déjà un compte ? " : "Tu as déjà un compte ? "}
              <button type="button" className="auth-linkBtn" onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}>
                {mode === "signin" ? (cc ? "Créez-le en une minute" : "Crée-le en une minute") : cc ? "Connectez-vous" : "Connecte-toi"}
              </button>
            </p>
          </form>
        </aside>

        {cc ? (
          <section className="hero" aria-label="Ce que votre compte vous apporte">
            <div className="hero-content">
              <div className="auth-ama">
                <img src={capCarriereLogo} alt="" width={64} height={48} decoding="async" />
                <p>
                  <strong>Préparez votre procédure Études en France</strong> avec un outil qui part de votre vrai parcours.
                </p>
              </div>
              <ul className="auth-benefits">
                <li>
                  <strong>L'entraînement à l'entretien</strong>
                  <span>Des questions comme celles du conseiller, une note et une réponse mieux dite pour chacune.</span>
                </li>
                <li>
                  <strong>Votre projet d'études</strong>
                  <span>Un texte qui relie votre parcours, vos formations et votre projet professionnel.</span>
                </li>
                <li>
                  <strong>Un texte pour chaque vœu</strong>
                  <span>Écrit pour la formation et l'établissement visés.</span>
                </li>
              </ul>
              <p className="auth-trust">Vous relisez et envoyez vous-même vos textes. Rien ne part sans vous.</p>
            </div>
          </section>
        ) : (
        <section className="hero" aria-label="Ce que ton compte t'apporte">
          <div className="hero-content">
            <div className="auth-ama">
              <img src={GUIDE_AVATAR_URL} alt="" width={48} height={48} decoding="async" />
              <p>
                <strong>Avec ton compte gratuit,</strong> je surveille les nouvelles offres pour toi.
              </p>
            </div>
            <ul className="auth-benefits">
              <li>
                <strong>Des alertes sur ton métier</strong>
                <span>Les nouvelles offres arrivent par e-mail, sans avoir à revenir chercher.</span>
              </li>
              <li>
                <strong>Une candidature prête chaque semaine</strong>
                <span>Je prépare l'e-mail pour une offre : l'adresse, l'objet et le message. Tu l'envoies toi-même.</span>
              </li>
              <li>
                <strong>Tes candidatures au même endroit</strong>
                <span>Tu vois à qui tu as écrit et quand relancer.</span>
              </li>
            </ul>
            <p className="auth-trust">{TRUST_LINE}</p>
          </div>
        </section>
        )}
      </div>
    </div>
  );
}
