import { useState, type FormEvent } from "react";
import { ajouterEmail, TEXTE_AJOUT_EMAIL } from "../lib/compteNumero";
import "./ChampNumero.css";

/** Champ « adresse e-mail » d'un compte ouvert avec un numéro. */
export default function AjouterEmail({ bouton, retour }: { bouton: string; retour?: string }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [envoye, setEnvoye] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErreur(null);
    const r = await ajouterEmail(email, retour);
    setBusy(false);
    if (r === "ok") setEnvoye(email.trim().toLowerCase());
    else setErreur(TEXTE_AJOUT_EMAIL[r]);
  }

  if (envoye) {
    return (
      <div className="ajouterEmail" role="status">
        <p className="ajouterEmail__envoye">
          <strong>Ouvre ta boîte e-mail.</strong> Un message vient de partir à {envoye} : touche son lien pour confirmer ton adresse.
        </p>
        <button className="ajouterEmail__changer" type="button" onClick={() => setEnvoye(null)}>
          Changer d'adresse
        </button>
      </div>
    );
  }

  return (
    <form className="ajouterEmail" onSubmit={envoyer} noValidate>
      <label>
        Ton adresse e-mail
        <input
          className="input"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="prenom.nom@exemple.com"
        />
      </label>
      {erreur && (
        <p className="ajouterEmail__erreur" role="alert">
          {erreur}
        </p>
      )}
      <button className="btn btnPrimary" type="submit" disabled={busy}>
        {busy ? "Un instant…" : bouton}
      </button>
    </form>
  );
}
