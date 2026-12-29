import { useState } from "react";
import { AMA_A_COMPOSER } from "../lib/compteNumero";
import type { MessageAma } from "../lib/useLienWhatsApp";
import "./SecoursWhatsApp.css";

/** WhatsApp ne s'est pas ouvert : le numéro d'Ama et le message à envoyer, à la main. */
export default function SecoursWhatsApp({ message }: { message: MessageAma }) {
  const [copie, setCopie] = useState<"non" | "oui" | "echec">("non");

  async function copier() {
    try {
      await navigator.clipboard.writeText(message.text);
      setCopie("oui");
    } catch {
      setCopie("echec");
    }
  }

  return (
    <div className="secoursWa">
      <p>
        <strong>WhatsApp ne s'ouvre pas ?</strong> Écris toi-même à Ama au <strong>{AMA_A_COMPOSER}</strong> et
        envoie-lui ce code : <strong className="secoursWa__code">{message.code}</strong>
      </p>
      <button className="btn btnGhost" type="button" onClick={() => void copier()}>
        {copie === "oui" ? "Message copié" : "Copier le message"}
      </button>
      {copie === "echec" && <p role="status">La copie ne marche pas ici. Écris juste le code, il suffit.</p>}
    </div>
  );
}
