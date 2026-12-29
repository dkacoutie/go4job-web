import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "./lib/supabaseClient";
import { LIEN_MOT_DE_PASSE_WHATSAPP } from "./lib/compteNumero";
import { cibleWhatsApp } from "./lib/ouvrirWhatsApp";
import { motDePasseAChanger } from "./lib/telephone";
import { JobRadarBrand } from "./components/PublicHeader";
import "./AuthPage.css";

// /mdp#JETON (28/12/2026) : lien envoyé par Ama sur WhatsApp à un compte ouvert avec un numéro. Le jeton reste après le
// #, donc hors des journaux du site. Il ne sert que lorsque la personne enregistre : ouvrir la page ne le consomme pas.
function lireJeton() {
  const jeton = window.location.hash.replace(/^#/, "").trim().toUpperCase();
  return /^[A-Z0-9]{16}$/.test(jeton) ? jeton : null;
}

export default function NouveauMotDePassePage() {
  const navigate = useNavigate();
  const [jeton] = useState(lireJeton);
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [perime, setPerime] = useState(jeton === null);
  const [numero, setNumero] = useState<string | null>(null);

  async function enregistrer(e: FormEvent) {
    e.preventDefault();
    if (busy || !jeton) return;
    const faible = motDePasseAChanger(password, null);
    if (faible) {
      setErreur(faible);
      return;
    }
    setBusy(true);
    setErreur(null);
    const { data, error } = await supabase.functions.invoke("jobradar_whatsapp/mdp", { body: { jeton, mot_de_passe: password } });
    // Un refus (410, 422) porte sa raison dans la réponse.
    let r = data as { ok?: boolean; code?: string; numero?: string } | null;
    const reponse = (error as { context?: unknown } | null)?.context;
    if (!r && reponse instanceof Response) r = await reponse.json().catch(() => null);
    if (!r) {
      setBusy(false);
      setErreur("Ça n'a pas marché cette fois. Réessaie dans une minute.");
      return;
    }
    if (!r.ok) {
      setBusy(false);
      if (r.code === "lien") setPerime(true);
      else if (r.code === "mot_de_passe") setErreur("Ce mot de passe est trop facile à deviner. Choisis-en un autre.");
      else setErreur("Ça n'a pas marché cette fois. Réessaie dans une minute.");
      return;
    }
    // Le jeton a servi : il quitte la barre d'adresse.
    window.history.replaceState(null, "", "/mdp");
    const phone = `+${r.numero ?? ""}`;
    const { error: connexion } = await supabase.auth.signInWithPassword({ phone, password });
    setBusy(false);
    if (connexion) setNumero(phone);
    else navigate("/jobradar/feed", { replace: true });
  }

  return (
    <div className="auth-shell auth-shell--v2 auth-shell--reset">
      <div className="auth-top">
        <button type="button" className="auth-brand" onClick={() => navigate("/")} aria-label="JobRadar, retour à l'accueil">
          <JobRadarBrand />
        </button>
        <Link to="/auth">Retour à la connexion</Link>
      </div>

      <div className="auth-main">
        <section className="card mdp-card">
          {numero ? (
            <>
              <h1 className="mdp-titre">Ton mot de passe est changé</h1>
              <p className="sub">Connecte-toi avec ton numéro et ton nouveau mot de passe.</p>
              <Link className="btn btnPrimary btnWide" to="/auth">
                Me connecter
              </Link>
            </>
          ) : perime ? (
            <>
              <h1 className="mdp-titre">Ce lien ne marche plus</h1>
              <p className="sub">Il sert une seule fois, pendant 15 minutes. Demande un nouveau lien à Ama : le message est déjà écrit.</p>
              <a className="btn btnPrimary btnWide" href={LIEN_MOT_DE_PASSE_WHATSAPP} {...cibleWhatsApp()}>
                Recevoir un nouveau lien
              </a>
            </>
          ) : (
            <>
              <h1 className="mdp-titre">Choisis ton nouveau mot de passe</h1>
              <p className="sub">8 caractères au moins. Tes autres appareils seront déconnectés.</p>
              <form className="form" onSubmit={enregistrer}>
                <label className="label">
                  Nouveau mot de passe
                  <input
                    className="input"
                    type={visible ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    autoFocus
                  />
                </label>
                <label className="mdp-voir">
                  <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
                  Voir ce que j'écris
                </label>
                {erreur && (
                  <div className="alert" role="alert">
                    {erreur}
                  </div>
                )}
                <button className="btn btnPrimary btnWide" type="submit" disabled={busy}>
                  {busy ? "Un instant…" : "Changer mon mot de passe"}
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
