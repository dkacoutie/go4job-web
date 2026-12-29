import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabaseClient";
import { allerSurWhatsApp, reserverFenetre } from "./ouvrirWhatsApp";

export type EtatWhatsApp = "loading" | "none" | "linked" | "stopped" | "closed";
export type MessageAma = { number: string; text: string; code: string };

// Le code vaut 30 minutes : un deuxième appui garde le même, sinon le message déjà ouvert dans WhatsApp ne vaudrait plus rien.
const GARDE_MS = 20 * 60 * 1000;

/**
 * Liaison WhatsApp d'un compte : le candidat écrit le premier à Ama (message déjà écrit, avec un code). C'est son
 * accord, la preuve que le numéro est à lui, et ce qui permet à Ama de répondre gratuitement.
 */
export function useLienWhatsApp(userId: string | null) {
  const [etat, setEtat] = useState<EtatWhatsApp>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ouvert, setOuvert] = useState(false);
  const [message, setMessage] = useState<MessageAma | null>(null);
  const garde = useRef<{ lien: MessageAma; at: number } | null>(null);

  const relire = useCallback(async () => {
    if (!userId) return;
    const { data, error: readError } = await supabase
      .from("jobradar_whatsapp_links")
      .select("wa_phone, stopped_at")
      .eq("user_id", userId)
      .maybeSingle();
    // Réseau coupé : on garde ce qu'on sait déjà, sauf au premier passage.
    if (readError) setEtat((avant) => (avant === "loading" ? "none" : avant));
    else setEtat(data?.wa_phone && !data?.stopped_at ? "linked" : data?.stopped_at ? "stopped" : "none");
  }, [userId]);

  useEffect(() => {
    void relire();
  }, [relire]);

  // Message en cours d'envoi à Ama : l'écran change tout seul, au retour sur la page ou dans les deux minutes.
  useEffect(() => {
    if (!ouvert || etat === "linked") return;
    let tours = 0;
    const timer = window.setInterval(() => {
      if (++tours > 24) window.clearInterval(timer);
      else if (document.visibilityState === "visible") void relire();
    }, 5000);
    const retour = () => {
      if (document.visibilityState === "visible") void relire();
    };
    document.addEventListener("visibilitychange", retour);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", retour);
    };
  }, [ouvert, etat, relire]);

  const ouvrir = useCallback(async (): Promise<boolean> => {
    setError(null);
    const deja = garde.current;
    if (deja && Date.now() - deja.at < GARDE_MS) {
      allerSurWhatsApp(reserverFenetre(), deja.lien.number, deja.lien.text);
      return true;
    }
    setBusy(true);
    const win = reserverFenetre();
    const { data, error: rpcError } = await supabase.rpc("jobradar_whatsapp_link_start");
    setBusy(false);
    const link = data as Partial<MessageAma> | null;
    if (rpcError || !link?.number || !link?.text) {
      win?.close();
      if (rpcError?.message?.includes("pas encore ouvert")) setEtat("closed");
      else setError("WhatsApp ne s'ouvre pas. Réessaie dans une minute.");
      return false;
    }
    const lien = { number: link.number, text: link.text, code: link.code ?? link.text };
    garde.current = { lien, at: Date.now() };
    setMessage(lien);
    setOuvert(true);
    allerSurWhatsApp(win, lien.number, lien.text);
    return true;
  }, []);

  return { etat, busy, error, ouvert, message, ouvrir };
}
