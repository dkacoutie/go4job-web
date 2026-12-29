import { useEffect, useRef } from "react";
import AjouterEmail from "./AjouterEmail";

/** Compte ouvert avec un numéro : le service de paiement demande une adresse pour envoyer le reçu. Rien n'est payé ici. */
export default function EmailAvantPaiement() {
  const boite = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    boite.current?.scrollIntoView({ block: "center" });
  }, []);
  return (
    <div className="pricing-info" ref={boite}>
      <p style={{ margin: "0 0 12px" }}>
        <strong>Il te faut une adresse e-mail pour payer.</strong> Ton reçu y arrive. Confirme-la, puis reviens choisir ton Pass. Rien
        n'est débité pour l'instant.
      </p>
      <AjouterEmail bouton="Ajouter mon adresse" retour={window.location.pathname} />
    </div>
  );
}
