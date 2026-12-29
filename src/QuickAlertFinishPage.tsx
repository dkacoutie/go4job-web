import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { supabase } from "./lib/supabaseClient";
import { useSession } from "./lib/useSession";
import { sansEmail } from "./lib/compteNumero";
import { afficherNumero } from "./lib/telephone";
import { useLienWhatsApp } from "./lib/useLienWhatsApp";
import SecoursWhatsApp from "./components/SecoursWhatsApp";
import AjouterEmail from "./components/AjouterEmail";
import {
  EMPTY_JOBRADAR_ONBOARDING,
  mergeJobRadarOnboardingState,
  normalizeJobRadarOnboardingState,
  type JobRadarOnboardingState,
} from "./lib/jobradarOnboarding";
import { activateOnboardingAlert } from "./lib/onboardingAlert";
import { clearPendingAlert, readPendingAlert, trackFunnel } from "./lib/quickAlert";
import { trackAlertCreated } from "./lib/analytics";
import { GUIDE_AVATAR_URL, GUIDE_NAME } from "./lib/jobradarVoice";
import "./QuickAlertFinishPage.css";

// /jobradar/alerte-creee (19/12/2026) : juste après l'inscription, crée
// l'alerte demandée sur la page d'offres, enregistre le métier dans le profil
// (pour ne pas reposer la question), puis confirme et propose une seule suite :
// ajouter son CV (26/12/2026). Avant, rien ne disait que l'alerte était prête.

type Done = { keyword: string; feed: string };

// Gardée le temps de la visite : recharger la page, ou revenir du CV, montre
// encore la confirmation au lieu de reposer les questions du début.
const DONE_KEY = "jr_alerte_prete";

function readDone(): Done | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(DONE_KEY) ?? "null") as Done | null;
    return value?.keyword && value.feed?.startsWith("/jobradar/feed") ? value : null;
  } catch {
    return null;
  }
}

function saveDone(value: Done) {
  try {
    sessionStorage.setItem(DONE_KEY, JSON.stringify(value));
  } catch {
    // stockage indisponible : la confirmation s'affiche quand même une fois
  }
}

export default function QuickAlertFinishPage() {
  const { session, loading } = useSession();
  const navigate = useNavigate();
  const started = useRef(false);
  const [done, setDone] = useState<Done | null>(null);
  // Compte ouvert avec un numéro : ses offres passent par WhatsApp, une fois le premier message envoyé à Ama.
  const parNumero = sansEmail(session?.user);
  const whatsapp = useLienWhatsApp(parNumero ? session?.user.id ?? null : null);
  const [autreMoyen, setAutreMoyen] = useState(false);

  useEffect(() => {
    if (loading || !session?.user || started.current) return;
    started.current = true;

    const pending = readPendingAlert();
    const keyword = pending?.keyword ?? "";

    // Compte Google tout juste créé : l'inscription par e-mail est déjà
    // comptée sur la page d'inscription, celle-ci se compte ici.
    const user = session.user;
    const createdAt = user.created_at ? new Date(user.created_at).getTime() : 0;
    if (pending && user.app_metadata?.provider === "google" && Date.now() - createdAt < 10 * 60 * 1000) {
      trackFunnel("compte_cree");
    }

    void (async () => {
      if (!keyword) {
        clearPendingAlert();
        const previous = readDone();
        if (previous) {
          setDone(previous);
          return;
        }
        navigate("/jobradar/onboarding", { replace: true });
        return;
      }

      try {
        const { data } = await supabase
          .from("profiles")
          .select("jobradar_onboarding")
          .eq("user_id", session.user.id)
          .maybeSingle();
        const current = normalizeJobRadarOnboardingState(
          ((data as { jobradar_onboarding?: JobRadarOnboardingState | null } | null)?.jobradar_onboarding ??
            EMPTY_JOBRADAR_ONBOARDING) as JobRadarOnboardingState
        );
        if (!(current.profile?.desiredRole ?? "").trim()) {
          const next = mergeJobRadarOnboardingState(current, {
            profile: {
              desiredRole: keyword,
              ...(pending?.country ? { countryCodes: [pending.country] } : {}),
            },
          });
          await supabase.from("profiles").upsert({ user_id: session.user.id, jobradar_onboarding: next }, { onConflict: "user_id" });
        }
      } catch {
        // le profil se complètera plus tard, l'alerte passe d'abord
      }

      const alert = await activateOnboardingAlert({
        desiredRole: keyword,
        countryCodes: pending?.country ? [pending.country] : [],
        alertDrafts: [],
        frequency: "daily",
      });
      clearPendingAlert();

      if (alert) {
        trackFunnel("alerte_creee");
        trackAlertCreated({ hasCountryFilter: Boolean(pending?.country), frequency: "daily", channel: "email", source: "onboarding" });
      }

      const feed = `/jobradar/feed?${new URLSearchParams({ q: keyword, source: "onboarding" }).toString()}`;
      if (alert) {
        const value = { keyword: alert.keywords[0] ?? keyword, feed };
        saveDone(value);
        setDone(value);
      } else {
        navigate(feed, { replace: true });
      }
    })();
  }, [loading, session, navigate]);

  if (!loading && !session) return <Navigate to="/auth?inscription=1" replace />;

  if (!done) {
    return (
      <div className="qaDone">
        <img src={GUIDE_AVATAR_URL} alt="" width={64} height={64} />
        <p className="qaDone__wait" aria-live="polite">
          {GUIDE_NAME} crée ton alerte…
        </p>
      </div>
    );
  }

  if (parNumero && whatsapp.etat !== "linked") {
    const parEmail = autreMoyen || whatsapp.etat === "closed";
    return (
      <div className="qaDone">
        <img src={GUIDE_AVATAR_URL} alt={GUIDE_NAME} width={64} height={64} />
        <h1>{parEmail ? "Où t'envoyer les offres ?" : whatsapp.ouvert ? "Envoie le message à Ama" : "Dernière étape : écris à Ama"}</h1>
        <p>
          {parEmail
            ? `Ajoute ton adresse et reçois les offres « ${done.keyword} » le matin.`
            : whatsapp.ouvert
              ? "Message parti ? Ama te répond sur WhatsApp, et cette page change toute seule."
              : `Envoie-lui le message déjà écrit sur WhatsApp. Elle confirme ton compte et t'envoie les offres « ${done.keyword} ».`}
        </p>
        <div className="qaDone__next">
          {parEmail ? (
            <AjouterEmail bouton="Recevoir mes offres par e-mail" />
          ) : (
            <>
              <button className="btn btnPrimary btnLg" type="button" onClick={() => void whatsapp.ouvrir()} disabled={whatsapp.busy}>
                {whatsapp.busy ? "Ouverture…" : whatsapp.ouvert ? "Rouvrir WhatsApp" : "Recevoir mes offres sur WhatsApp"}
              </button>
              {whatsapp.error && (
                <p className="qaDone__erreur" role="alert">
                  {whatsapp.error}
                </p>
              )}
              {whatsapp.message && <SecoursWhatsApp message={whatsapp.message} />}
              <p className="qaDone__fin">
                Ton compte est au {afficherNumero(session?.user.phone)}. Erreur de chiffre ? Envoie quand même le message : ton vrai
                numéro le remplace.
              </p>
              <p className="qaDone__fin">Gratuit, une fois par jour au plus. Réponds STOP pour arrêter.</p>
            </>
          )}
        </div>
        {whatsapp.etat !== "closed" && (
          <button className="qaDone__autre" type="button" onClick={() => setAutreMoyen(!autreMoyen)}>
            {autreMoyen ? "Utiliser WhatsApp" : "Je préfère l'e-mail"}
          </button>
        )}
        <Link className="qaDone__later" to={done.feed}>
          Voir les offres maintenant
        </Link>
      </div>
    );
  }

  return (
    <div className="qaDone">
      <img src={GUIDE_AVATAR_URL} alt={GUIDE_NAME} width={64} height={64} />
      <h1>C'est fait !</h1>
      <p>
        {parNumero ? (
          <>Ama t'envoie les offres « {done.keyword} » sur WhatsApp. Chaque jour, touche « Recevoir demain » sous son message pour avoir les suivantes.</>
        ) : (
          <>Tu recevras les offres « {done.keyword} » le matin{session?.user.email ? <> à <strong>{session.user.email}</strong></> : " par e-mail"}.</>
        )}
      </p>
      <div className="qaDone__next">
        <p>
          <strong>Tu veux postuler ? Ajoute ton CV.</strong> Ama écrit ta candidature, tu l'envoies. Une par semaine est gratuite.
        </p>
        <Link className="btn btnPrimary btnLg" to="/me/cv">
          Ajouter mon CV
        </Link>
      </div>
      <Link className="qaDone__later" to={done.feed}>
        Voir les offres maintenant
      </Link>
    </div>
  );
}
