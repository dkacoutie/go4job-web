import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "./lib/supabaseClient";
import { useSession } from "./lib/useSession";
import { GUIDE_AVATAR_URL, GUIDE_NAME } from "./lib/jobradarVoice";
import "./HomePage.css";
import WhatsAppChannelButton from "./components/WhatsAppChannelButton";
import { getReadyQuota, listReadyApplications } from "./lib/readyApplication";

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

  // Candidatures prêtes : préparées par Ama, puis envoyées par le candidat.
  const [readyCount, setReadyCount] = useState(0);
  const [readySentCount, setReadySentCount] = useState(0);
  const [readyLoading, setReadyLoading] = useState(true);
  const [hasPass, setHasPass] = useState<boolean | null>(null);
  const [passCap, setPassCap] = useState<number | null>(null);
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
        setReadyLoading(false);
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

      const loadReady = async () => {
        try {
          const rows = await listReadyApplications();
          setReadyCount(rows.length);
          setReadySentCount(rows.filter((r) => r.status === "sent").length);
        } catch {
          setReadyCount(0);
          setReadySentCount(0);
        }
        try {
          const quota = await getReadyQuota();
          setHasPass(Boolean(quota.has_pass));
          setPassCap(quota.pass_cap ?? null);
        } catch {
          setHasPass(null);
        }
        setReadyLoading(false);
      };

      await Promise.allSettled([loadProfile(), loadApplications(), loadAlerts(), loadCv(), loadReady()]);
    }

    loadAll();
  }, [loading, userId, navigate]);

  const profileComplete = Boolean(profile?.full_name?.trim() && profile?.location?.trim());
  const signatureReady = Boolean(profile?.full_name?.trim() && profile?.phone?.trim());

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

  const stillLoading = profileLoading || appsLoading || alertsLoading || cvLoading || readyLoading;

  // Le parcours du candidat, dans l'ordre où il sert : chaque étape se coche
  // toute seule à partir de ce que le compte contient déjà. Rien n'est stocké
  // en plus, rien n'est inventé.
  type PathStep = { key: string; label: string; done: boolean; todo: string; cta: string; to: string; hint?: string };
  const steps: PathStep[] = [
    {
      key: "alert",
      label: "Crée ton alerte",
      done: alertsCount > 0,
      todo: "Choisis ton métier et tes pays. Les nouvelles offres arrivent ensuite par e-mail, sans que tu aies à chercher.",
      cta: "Créer mon alerte",
      to: "/jobradar/alerts",
    },
    {
      key: "saved",
      label: "Garde une offre qui te plaît",
      done: appsCount > 0 || readyCount > 0,
      todo: "Ouvre tes offres. Sur celle qui t'intéresse, touche « Garder pour plus tard » : elle t'attend dans Mes candidatures.",
      cta: "Voir mes offres",
      to: "/jobradar/feed",
    },
    {
      key: "cv",
      label: "Dépose ton CV",
      done: hasCv === true,
      todo: `Tu le déposes une seule fois. ${GUIDE_NAME} y lit tes compétences pour adapter chaque candidature.`,
      cta: "Déposer mon CV",
      to: "/me/cv",
    },
    {
      key: "ready",
      label: "Prépare ta première candidature",
      done: readyCount > 0,
      todo: `Ouvre une offre gardée et touche « Préparer ma candidature ». ${GUIDE_NAME} rédige l'e-mail au recruteur, tu le relis. Une est offerte chaque semaine.`,
      cta: appsCount > 0 ? "Choisir une offre gardée" : "Choisir une offre",
      to: appsCount > 0 ? "/jobradar/applications" : "/jobradar/feed",
      hint: signatureReady
        ? undefined
        : `Ajoute aussi ton nom et ton téléphone dans ton profil : ${GUIDE_NAME} les met en bas de l'e-mail.`,
    },
    {
      key: "sent",
      label: "Envoie-la et suis la réponse",
      done: readySentCount > 0,
      todo: "Envoie l'e-mail depuis ta propre boîte, puis touche « J'ai envoyé ma candidature ». Tu retrouves ta relance prête 7 jours après.",
      cta: "Voir mes candidatures",
      to: "/jobradar/applications",
    },
  ];
  const doneCount = steps.filter((st) => st.done).length;
  const allDone = doneCount === steps.length;
  const nextIndex = steps.findIndex((st) => !st.done);
  const nextStep = nextIndex >= 0 ? steps[nextIndex] : undefined;

  let amaLine: string;
  if (stillLoading) amaLine = "Je regarde où tu en es…";
  else if (allDone) amaLine = "Ton espace est prêt. Je te montre les offres qui te correspondent dès qu'elles sortent.";
  else if (doneCount === 0) amaLine = "Bienvenue ! Je te guide étape par étape. On commence par ton alerte, ça prend une minute.";
  else if (nextStep)
    amaLine = `Bravo, ${doneCount} étape${doneCount > 1 ? "s" : ""} sur ${steps.length} faite${doneCount > 1 ? "s" : ""}. La suivante : ${nextStep.label.charAt(0).toLowerCase()}${nextStep.label.slice(1)}.`;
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
            {(stillLoading || allDone) && (
              <button className="btn btnOnDark dash-cta" type="button" onClick={() => navigate("/jobradar/feed")}>
                Voir les offres pour moi
              </button>
            )}
          </section>

          <WhatsAppChannelButton
            place="accueil_connecte"
            variant="card"
            className="dash-waCard"
            text="De nouvelles offres plusieurs fois par semaine, gratuitement."
          />
        </div>

        {errorMsg && <div className="home-error">{errorMsg}</div>}

        {!stillLoading && !allDone && nextStep && (
          <section className="dash-path" aria-labelledby="dash-path-title">
            <div className="dash-pathHead">
              <h2 id="dash-path-title" className="dash-pathTitle">Ton parcours JobRadar</h2>
              <span className="dash-stepsCount">
                {doneCount} sur {steps.length}
              </span>
            </div>
            <div
              className="dash-progress"
              role="progressbar"
              aria-label="Étapes faites"
              aria-valuemin={0}
              aria-valuemax={steps.length}
              aria-valuenow={doneCount}
            >
              <span style={{ width: `${(doneCount / steps.length) * 100}%` }} />
            </div>
            <ol className="dash-pathList">
              {steps.map((st, i) => {
                const current = i === nextIndex;
                const state = st.done ? "is-done" : current ? "is-current" : "is-later";
                return (
                  <li key={st.key} className={`dash-pathStep ${state}`} aria-current={current ? "step" : undefined}>
                    <span className="dash-pathNum" aria-hidden="true">
                      {st.done ? "✓" : i + 1}
                    </span>
                    <div className="dash-pathBody">
                      {current && <span className="dash-pathKicker">Étape {i + 1}, à faire maintenant</span>}
                      {st.done || !current ? (
                        <button type="button" className="dash-pathLabel" onClick={() => navigate(st.to)}>
                          {st.label}
                          {st.done && <span className="visually-hidden"> (fait)</span>}
                        </button>
                      ) : (
                        <strong className="dash-pathLabel dash-pathLabel--current">{st.label}</strong>
                      )}
                      {current && (
                        <>
                          <p className="dash-pathTodo">{st.todo}</p>
                          {st.hint && (
                            <p className="dash-pathHint">
                              {st.hint} <Link to="/jobradar/profile">Compléter mon profil</Link>
                            </p>
                          )}
                          <button type="button" className="btn btnPrimary dash-pathCta" onClick={() => navigate(st.to)}>
                            {st.cta}
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        )}

        {!stillLoading && allDone && hasPass === false && (
          <section className="dash-next" aria-label="Pour aller plus loin">
            <p>
              <strong>Tu veux postuler plus souvent ?</strong> La candidature prête gratuite revient chaque
              semaine. Avec le pass, {GUIDE_NAME} en prépare jusqu'à {passCap ?? 30}.
            </p>
            <Link className="btn btnGhost" to="/pass">
              Voir le pass
            </Link>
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
