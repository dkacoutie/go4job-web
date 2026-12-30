import { useState } from "react";
import type { LienWhatsApp } from "../lib/useLienWhatsApp";
import AjouterEmail from "./AjouterEmail";
import SecoursWhatsApp from "./SecoursWhatsApp";
import "./ChoixCanal.css";

/**
 * WhatsApp ou e-mail, au choix, pour un compte ouvert avec un numéro : sans l'un des deux, aucune offre ne lui parvient.
 * enAttente : adresse déjà donnée, dont le lien reçu par e-mail n'est pas encore touché.
 */
export default function ChoixCanal({ whatsapp, enAttente }: { whatsapp: LienWhatsApp; enAttente?: string | null }) {
  const ferme = whatsapp.etat === "closed";
  const [parEmail, setParEmail] = useState(false);
  const [changer, setChanger] = useState(false);

  if (ferme || parEmail) {
    return (
      <div className="choixCanal">
        {enAttente && !changer ? (
          <>
            <p className="choixCanal__note">
              <strong>Ouvre ta boîte e-mail.</strong> Un message est parti à {enAttente} : touche son lien pour confirmer ton adresse.
            </p>
            <button className="btn choixCanal__btn" type="button" onClick={() => setChanger(true)}>
              Renvoyer ou changer d'adresse
            </button>
          </>
        ) : (
          <AjouterEmail bouton="Recevoir mes offres par e-mail" />
        )}
        {!ferme && (
          <button className="choixCanal__retour" type="button" onClick={() => setParEmail(false)}>
            Choisir WhatsApp
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="choixCanal">
      <button className="btn btnPrimary choixCanal__btn" type="button" onClick={() => void whatsapp.ouvrir()} disabled={whatsapp.busy}>
        {whatsapp.busy ? "Ouverture…" : whatsapp.message ? "Rouvrir WhatsApp" : "Sur WhatsApp"}
      </button>
      <button className="btn choixCanal__btn" type="button" onClick={() => setParEmail(true)}>
        {enAttente ? "Par e-mail : adresse à confirmer" : "Par e-mail"}
      </button>
      {whatsapp.error && (
        <p className="choixCanal__erreur" role="alert">
          {whatsapp.error}
        </p>
      )}
      {whatsapp.message ? (
        <SecoursWhatsApp message={whatsapp.message} />
      ) : (
        <p className="choixCanal__note">
          WhatsApp s'ouvre avec un message déjà écrit pour Ama. <strong>Touche Envoyer</strong>, elle te répond tout de suite.
        </p>
      )}
    </div>
  );
}
