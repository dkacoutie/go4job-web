import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { useToast } from "./useToast";
import "./WhatsAppAlertsOptIn.css";

type State = "loading" | "none" | "linked" | "stopped" | "closed";

/**
 * Option « Recevoir aussi mes offres sur WhatsApp », à côté de l'e-mail.
 * Le candidat écrit le premier à Ama (message déjà écrit, avec un code) : c'est son accord,
 * et c'est ce qui permet à Ama de répondre gratuitement. STOP arrête tout.
 * Même mécanisme que la section WhatsApp du profil (rpc jobradar_whatsapp_link_start).
 */
export default function WhatsAppAlertsOptIn({ userId, compact = false }: { userId: string | null; compact?: boolean }) {
  const { pushToast } = useToast();
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    async function load() {
      if (!userId) return;
      const { data } = await supabase
        .from("jobradar_whatsapp_links")
        .select("wa_phone, stopped_at")
        .eq("user_id", userId)
        .maybeSingle();
      if (!mounted) return;
      setState(data?.wa_phone && !data?.stopped_at ? "linked" : data?.stopped_at ? "stopped" : "none");
    }
    void load();
    return () => {
      mounted = false;
    };
  }, [userId]);

  async function start() {
    if (busy) return;
    setBusy(true);
    setError(null);
    // Fenêtre ouverte tout de suite : un navigateur mobile bloque celle qui s'ouvre après une attente.
    const win = window.open("", "_blank");
    const { data, error: rpcError } = await supabase.rpc("jobradar_whatsapp_link_start");
    setBusy(false);
    const link = data as { number?: string; text?: string } | null;
    if (rpcError || !link?.number || !link?.text) {
      win?.close();
      if (rpcError?.message?.includes("pas encore ouvert")) {
        setState("closed");
        return;
      }
      setError("Impossible d’ouvrir WhatsApp pour le moment. Réessaie dans quelques instants.");
      return;
    }
    const url = `https://wa.me/${link.number}?text=${encodeURIComponent(link.text)}`;
    if (win) win.location.href = url;
    else window.location.href = url;
    pushToast({
      kind: "info",
      title: "WhatsApp ouvert",
      message: "Envoie le message déjà écrit à Ama. Elle te répond tout de suite.",
    });
  }

  if (!userId || state === "loading" || state === "closed") return null;

  if (state === "linked") {
    return (
      <div className={`waOptIn waOptIn--on${compact ? " waOptIn--compact" : ""}`}>
        <span className="waOptIn__dot" aria-hidden="true" />
        <div>
          <div className="waOptIn__title">WhatsApp activé</div>
          <div className="waOptIn__text">
            Ama t’envoie aussi tes offres d’emploi sur WhatsApp. Touche « Recevoir demain » sous son message pour
            recevoir celles du lendemain.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`waOptIn${compact ? " waOptIn--compact" : ""}`}>
      <div>
        <div className="waOptIn__title">Recevoir aussi mes offres sur WhatsApp</div>
        <div className="waOptIn__text">
          Gratuit. WhatsApp s’ouvre avec un message déjà écrit pour Ama : envoie-le, et elle te répond tout de suite. Une
          fois par jour au plus, entre 7 h et 20 h. Réponds STOP pour arrêter.
        </div>
        {error && <div className="waOptIn__err">{error}</div>}
      </div>
      <button className="btn btnPrimary waOptIn__btn" type="button" onClick={start} disabled={busy}>
        {busy ? "Ouverture…" : state === "stopped" ? "Reprendre sur WhatsApp" : "Activer WhatsApp"}
      </button>
    </div>
  );
}
