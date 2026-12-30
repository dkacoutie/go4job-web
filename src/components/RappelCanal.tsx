import { useEffect, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import { useSession } from "../lib/useSession";
import { sansEmail } from "../lib/compteNumero";
import { useLienWhatsApp } from "../lib/useLienWhatsApp";
import { etapeCanalVue, noterEtapeCanal } from "../lib/etapeCanal";
import { GUIDE_AVATAR_URL } from "../lib/jobradarVoice";
import ChoixCanal from "./ChoixCanal";
import "../QuickAlertFinishPage.css";

// Pages où la question gênerait (connexion, paiement, administration) ou est déjà posée.
const SANS_RAPPEL =
  /^\/(?:auth|reset-password|mdp|thanks|pass|pricing|refund-policy|me\/subscription|me\/partner|admin|jobradar\/(?:alerte-creee|onboarding|mon-parcours|pas-pour-moi))(?:\/|$)/;

/**
 * Compte ouvert avec un numéro, sans WhatsApp relié ni adresse e-mail (30/12/2026) : rien ne peut lui parvenir. Trois
 * inscrits venus d'une offre n'avaient jamais vu la question. Elle est posée ici, quel que soit le chemin :
 * - etape : un écran entier, une fois par visite, avant la page demandée ;
 * - ensuite, et sur les pages publiques, un encadré en haut de page jusqu'à ce qu'un des deux marche.
 * Un STOP envoyé à Ama est respecté : plus de rappel.
 */
export default function RappelCanal({ etape = false, children }: { etape?: boolean; children: ReactNode }) {
  const { pathname } = useLocation();
  const { session, loading } = useSession();
  const user = session?.user ?? null;
  const seul = sansEmail(user);
  const horsSujet = SANS_RAPPEL.test(pathname);
  const whatsapp = useLienWhatsApp(seul && !horsSujet ? (user?.id ?? null) : null);
  const [passee, setPassee] = useState(etapeCanalVue);
  const [finiSur, setFiniSur] = useState<string | null>(null);
  const enAttente = user?.new_email ?? null;
  const { etat, relire } = whatsapp;

  // Lien de confirmation touché dans une autre appli : la session d'ici ne le sait pas encore.
  useEffect(() => {
    if (!seul || !enAttente) return;
    void supabase.auth.getUser().then(({ data }) => {
      if (data.user?.email) void supabase.auth.refreshSession();
    });
  }, [seul, enAttente]);

  // Relié depuis une autre page (profil, fin d'inscription) : on relit en changeant de page.
  useEffect(() => {
    if (etat === "none") void relire();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  if (etape && !horsSujet && (loading || (seul && !passee && etat === "loading"))) return null;
  const relie = etat === "linked" && whatsapp.ouvert && finiSur === null;
  const aChoisir = !whatsapp.incertain && (etat === "none" || etat === "closed");
  const montrer = seul && !horsSujet && (relie || aChoisir);

  const titre = relie
    ? "C'est fait !"
    : whatsapp.message
      ? "Envoie le message à Ama"
      : etape && !passee
        ? "Où veux-tu recevoir tes offres ?"
        : "Tu ne reçois pas encore tes offres";
  const texte = relie
    ? "Ama t'envoie tes offres sur WhatsApp. Touche « Recevoir demain » sous son message pour avoir les suivantes."
    : whatsapp.message
      ? "Elle n'a encore rien reçu de toi. Dans WhatsApp, touche Envoyer : cette page change ensuite toute seule."
      : etat === "closed"
        ? "Ajoute ton adresse, c'est gratuit."
        : "Pour l'instant, Ama ne peut rien t'envoyer. Choisis WhatsApp ou l'e-mail, c'est gratuit.";

  if (montrer && etape && !passee) {
    const continuer = () => {
      noterEtapeCanal();
      setPassee(true);
      if (relie) setFiniSur(pathname);
      window.scrollTo(0, 0);
    };
    return (
      <div className="qaDone">
        <img src={GUIDE_AVATAR_URL} alt="" width={64} height={64} />
        <h1>{titre}</h1>
        <p>{texte}</p>
        {relie ? (
          <button className="btn btnPrimary btnLg" type="button" onClick={continuer}>
            Continuer
          </button>
        ) : (
          <>
            <div className="qaDone__next">
              <ChoixCanal whatsapp={whatsapp} enAttente={enAttente} />
            </div>
            <button className="qaDone__autre" type="button" onClick={continuer}>
              Plus tard, je continue
            </button>
          </>
        )}
      </div>
    );
  }

  // L'encadré garde toujours sa place devant la page : elle ne se recharge pas quand il part.
  return (
    <>
      {montrer && (
        <section className="rappelCanal" aria-label="Recevoir mes offres">
          <h2 className="rappelCanal__titre">{titre}</h2>
          <p className="rappelCanal__texte">{texte}</p>
          {relie ? (
            <button className="btn" type="button" onClick={() => setFiniSur(pathname)}>
              D'accord
            </button>
          ) : (
            <ChoixCanal whatsapp={whatsapp} enAttente={enAttente} />
          )}
        </section>
      )}
      {children}
    </>
  );
}
