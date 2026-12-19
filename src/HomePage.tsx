import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "./lib/supabaseClient";
import { useSession } from "./lib/useSession";
import { GUIDE_AVATAR_URL, GUIDE_NAME } from "./lib/jobradarVoice";
import "./HomePage.css";
import WhatsAppChannelButton from "./components/WhatsAppChannelButton";

type Profile = {
  user_id: string;
  full_name: string | null;
  phone: string | null;
  location: string | null;
  headline: string | null;
};

export default function HomePage() {
  const navigate = useNavigate();
  const { session, loading } = useSession();
  const userId = session?.user.id ?? null;

  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hasCv, setHasCv] = useState<boolean | null>(null);
  const [cvLoading, setCvLoading] = useState(true);

  const [appsCount, setAppsCount] = useState(0);
  // Candidatures suivies : offres encore ouvertes, plus celles déjà envoyées.
  // Les offres closes non envoyées ne comptent plus (elles sont archivées
  // au bout de 14 jours par la tâche de nuit).
  const [trackedCount, setTrackedCount] = useState(0);
  const [appsLoading, setAppsLoading] = useState(true);

  const [alertsCount, setAlertsCount] = useState(0);
  const [alertsLoading, setAlertsLoading] = useState(true);
  const GENERIC_SERVER_ERROR = "Une erreur temporaire est survenue. Réessaie dans quelques instants.";

  useEffect(() => {
    if (!loading && !session) navigate("/auth", { replace: true });
  }, [loading, session, navigate]);

  useEffect(() => {
    if (loading) return;

    if (!userId) {
      queueMicrotask(() => {
        setProfileLoading(false);
        setAppsLoading(false);
        setAlertsLoading(false);
        setCvLoading(false);
      });
      return;
    }

    async function loadAll() {
      setErrorMsg(null);
      setProfileLoading(true);
      setAppsLoading(true);
      setAlertsLoading(true);

      // Les 4 sections (profil, candidatures, alertes, CV) sont indépendantes
      // les unes des autres : aucune n'a besoin du résultat d'une autre pour
      // s'afficher. Seule l'étape "créer le profil s'il n'existe pas" dépend
      // de la lecture du profil, donc elle reste séquentielle À L'INTÉRIEUR de
      // loadProfile(). Les 4 fonctions tournent en parallèle via
      // Promise.allSettled (pas Promise.all) pour qu'un échec sur l'une
      // n'empêche pas les autres cartes de s'afficher normalement — chacune
      // gère déjà son propre état de chargement/erreur.

      const loadProfile = async () => {
        const { data: prof, error: profErr } = await supabase
          .from("profiles")
          .select("user_id, full_name, phone, location, headline")
          .eq("user_id", userId)
          .maybeSingle();

        if (profErr) {
          setErrorMsg((m) => m ?? GENERIC_SERVER_ERROR);
          setProfileLoading(false);
          return;
        }

        if (!prof) {
          const { data: created, error: upsertErr } = await supabase
            .from("profiles")
            .upsert(
              { user_id: userId, full_name: null, phone: null, location: null, headline: null },
              { onConflict: "user_id" },
            )
            .select("user_id, full_name, phone, location, headline")
            .single();

          if (upsertErr) {
            setErrorMsg((m) => m ?? GENERIC_SERVER_ERROR);
            setProfileLoading(false);
            return;
          }

          setProfile(created as Profile);
        } else {
          setProfile(prof as Profile);
        }

        setProfileLoading(false);
      };

      const loadApplications = async () => {
        const { count: cApps, error: appsErr } = await supabase
          .from("applications")
          .select("*", { count: "exact", head: true })
          .eq("user_id", userId);

        if (appsErr) setErrorMsg((m) => m ?? GENERIC_SERVER_ERROR);
        setAppsCount(cApps ?? 0);

        const { data: mine } = await supabase.rpc("jobradar_mes_candidatures");
        const list = (mine ?? []) as { status: string; offre_disponible: boolean }[];
        setTrackedCount(
          list.filter(
            (r) => r.status === "submitted" || (r.offre_disponible && r.status !== "retired" && r.status !== "withdrawn"),
          ).length,
        );
        setAppsLoading(false);
      };

      const loadAlerts = async () => {
        const { count: cAlerts, error: alertsErr } = await supabase
          .from("alerts")
          .select("*", { count: "exact", head: true })
          .eq("user_id", userId);

        if (alertsErr) setErrorMsg((m) => m ?? GENERIC_SERVER_ERROR);
        setAlertsCount(cAlerts ?? 0);
        setAlertsLoading(false);
      };

      const loadCv = async () => {
        try {
          const { data: cvData, error: cvErr } = await supabase.functions.invoke("cv_save", {
            body: { action: "get_active" },
          });
          if (cvErr) {
            setHasCv(null);
          } else {
            setHasCv(Boolean(cvData?.ok && cvData?.data));
          }
        } catch {
          setHasCv(null);
        }
        setCvLoading(false);
      };

      await Promise.allSettled([loadProfile(), loadApplications(), loadAlerts(), loadCv()]);
    }

    loadAll();
  }, [loading, userId, navigate]);

  const profileComplete = Boolean(profile?.full_name?.trim() && profile?.location?.trim());
  const alertsReady = alertsCount > 0;
  const savedEnough = appsCount >= 3;
  const hasCvReady = hasCv === true;

  const firstName = useMemo(() => {
    // Le nom de famille est souvent écrit en capitales ("KACOUTIE A. Dieudonné") :
    // on garde le premier mot qui n'est ni en capitales ni une initiale.
    const tokens = (profile?.full_name ?? "").trim().split(/\s+/).filter(Boolean);
    const isCaps = (t: string) => t.length > 1 && t === t.toUpperCase() && /\p{L}/u.test(t);
    const isInitial = (t: string) => /^\p{L}\.?$/u.test(t);
    // Si tout est écrit de la même façon (tout en capitales ou tout en minuscules),
    // on ne peut pas deviner : on prend le premier mot qui n'est pas une initiale.
    const pick =
      tokens.find((t) => !isCaps(t) && !isInitial(t)) ??
      tokens.find((t) => !isInitial(t)) ??
      "";
    if (!pick) return "";
    return pick.charAt(0).toUpperCase() + (isCaps(pick) ? pick.slice(1).toLowerCase() : pick.slice(1));
  }, [profile]);

  const stillLoading = profileLoading || appsLoading || alertsLoading || cvLoading;

  const steps = [
    { key: "profile", label: "Mon profil", done: profileComplete, to: "/jobradar/profile", todo: "Ajoute ton nom et ta ville" },
    { key: "cv", label: "Mon CV", done: hasCvReady, to: "/me/cv", todo: "Envoie ton CV" },
    { key: "alert", label: "Une alerte", done: alertsReady, to: "/jobradar/alerts", todo: "Choisis un métier à suivre" },
    { key: "saved", label: "3 offres gardées", done: savedEnough, to: "/jobradar/applications", todo: `${Math.min(appsCount, 3)} sur 3 pour l'instant` },
  ];
  const doneCount = steps.filter((st) => st.done).length;
  const allDone = doneCount === steps.length;
  const nextStep = steps.find((st) => !st.done);

  let amaLine: string;
  if (stillLoading) amaLine = "Je regarde où tu en es…";
  else if (allDone) amaLine = "Ton espace est prêt. Je te montre les offres qui te correspondent dès qu'elles sortent.";
  else if (nextStep) amaLine = `Il te reste ${steps.length - doneCount} étape${steps.length - doneCount > 1 ? "s" : ""} pour que je te trouve des offres plus justes. La prochaine : ${nextStep.todo.charAt(0).toLowerCase()}${nextStep.todo.slice(1)}.`;
  else amaLine = "";

  const stats = [
    {
      key: "apps",
      value: appsLoading ? "…" : String(trackedCount),
      label: trackedCount > 1 ? "candidatures suivies" : "candidature suivie",
      to: "/jobradar/applications",
    },
    {
      key: "alerts",
      value: alertsLoading ? "…" : String(alertsCount),
      label: alertsCount > 1 ? "alertes actives" : "alerte active",
      to: "/jobradar/alerts",
    },
    {
      key: "profile",
      value: profileLoading ? "…" : profileComplete ? "Complet" : "À compléter",
      label: "mon profil",
      to: "/jobradar/profile",
    },
  ];

  return (
    <div className="home-shell">
      <main className="home-main dash">
        {/* Haut du tableau de bord : Ama et la chaîne WhatsApp côte à côte sur grand écran. */}
        <div className="dash-top">
          <section className="dash-hello">
            <img src={GUIDE_AVATAR_URL} alt="" className="dash-avatar" width={56} height={56} decoding="async" />
            <div className="dash-helloText">
              <h1 className="dash-title">{firstName ? `Bonjour ${firstName}` : "Bonjour"}</h1>
              <p className="dash-amaLine">
                <span className="dash-amaName">{GUIDE_NAME} :</span> {amaLine}
              </p>
            </div>
            <button className="btn dash-cta" type="button" onClick={() => navigate("/jobradar/feed")}>
              Voir les offres pour moi
            </button>
          </section>

          <WhatsAppChannelButton
            place="accueil_connecte"
            variant="card"
            className="dash-waCard"
            text="De nouvelles offres plusieurs fois par semaine, gratuitement."
          />
        </div>

        {errorMsg && <div className="home-error">{errorMsg}</div>}

        {!stillLoading && !allDone && (
          <section className="dash-steps" aria-label="Étapes pour bien démarrer">
            <div className="dash-stepsHead">
              <span className="dash-stepsTitle">Pour bien démarrer</span>
              <span className="dash-stepsCount">
                {doneCount} sur {steps.length}
              </span>
            </div>
            <div
              className="dash-progress"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={steps.length}
              aria-valuenow={doneCount}
            >
              <span style={{ width: `${(doneCount / steps.length) * 100}%` }} />
            </div>
            <div className="dash-stepGrid">
              {steps.map((st) => (
                <button
                  key={st.key}
                  type="button"
                  className={`dash-step ${st.done ? "is-done" : ""}`}
                  onClick={() => navigate(st.to)}
                >
                  <span className="dash-stepDot" aria-hidden="true">
                    {st.done ? "✓" : ""}
                  </span>
                  <span className="dash-stepText">
                    <span className="dash-stepLabel">{st.label}</span>
                    {!st.done && <span className="dash-stepTodo">{st.todo}</span>}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="dash-stats" aria-label="Mes chiffres">
          {stats.map((st) => (
            <button key={st.key} type="button" className="dash-stat" onClick={() => navigate(st.to)}>
              <span className="dash-statValue">{st.value}</span>
              <span className="dash-statLabel">{st.label}</span>
            </button>
          ))}
        </section>
      </main>
    </div>
  );
}
