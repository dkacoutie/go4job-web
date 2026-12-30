import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import OnboardingStepper from "./components/OnboardingStepper";
import { supabase } from "./lib/supabaseClient";
import { sansEmail } from "./lib/compteNumero";
import { afficherNumero } from "./lib/telephone";
import { useNumeroOuvert } from "./lib/useNumeroOuvert";
import { allerSurWhatsApp, reserverFenetre } from "./lib/ouvrirWhatsApp";
import { garderMessageAma, lireMessageAma, type MessageAma } from "./lib/messageAma";
import SecoursWhatsApp from "./components/SecoursWhatsApp";
import AjouterEmail from "./components/AjouterEmail";
import { trackProfileCompleted } from "./lib/analytics";
import { useSession } from "./lib/useSession";
import { NextStepCard } from "./components/GuidedUI";
import { useToast } from "./components/useToast";
import { Badge } from "./components/ui";
import TestimonialForm from "./components/TestimonialForm";
import "./ProfilePage.css";

type Profile = {
  user_id: string;
  full_name: string | null;
  phone: string | null;
  location: string | null;
  country_code?: string | null;
  headline: string | null;
  experience_years: number | null;
  cv_file_path?: string | null;
  cv_filename?: string | null;
  cv_updated_at?: string | null;
  notif_telegram?: boolean | null;
  telegram_chat_id?: string | null;
  // JR-0056/0057 : colonne dédiée aux compétences (text[]), jusqu'ici présente
  // en base mais jamais lue ni écrite par ce formulaire (les compétences
  // étaient stockées uniquement comme texte dans `headline`). On la lit et on
  // l'écrit désormais en plus, sans retirer `headline` (compat affichage).
  skills?: string[] | null;
};

const COUNTRIES = [
  { code: "CI", name: "Côte d’Ivoire", dial: "+225" },
  { code: "SN", name: "Sénégal", dial: "+221" },
  { code: "BF", name: "Burkina Faso", dial: "+226" },
  { code: "ML", name: "Mali", dial: "+223" },
  { code: "BJ", name: "Bénin", dial: "+229" },
  { code: "TG", name: "Togo", dial: "+228" },
  { code: "GH", name: "Ghana", dial: "+233" },
  { code: "NG", name: "Nigeria", dial: "+234" },
  { code: "CM", name: "Cameroun", dial: "+237" },
  { code: "MA", name: "Maroc", dial: "+212" },
  { code: "TN", name: "Tunisie", dial: "+216" },
  { code: "DZ", name: "Algérie", dial: "+213" },
  { code: "FR", name: "France", dial: "+33" },
  { code: "BE", name: "Belgique", dial: "+32" },
  { code: "CA", name: "Canada", dial: "+1" },
  { code: "US", name: "États-Unis", dial: "+1" },
  { code: "GB", name: "Royaume-Uni", dial: "+44" },
] as const;

const MAX_CV_MB = 8;
const ALLOWED_EXT = ["pdf", "docx"];

function parseLocation(raw: string | null) {
  if (!raw) return { city: "", countryCode: "CI" };

  const parts = raw.split("/").map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    const city = parts[0];
    const countryName = parts.slice(1).join(" / ");
    const found = COUNTRIES.find((c) => c.name.toLowerCase() === countryName.toLowerCase());
    return { city, countryCode: found?.code ?? "CI" };
  }

  return { city: raw.trim(), countryCode: "CI" };
}

function normalizeSkillLabel(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function parseSkills(raw: string | null) {
  if (!raw) return [] as string[];
  return raw
    .split(/[,;\n•]/)
    .map((s) => normalizeSkillLabel(s))
    .filter(Boolean)
    .slice(0, 20);
}

function formatSkills(skills: string[]) {
  return skills.join(", ");
}

function normalizePhone(v: string) {
  return v.replace(/[^\d]/g, "").slice(0, 20);
}

function normalizeExperience(v: string) {
  return v.replace(/[^\d]/g, "").slice(0, 2);
}

export default function ProfilePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { session, loading } = useSession();
  const { pushToast } = useToast();
  const userId = session?.user?.id;
  const parNumero = sansEmail(session?.user);
  const numeroOuvert = useNumeroOuvert();
  const onboardingFlow = searchParams.get("flow") === "onboarding";
  const GENERIC_SERVER_ERROR = "Ça n'a pas marché cette fois. Réessaie dans une minute.";

  const [pageLoading, setPageLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [cvUploading, setCvUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cvError, setCvError] = useState<string | null>(null);
  const [alertsCount, setAlertsCount] = useState(0);
  const [nextStep, setNextStep] = useState<{
    title: string;
    message: string;
    primary: { label: string; to?: string; onClick?: () => void };
    secondary?: { label: string; to?: string; onClick?: () => void };
    tone?: "info" | "success";
  } | null>(null);

  const [fullName, setFullName] = useState("");
  const [countryCode, setCountryCode] = useState<string>("CI");
  const [city, setCity] = useState("");
  const [phone, setPhone] = useState("");
  const [skills, setSkills] = useState<string[]>([]);
  const [skillInput, setSkillInput] = useState("");
  const [experienceYears, setExperienceYears] = useState("");

  const [cvFilePath, setCvFilePath] = useState<string | null>(null);
  const [cvFilename, setCvFilename] = useState<string | null>(null);
  const [cvUpdatedAt, setCvUpdatedAt] = useState<string | null>(null);
  const cvInputRef = useRef<HTMLInputElement | null>(null);

  const [telegramLinked, setTelegramLinked] = useState(false);
  const [telegramLinking, setTelegramLinking] = useState(false);
  const [telegramUnlinking, setTelegramUnlinking] = useState(false);
  const [telegramError, setTelegramError] = useState<string | null>(null);
  const [waState, setWaState] = useState<"none" | "linked" | "stopped">("none");
  const [waBusy, setWaBusy] = useState(false);
  const [waError, setWaError] = useState<string | null>(null);
  const [waMessage, setWaMessage] = useState<MessageAma | null>(null);
  // Complétude du profil telle que chargée depuis la base, pour ne déclencher
  // profile_completed que sur une vraie transition incomplet -> complet, pas
  // à chaque enregistrement d'un profil déjà complet.
  const wasCompleteOnLoadRef = useRef<boolean | null>(null);

  const selectedCountry = useMemo(
    () => COUNTRIES.find((c) => c.code === countryCode) ?? COUNTRIES[0],
    [countryCode]
  );

  useEffect(() => {
    if (!loading && !session) navigate("/auth", { replace: true });
  }, [loading, session, navigate]);

  // Lien vers la partie WhatsApp (/profile#whatsapp), et e-mails d'Ama partis avant le 27/12/2026.
  const versWhatsApp = location.hash === "#whatsapp" || searchParams.get("utm_campaign") === "ama_whatsapp";
  useEffect(() => {
    if (!pageLoading && versWhatsApp) document.getElementById("whatsapp")?.scrollIntoView({ block: "center" });
  }, [pageLoading, versWhatsApp]);

  useEffect(() => {
    let mounted = true;

    async function loadProfile() {
      if (!userId) return;

      setPageLoading(true);
      setErrorMsg(null);

      const { data, error } = await supabase
        .from("profiles")
        .select(
          "user_id, full_name, phone, location, country_code, headline, experience_years, cv_file_path, cv_filename, cv_updated_at, notif_telegram, telegram_chat_id, skills"
        )
        .eq("user_id", userId)
        .maybeSingle();

      if (!mounted) return;

      if (error) {
        setErrorMsg(GENERIC_SERVER_ERROR);
        setPageLoading(false);
        return;
      }

      const p = (data ?? null) as Profile | null;

      setFullName(p?.full_name ?? "");
      setPhone(p?.phone ?? "");

      const loc = parseLocation(p?.location ?? null);
      setCity(loc.city);
      setCountryCode(p?.country_code ?? loc.countryCode);

      // JR-0056/0057 : priorité à la colonne `skills` (source normalisée) si
      // elle contient déjà quelque chose ; sinon on retombe sur l'ancien
      // parsing depuis `headline`, pour ne rien casser sur les profils
      // existants tant qu'ils n'ont pas été ré-enregistrés au moins une fois.
      const skillsFromColumn = Array.isArray(p?.skills)
        ? p.skills.filter((s): s is string => Boolean(s && s.trim()))
        : [];
      setSkills(skillsFromColumn.length > 0 ? skillsFromColumn : parseSkills(p?.headline ?? null));

      setExperienceYears(
        typeof p?.experience_years === "number" && Number.isFinite(p.experience_years)
          ? String(p.experience_years)
          : ""
      );

      setCvFilePath(p?.cv_file_path ?? null);
      setCvFilename(p?.cv_filename ?? null);
      setCvUpdatedAt(p?.cv_updated_at ?? null);

      setTelegramLinked(Boolean(p?.notif_telegram && p?.telegram_chat_id));

      const { data: wa } = await supabase
        .from("jobradar_whatsapp_links")
        .select("wa_phone, stopped_at")
        .eq("user_id", userId)
        .maybeSingle();
      if (!mounted) return;
      setWaState(wa?.wa_phone && !wa?.stopped_at ? "linked" : wa?.stopped_at ? "stopped" : "none");

      const loadedExpMissing = !(
        typeof p?.experience_years === "number" && Number.isFinite(p.experience_years)
      ) && !p?.cv_file_path;
      wasCompleteOnLoadRef.current = Boolean(
        p?.full_name?.trim() && loc.city.trim() && parseSkills(p?.headline ?? null).length > 0 && !loadedExpMissing
      );

      setPageLoading(false);
    }

    if (!loading) loadProfile();

    return () => {
      mounted = false;
    };
  }, [loading, userId]);

  useEffect(() => {
    if (!userId) return;
    (async () => {
      const { count } = await supabase
        .from("alerts")
        .select("*", { count: "exact", head: true })
        .eq("user_id", userId);
      setAlertsCount(count ?? 0);
    })();
  }, [userId]);

  function addSkillsFromInput(value: string) {
    const parts = value
      .split(/[,;\n]/)
      .map((s) => normalizeSkillLabel(s))
      .filter(Boolean);
    if (!parts.length) return;

    setSkills((prev) => {
      const next = [...prev];
      for (const p of parts) {
        if (!next.some((s) => s.toLowerCase() === p.toLowerCase())) {
          next.push(p);
        }
      }
      return next.slice(0, 20);
    });
    setSkillInput("");
  }

  async function uploadCv(file: File) {
    if (!userId) return;
    setCvError(null);

    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (!ALLOWED_EXT.includes(ext)) {
      setCvError("Ce fichier ne passe pas. Envoie ton CV en PDF ou en Word (.docx).");
      return;
    }

    if (file.size > MAX_CV_MB * 1024 * 1024) {
      setCvError(`Ton fichier est trop lourd : ${MAX_CV_MB} Mo au plus.`);
      return;
    }

    setCvUploading(true);

    const previousPath = cvFilePath;
    const path = `${userId}/cv-${Date.now()}.${ext}`;

    try {
      const { error: uploadErr } = await supabase.storage
        .from("cvs")
        .upload(path, file, { upsert: true, contentType: file.type || "application/octet-stream" });

      if (uploadErr) throw uploadErr;

      const updatedAt = new Date().toISOString();
      const { error: updateErr } = await supabase
        .from("profiles")
        .update({
          cv_file_path: path,
          cv_filename: file.name,
          cv_updated_at: updatedAt,
        })
        .eq("user_id", userId);

      if (updateErr) {
        await supabase.storage.from("cvs").remove([path]);
        throw updateErr;
      }

      if (previousPath && previousPath !== path) {
        await supabase.storage.from("cvs").remove([previousPath]);
      }

      setCvFilePath(path);
      setCvFilename(file.name);
      setCvUpdatedAt(updatedAt);
      pushToast({
        kind: "success",
        title: "CV enregistré",
        message: "Il servira pour toutes tes candidatures.",
      });
    } catch (e: any) {
      setCvError("Ton CV n'est pas parti. Essaie avec un fichier plus léger.");
      pushToast({
        kind: "error",
        title: "Ton CV n'est pas parti",
        message: e?.message ?? "Réessaie dans une minute.",
      });
    } finally {
      setCvUploading(false);
    }
  }

  async function handleViewCv() {
    if (!cvFilePath) return;

    const { data, error } = await supabase.storage.from("cvs").createSignedUrl(cvFilePath, 60);
    if (error || !data?.signedUrl) {
      pushToast({
        kind: "error",
        title: "Ton CV ne s'ouvre pas",
        message: "Réessaie dans une minute.",
      });
      return;
    }

    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  async function handleDeleteCv() {
    if (!userId || !cvFilePath) return;
    setCvError(null);
    setCvUploading(true);

    try {
      await supabase.storage.from("cvs").remove([cvFilePath]);
      const { error } = await supabase
        .from("profiles")
        .update({ cv_file_path: null, cv_filename: null, cv_updated_at: null })
        .eq("user_id", userId);

      if (error) throw error;

      setCvFilePath(null);
      setCvFilename(null);
      setCvUpdatedAt(null);
      pushToast({
        kind: "success",
        title: "CV supprimé",
        message: "Il n'est plus sur JobRadar.",
      });
    } catch (e: any) {
      setCvError("Ton CV n'est pas supprimé. Réessaie dans une minute.");
      pushToast({
        kind: "error",
        title: "CV toujours là",
        message: e?.message ?? "Réessaie dans une minute.",
      });
    } finally {
      setCvUploading(false);
    }
  }

  function focusFirstMissing() {
    const missingId = !fullName.trim()
      ? "profile-fullname"
      : !city.trim()
      ? "profile-city"
      : skills.length === 0
      ? "profile-skills"
      : !experienceYears.trim() && !cvFilePath
      ? "profile-experience"
      : null;

    if (!missingId) return;
    const el = document.getElementById(missingId) as HTMLInputElement | null;
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.focus();
  }

  async function save() {
    if (!userId) return;

    setSaving(true);
    setErrorMsg(null);
    setNextStep(null);

    const countryName = selectedCountry?.name ?? "";
    const cityValue = city.trim();
    const locationValue =
      cityValue && countryName ? `${cityValue} / ${countryName}` : (cityValue || countryName || null);
    const expValue = experienceYears.trim() ? Number(experienceYears) : null;
    const expClean = Number.isFinite(expValue) && expValue != null ? Math.max(0, expValue) : null;
    const headlineValue = formatSkills(skills);

    const { error } = await supabase
      .from("profiles")
      .upsert(
        {
          user_id: userId,
          full_name: fullName.trim() || null,
          phone: phone.trim() || null,
          location: locationValue,
          country_code: countryCode || null,
          headline: headlineValue || null,
          // JR-0056/0057 : on écrit désormais aussi la colonne dédiée `skills`
          // (text[]), en plus de `headline` conservé pour compat affichage.
          skills: skills.length > 0 ? skills : null,
          experience_years: expClean,
        },
        { onConflict: "user_id" }
      );

    setSaving(false);

    if (error) {
      setErrorMsg(GENERIC_SERVER_ERROR);
      pushToast({
        kind: "error",
        title: "Ton profil n'est pas enregistré",
        message: "Réessaie dans une minute.",
      });
      return;
    }

    pushToast({
      kind: "success",
      title: "Profil mis à jour",
      message: "J'en tiens compte pour tes prochaines offres.",
    });

    const expMissing = !experienceYears.trim() && !cvFilePath;
    const incomplete = !fullName.trim() || !city.trim() || skills.length === 0 || expMissing;

    if (!incomplete && wasCompleteOnLoadRef.current === false) {
      trackProfileCompleted();
    }
    wasCompleteOnLoadRef.current = !incomplete;

    if (incomplete) {
      setNextStep({
        title: onboardingFlow ? "Il manque encore quelques lignes" : "Profil enregistré, à compléter",
        message: onboardingFlow
          ? "Remplis les cases vides pour continuer."
          : "Avec tes compétences, ta ville et ton expérience, je choisis mieux tes offres.",
        primary: { label: "Continuer", onClick: () => focusFirstMissing() },
        secondary: onboardingFlow
          ? { label: "Revenir à mes étapes", to: "/jobradar/onboarding?step=complete-profile" }
          : { label: "Voir mes offres quand même", to: "/jobradar/feed" },
        tone: "info",
      });
      return;
    }

    if (!cvFilePath) {
      setNextStep({
        title: onboardingFlow ? "Étape suivante : ton CV" : "Et maintenant ?",
        message: onboardingFlow
          ? "Ton profil est prêt. Ajoute ton CV, puis ton alerte."
          : "Ajoute ton CV : il sert à choisir tes offres et à préparer tes candidatures.",
        primary: onboardingFlow
          ? { label: "Ajouter mon CV", to: "/me/cv?flow=onboarding" }
          : { label: "Ajouter mon CV", onClick: () => cvInputRef.current?.click() },
        secondary: onboardingFlow
          ? { label: "Revenir à mes étapes", to: "/jobradar/onboarding?step=cv" }
          : { label: "Voir mes offres", to: "/jobradar/feed" },
        tone: "info",
      });
      return;
    }

    if (alertsCount === 0) {
      setNextStep({
        title: onboardingFlow ? "Dernière étape : ton alerte" : "Et maintenant ?",
        message: onboardingFlow
          ? "Active ton alerte pour recevoir tes offres le matin."
          : "Crée une alerte pour recevoir tes offres le matin.",
        primary: { label: "Recevoir mes offres", to: onboardingFlow ? "/jobradar/alerts?flow=onboarding" : "/jobradar/alerts" },
        secondary: onboardingFlow
          ? { label: "Revenir à mes étapes", to: "/jobradar/onboarding?step=alerts" }
          : { label: "Voir mes offres", to: "/jobradar/feed" },
        tone: "info",
      });
      return;
    }

    if (onboardingFlow) {
      setNextStep({
        title: "Profil prêt",
        message: "Profil, CV et alerte : tout est là. Tes offres t'attendent.",
        primary: { label: "Ouvrir mes offres", to: "/jobradar/feed" },
        secondary: { label: "Revenir à mes étapes", to: "/jobradar/onboarding?step=alerts" },
        tone: "success",
      });
    }
  }

  async function handleLinkWhatsApp() {
    if (waBusy) return;
    setWaBusy(true);
    setWaError(null);
    const win = reserverFenetre();
    const deja = lireMessageAma(userId ?? null);
    const { data, error } = deja ? { data: deja, error: null } : await supabase.rpc("jobradar_whatsapp_link_start");
    setWaBusy(false);
    const link = data as Partial<MessageAma> | null;
    if (error || !link?.number || !link?.text) {
      win?.close();
      setWaError("WhatsApp ne s'ouvre pas. Réessaie dans une minute.");
      return;
    }
    const lien = { number: link.number, text: link.text, code: link.code ?? link.text };
    if (!deja && userId) garderMessageAma(userId, lien);
    setWaMessage(lien);
    allerSurWhatsApp(win, link.number, link.text);
    pushToast({
      kind: "info",
      title: "WhatsApp ouvert",
      message: "Envoie le message déjà écrit à Ama. Elle te répond tout de suite.",
    });
  }

  async function handleUnlinkWhatsApp() {
    if (waBusy) return;
    setWaBusy(true);
    setWaError(null);
    const { error } = await supabase.rpc("jobradar_whatsapp_unlink");
    setWaBusy(false);
    if (error) {
      setWaError("WhatsApp n'est pas arrêté. Réessaie dans une minute.");
      return;
    }
    setWaState("stopped");
    pushToast({ kind: "success", title: "WhatsApp arrêté", message: `Ama ne t’écrira plus sur WhatsApp. ${parNumero ? "Tu retrouves tes offres ici, sur le site." : "Tes offres d’emploi continuent par e-mail."}` });
  }

  async function handleLinkTelegram() {
    if (telegramLinking) return;
    setTelegramLinking(true);
    setTelegramError(null);

    const { data, error } = await supabase.functions.invoke("telegram_link_start", { body: {} });

    setTelegramLinking(false);

    const linkUrl = (data as { link_url?: string } | null)?.link_url;
    if (error || !linkUrl) {
      setTelegramError("Telegram ne répond pas. Réessaie dans une minute.");
      return;
    }

    window.open(linkUrl, "_blank", "noopener,noreferrer");
    pushToast({
      kind: "info",
      title: "Lien Telegram ouvert",
      message: "Touche « Démarrer » dans Telegram pour finir.",
    });
  }

  async function handleUnlinkTelegram() {
    if (telegramUnlinking) return;
    setTelegramUnlinking(true);
    setTelegramError(null);

    const { error } = await supabase.rpc("unlink_telegram_account");

    setTelegramUnlinking(false);

    if (error) {
      setTelegramError("Telegram est encore relié. Réessaie dans une minute.");
      return;
    }

    setTelegramLinked(false);
    pushToast({ kind: "success", title: "Telegram arrêté", message: "Tu ne recevras plus de rappel Telegram." });
  }

  const expMissing = !experienceYears.trim() && !cvFilePath;
  const isIncomplete = !fullName.trim() || !city.trim() || skills.length === 0 || expMissing;

  const checklist = [
    { key: "name", label: "Nom", done: Boolean(fullName.trim()) },
    { key: "location", label: "Ville", done: Boolean(city.trim()) },
    { key: "skills", label: "Compétences", done: skills.length > 0 },
    { key: "experience", label: "Expérience", done: !expMissing },
    { key: "phone", label: "Téléphone", done: Boolean(phone.trim()) },
    { key: "cv", label: "CV", done: Boolean(cvFilePath) },
  ];

  const completed = checklist.filter((item) => item.done).length;
  const completionPercent = Math.round((completed / checklist.length) * 100);

  return (
    <div className="profile-shell">
      <main className="profile-main">
        <section className="profile-card">
          {onboardingFlow && (
            <div style={{ marginBottom: 18 }}>
              <OnboardingStepper currentStep="complete-profile" completedSteps={["profile", "preferences", "preview", "unlock"]} compact />
            </div>
          )}
          <div className="profile-head">
            <div>
              <h1 className="profile-title">Mon profil</h1>
              <p className="profile-sub">
                Ces lignes servent à choisir tes offres et à remplir tes candidatures.
              </p>
            </div>
            <button className="btn btnGhost profile-backBtn" onClick={() => navigate(onboardingFlow ? "/jobradar/onboarding?step=complete-profile" : "/")}>Retour</button>
          </div>

          {pageLoading ? (
            <div className="profile-loading">Un instant, on ouvre ton profil…</div>
          ) : (
            <div className="formGrid">
              <div className="profile-info">
                <div>
                  <div className="profile-info__title">Complète ton profil</div>
                  <div className="profile-info__text">
                    Ta ville, ton expérience et tes compétences m'aident à trier les offres.
                  </div>
                </div>
                {isIncomplete && (
                  <button className="btn btnGhost" type="button" onClick={focusFirstMissing}>
                    Compléter maintenant
                  </button>
                )}
              </div>

              <div className="profile-progress">
                <div className="profile-progress__top">
                  <div className="profile-progress__label">Profil complété : {completionPercent}%</div>
                  <div className="profile-progress__value">
                    {completed}/{checklist.length}
                  </div>
                </div>
                <div className="profile-progress__bar">
                  <span style={{ width: `${completionPercent}%` }} />
                </div>
                <div className="profile-checklist">
                  {checklist.map((item) => (
                    <div className={`profile-check ${item.done ? "done" : ""}`} key={item.key}>
                      <span className="profile-check__icon">{item.done ? "✓" : "•"}</span>
                      <span>{item.label}</span>
                    </div>
                  ))}
                </div>
              </div>

              <label className="field">
                Nom complet
                <input
                  id="profile-fullname"
                  className="input"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex. : Awa Koné"
                />
              </label>

              <div className="row">
                <label className="field">
                  Pays
                  <select className="input" value={countryCode} onChange={(e) => setCountryCode(e.target.value)}>
                    {COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name} ({c.dial})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  Ville
                  <input
                    id="profile-city"
                    className="input"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Ta ville"
                />
                  <div className="fieldHelp">Pour voir les offres près de chez toi.</div>
                </label>
              </div>

              <label className="field">
                Téléphone (numéro local)
                <div className="phoneRow">
                  <div className="dialPill" title="Indicatif pays">
                    {selectedCountry.dial}
                  </div>
                  <input
                    className="input"
                    value={phone}
                    onChange={(e) => setPhone(normalizePhone(e.target.value))}
                    inputMode="numeric"
                    placeholder="Ex: 0151676767"
                  />
                </div>
                <div className="fieldHelp">Ama le met en bas de tes candidatures.</div>
              </label>

              <label className="field">
                Compétences
                <div className="skills-input">
                  <div className="pills">
                    {skills.length === 0 && <span className="muted">Écris deux à quatre choses que tu sais bien faire.</span>}
                    {skills.map((skill, index) => (
                      <Badge
                        key={`${skill}-${index}`}
                        variant="strong"
                        onRemove={() => setSkills((prev) => prev.filter((_, i) => i !== index))}
                        removeLabel={`Supprimer ${skill}`}
                      >
                        {skill}
                      </Badge>
                    ))}
                  </div>
                  <input
                    id="profile-skills"
                    className="input"
                    value={skillInput}
                    onChange={(e) => setSkillInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addSkillsFromInput(skillInput);
                      }
                    }}
                    placeholder="Ex. : comptabilité, vente, Excel"
                  />
                  <div className="skills-actions">
                    <button className="btn btnGhost" type="button" onClick={() => addSkillsFromInput(skillInput)}>
                      Ajouter
                    </button>
                </div>
                </div>
                <div className="fieldHelp">J'en tiens compte pour choisir tes offres.</div>
              </label>

              <label className="field">
                Expérience (années)
                <input
                  id="profile-experience"
                  className="input"
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(normalizeExperience(e.target.value))}
                  inputMode="numeric"
                  placeholder="Ex: 3"
                />
                <div className="fieldHelp">Facultatif si tu as ajouté ton CV.</div>
              </label>

              <div className="profile-section">
                <div className="profile-section__head">
                  <div>
                    <div className="profile-section__title">Mon CV</div>
                    <div className="profile-section__text">
                      En PDF ou en Word ( {MAX_CV_MB} Mo au plus). On garde un seul CV.
                    </div>
                  </div>
                  <button
                    className="btn btnGhost"
                    type="button"
                    onClick={() => cvInputRef.current?.click()}
                    disabled={cvUploading}
                  >
                    {cvFilePath ? "Remplacer" : "Ajouter mon CV"}
                  </button>
                </div>

                {!cvFilePath ? (
                  <div className="profile-cvEmpty">
                    <div className="profile-cvEmpty__title">Pas encore de CV</div>
                    <div className="profile-cvEmpty__text">
                      Il sert à choisir tes offres et à préparer tes candidatures.
                    </div>
                  </div>
                ) : (
                  <div className="profile-cvFilled">
                    <div>
                      <div className="profile-cvName">{cvFilename || "CV"}</div>
                      <div className="profile-cvMeta">
                        {cvUpdatedAt ? `Mis à jour le ${new Date(cvUpdatedAt).toLocaleDateString("fr-FR")}` : "Date d'envoi inconnue"}
                      </div>
                    </div>
                    <div className="profile-cvActions">
                      <button className="btn btnGhost" type="button" onClick={handleViewCv} disabled={cvUploading}>
                        Voir
                      </button>
                      <button className="btn btnGhost" type="button" onClick={handleDeleteCv} disabled={cvUploading}>
                        Supprimer
                      </button>
                    </div>
                  </div>
                )}

                {cvUploading && <div className="profile-cvLoading">Envoi en cours…</div>}
                {cvError && <div className="profile-msg profile-msgErr">{cvError}</div>}

                <input
                  ref={cvInputRef}
                  className="profile-cvInput"
                  type="file"
                  accept=".pdf,.docx"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    if (!f) return;
                    uploadCv(f);
                    e.currentTarget.value = "";
                  }}
                />
              </div>

              {session?.user?.phone && (
                <div className="profile-section">
                  <div className="profile-section__head">
                    <div>
                      <div className="profile-section__title">Ma connexion</div>
                      <div className="profile-section__text">
                        Tu te connectes avec le {afficherNumero(session.user.phone)}
                        {session.user.email ? ` ou avec ${session.user.email}` : ""}. Tu changes de numéro ? Écris à Ama depuis le
                        nouveau, avec le bouton WhatsApp juste en dessous.
                      </div>
                    </div>
                  </div>
                  {parNumero && (
                    <>
                      <div className="profile-section__text">
                        Ajoute une adresse e-mail : tu reçois aussi tes offres le matin, et tu gardes ton compte si tu perds ce numéro.
                      </div>
                      <AjouterEmail bouton="Ajouter mon adresse" />
                    </>
                  )}
                </div>
              )}

              <div className="profile-section" id="whatsapp">
                <div className="profile-section__head">
                  <div>
                    <div className="profile-section__title">Mes offres d’emploi sur WhatsApp</div>
                    <div className="profile-section__text">
                      Ama t’envoie sur WhatsApp les offres d’emploi qui correspondent vraiment à ton profil, une fois par jour au
                      plus, entre 7 h et 20 h. C’est gratuit.
                    </div>
                  </div>
                  {waState === "linked" ? (
                    <div className="profile-cvActions">
                      <button className="btn btnGhost" type="button" onClick={handleLinkWhatsApp} disabled={waBusy}>
                        Changer de numéro
                      </button>
                      <button className="btn btnGhost" type="button" onClick={handleUnlinkWhatsApp} disabled={waBusy}>
                        {waBusy ? "Un instant…" : "Arrêter"}
                      </button>
                    </div>
                  ) : (
                    <button className="btn btnPrimary" type="button" onClick={handleLinkWhatsApp} disabled={waBusy}>
                      {waBusy ? "Ouverture…" : "Recevoir mes offres d’emploi sur WhatsApp"}
                    </button>
                  )}
                </div>

                {waState === "linked" ? (
                  <div className="profile-cvFilled">
                    <div>
                      <div className="profile-cvName">WhatsApp activé</div>
                      <div className="profile-cvMeta">
                        Pour recevoir tes offres d’emploi de demain, touche « Recevoir demain » sous chaque message d’Ama.
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="profile-cvEmpty">
                    <div className="profile-cvEmpty__title">
                      {waState === "stopped" ? "WhatsApp arrêté" : "WhatsApp pas encore activé"}
                    </div>
                    <div className="profile-cvEmpty__text">
                      Touche le bouton : WhatsApp s’ouvre avec un message déjà écrit pour Ama. Envoie-le, et elle te
                      répond tout de suite.{" "}
                      {parNumero ? "Ce numéro devient celui de ta connexion." : `Tes offres d’emploi continuent aussi par e-mail${numeroOuvert ? ", et ce numéro te servira aussi à te connecter" : ""}.`}
                    </div>
                  </div>
                )}

                {waError && <div className="profile-msg profile-msgErr">{waError}</div>}
                {waMessage && <SecoursWhatsApp message={waMessage} />}
              </div>

              <div className="profile-section">
                <div className="profile-section__head">
                  <div>
                    <div className="profile-section__title">Rappels sur Telegram</div>
                    <div className="profile-section__text">
                      Reçois un message Telegram quand de nouvelles offres sortent pour toi.
                    </div>
                  </div>
                  {telegramLinked ? (
                    <button className="btn btnGhost" type="button" onClick={handleUnlinkTelegram} disabled={telegramUnlinking}>
                      {telegramUnlinking ? "Déliaison…" : "Arrêter"}
                    </button>
                  ) : (
                    <button className="btn btnGhost" type="button" onClick={handleLinkTelegram} disabled={telegramLinking}>
                      {telegramLinking ? "Un instant…" : "Activer Telegram"}
                    </button>
                  )}
                </div>

                {telegramLinked ? (
                  <div className="profile-cvFilled">
                    <div>
                      <div className="profile-cvName">Telegram activé</div>
                      <div className="profile-cvMeta">Tu reçois les rappels sur Telegram.</div>
                    </div>
                  </div>
                ) : (
                  <div className="profile-cvEmpty">
                    <div className="profile-cvEmpty__title">Telegram pas encore activé</div>
                    <div className="profile-cvEmpty__text">
                      Touche le bouton, puis « Démarrer » dans Telegram.
                    </div>
                  </div>
                )}

                {telegramError && <div className="profile-msg profile-msgErr">{telegramError}</div>}
              </div>

              <TestimonialForm defaultDisplayName={fullName.trim() || undefined} />

              {errorMsg && <div className="profile-msg profile-msgErr">{errorMsg}</div>}

              <div className="actions">
                <button className="btn btnPrimary" onClick={save} disabled={saving}>
                  {saving ? "Enregistrement…" : "Enregistrer"}
                </button>
              </div>

              {nextStep && (
                <NextStepCard
                  title={nextStep.title}
                  message={nextStep.message}
                  primaryAction={nextStep.primary}
                  secondaryAction={nextStep.secondary}
                  tone={nextStep.tone ?? "info"}
                />
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
