import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "./lib/supabaseClient";
import { useSession } from "./lib/useSession";
import { JobRadarBrand } from "./components/PublicHeader";
import "./AuthPage.css";

export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const { session, loading } = useSession();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Quand on ouvre le lien de reset, Supabase crée une session "recovery".
  // Si on n'a aucune session après chargement, on ne peut pas changer le mot de passe.
  const canReset = useMemo(() => {
    const pOk = password.length >= 6;
    const same = password === confirm;
    return pOk && same;
  }, [password, confirm]);

  useEffect(() => {
    if (loading) return;

    if (!session) {
      setErrorMsg(
        "Ce lien a expiré. Reviens sur la page de connexion et touche « Mot de passe oublié ? » pour en recevoir un nouveau."
      );
    }
  }, [loading, session]);

  async function handleReset() {
    if (busy) return;
    setErrorMsg(null);
    setInfoMsg(null);

    if (!session) {
      setErrorMsg(
        "Ce lien de réinitialisation n’est plus valide. Demande un nouveau lien depuis la page de connexion."
      );
      return;
    }

    if (password.length < 6) {
      setErrorMsg("Le mot de passe doit contenir au moins 6 caractères.");
      return;
    }

    if (password !== confirm) {
      setErrorMsg("Les deux mots de passe ne sont pas identiques.");
      return;
    }

    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;

      setInfoMsg("C’est fait : ton nouveau mot de passe est enregistré. Tu peux te connecter.");
      await supabase.auth.signOut();
      navigate("/auth", { replace: true });
    } catch {
      setErrorMsg("Une erreur temporaire est survenue. Réessaie dans quelques instants.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-shell auth-shell--v2 auth-shell--reset">
      <div className="auth-top">
        <button
          type="button"
          className="auth-brand"
          onClick={() => navigate("/")}
          aria-label="JobRadar, retour à l'accueil"
        >
          <JobRadarBrand />
        </button>

        <a
          href="#"
          onClick={(e) => {
            e.preventDefault();
            navigate("/auth", { replace: true });
          }}
        >
          Retour à la connexion
        </a>
      </div>

      <div className="auth-main">
        <section className="hero">
          <div className="hero-content">
            <h1 className="auth-title">Nouveau mot de passe</h1>
            <p>Choisis un nouveau mot de passe pour ton compte.</p>

            <div className="hero-badges">
              <div className="badge">Simple</div>
              <div className="badge">Sécurisé</div>
              <div className="badge">Rapide</div>
            </div>
          </div>
        </section>

        <aside className="card">
          <h2>Nouveau mot de passe</h2>
          <p className="sub">Minimum 6 caractères.</p>

          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              handleReset();
            }}
          >
            <label className="label">
              Nouveau mot de passe
              <input
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                type="password"
                placeholder="Minimum 6 caractères"
                autoComplete="new-password"
                disabled={busy}
              />
            </label>

            <label className="label">
              Confirmer le mot de passe
              <input
                className="input"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                type="password"
                placeholder="Répète le mot de passe"
                autoComplete="new-password"
                disabled={busy}
              />
            </label>

            {errorMsg && <div className="alert">{errorMsg}</div>}
            {infoMsg && <div className="alert success">{infoMsg}</div>}

            <button className="btn btnPrimary btnWide" type="submit" disabled={!canReset || busy}>
              {busy ? "Mise à jour..." : "Mettre à jour"}
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}
