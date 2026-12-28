import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "./lib/supabaseClient";
import { trackAlertCreated } from "./lib/analytics";
import { resolveCountrySearchQuery } from "./lib/jobMatching";
import {
  mergeKeywordLists,
  normalizeSuggestionText,
  suggestExcludedKeywordsFromTitle,
  suggestKeywordsFromTitle,
  mergeReferentielKeywords,
  splitKeywordsText,
} from "./lib/jobAlertKeywordSuggestions";
import { useSession } from "./lib/useSession";
import { useMetierReferentiel } from "./lib/metiersReferentiel";
import { usePass } from "./lib/usePass";
import { useJobRadarOnboarding } from "./lib/useJobRadarOnboarding";
import { NextStepCard } from "./components/GuidedUI";
import OnboardingStepper from "./components/OnboardingStepper";
import PwaInstallCard from "./components/PwaInstallCard";
import { canalOffres, sansEmail } from "./lib/compteNumero";
import WhatsAppAlertsOptIn from "./components/WhatsAppAlertsOptIn";
import { useToast } from "./components/useToast";
import "./AlertsPage.css";

type AlertRow = {
  id: string;
  user_id: string;
  name: string;
  keywords: string[];

  // legacy + nouveau
  country: string | null;
  countries?: string[] | null;
  search_query?: string | null;
  employment_types?: string[] | null;
  work_modes?: string[] | null;
  skills_keywords?: string[] | null;
  excluded_keywords?: string[] | null;

  frequency: "instant" | "daily" | "weekly" | string;
  channels: string[];
  is_active: boolean;
  created_at: string;
};

function uniqClean(arr: string[]) {
  const out = arr
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => s.replace(/\s+/g, " "));
  return Array.from(new Set(out));
}

function normalizeAlertCountry(value: string | null | undefined) {
  const raw = (value ?? "").trim();
  if (!raw) return "";
  const parenthesizedCode = raw.match(/\(([A-Za-z]{2})\)/)?.[1];
  if (parenthesizedCode) return parenthesizedCode.toUpperCase();
  if (/^[A-Za-z]{2}$/.test(raw)) return raw.toUpperCase();
  return resolveCountrySearchQuery(raw) ?? "";
}

function buildAlertFeedUrl(alert?: AlertRow | null) {
  const params = new URLSearchParams();
  const keywords = uniqClean(alert?.keywords ?? []);
  const query =
    alert?.search_query?.trim() ||
    alert?.name?.trim() ||
    keywords[0] ||
    "";
  const countries = uniqClean([...(alert?.countries ?? []), alert?.country ?? ""])
    .map(normalizeAlertCountry)
    .filter(Boolean);
  const employmentTypes = uniqClean(alert?.employment_types ?? []);
  const workModes = uniqClean(alert?.work_modes ?? []);

  if (query) params.set("q", query);
  for (const country of countries) params.append("country", country);
  if (countries.length > 1) params.set("countries", countries.join(","));
  for (const employmentType of employmentTypes) params.append("employment_type", employmentType);
  for (const workMode of workModes) params.append("work_mode", workMode);

  const qs = params.toString();
  return qs ? `/jobradar/feed?${qs}` : "/jobradar/feed";
}

/* =========================
   Countries + labels
========================= */
type CountryOption = { code: string; label: string };

const COUNTRY_OPTIONS: CountryOption[] = [
  { code: "CI", label: "Côte d’Ivoire (CI)" },
  { code: "SN", label: "Sénégal (SN)" },
  { code: "BF", label: "Burkina Faso (BF)" },
  { code: "ML", label: "Mali (ML)" },
  { code: "NE", label: "Niger (NE)" },
  { code: "BJ", label: "Bénin (BJ)" },
  { code: "TG", label: "Togo (TG)" },
  { code: "GN", label: "Guinée (GN)" },
  { code: "GH", label: "Ghana (GH)" },
  { code: "NG", label: "Nigeria (NG)" },
  { code: "CM", label: "Cameroun (CM)" },
  { code: "FR", label: "France (FR)" },
  { code: "BE", label: "Belgique (BE)" },
  { code: "CH", label: "Suisse (CH)" },
  { code: "CA", label: "Canada (CA)" },
  { code: "US", label: "États-Unis (US)" },
  { code: "GB", label: "Royaume-Uni (GB)" },
];

const COUNTRY_OPTIONS_SORTED: CountryOption[] = [...COUNTRY_OPTIONS].sort((a, b) =>
  a.label.localeCompare(b.label, "fr", { sensitivity: "base" })
);

function freqLabel(freq: string) {  if (freq === "instant") return "Chaque matin";
  if (freq === "daily") return "Chaque matin";
  if (freq === "weekly") return "Chaque semaine";
  return freq;
}
function channelLabel(ch: string) {
  if (ch === "email") return "E-mail";
  if (ch === "whatsapp") return "WhatsApp";
  if (ch === "telegram") return "Telegram";
  return ch;
}
function countryLabel(code: string | null) {
  if (!code) return "Tous pays";
  const found = COUNTRY_OPTIONS.find((c) => c.code === code);
  return found ? found.label.replace(/\s*\(.+\)$/, "") : code;
}
function countriesLabel(codes: string[] | null | undefined, legacyCountry: string | null) {
  const list = (codes && codes.length ? codes : legacyCountry ? [legacyCountry] : []).filter(Boolean) as string[];
  if (!list.length) return "Tous pays";
  if (list.length === 1) return countryLabel(list[0]);
  return `${list.length} pays`;
}

/* =========================
   Icons
========================= */
function IconDots() {

  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="5" cy="12" r="1.8"></circle>
      <circle cx="12" cy="12" r="1.8"></circle>
      <circle cx="19" cy="12" r="1.8"></circle>
    </svg>
  );
}
function IconPause() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1.5"></rect>
      <rect x="14" y="5" width="4" height="14" rx="1.5"></rect>
    </svg>
  );
}
function IconPlay() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 7.5v9l8-4.5-8-4.5z"></path>
    </svg>
  );
}
function IconTrash() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 3h6l1 2h4v2H4V5h4l1-2zm1 6h2v9h-2V9zm4 0h2v9h-2V9z"></path>
    </svg>
  );
}

export default function AlertsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const onboardingFlow = searchParams.get("flow") === "onboarding";
  const prefillOnboarding = searchParams.get("prefill") === "onboarding";
  const prefillNom = (searchParams.get("nom") ?? "").trim().slice(0, 80);
  const { session, loading } = useSession();
  const { hasAccess, isLoadingPass } = usePass();
  const onboarding = useJobRadarOnboarding();
  const [showAdvanced, setShowAdvanced] = useState(false);
  const FREE_ACTIVE_ALERT_LIMIT = 1;
  const GENERIC_SERVER_ERROR = "Ça n'a pas marché cette fois. Réessaie dans une minute.";
  const FREE_ALERT_LIMIT_MESSAGE =
    "Ton alerte gratuite est déjà active. Active un pass JobRadar pour créer plusieurs alertes.";
  const allowPremium = hasAccess && !isLoadingPass;
  const userId = session?.user?.id ?? null;
  // Compte ouvert avec un numéro : pas d'e-mail, donc pas de case à cocher. L'alerte sert aussi au choix des offres WhatsApp.
  const parNumero = sansEmail(session?.user);
  const canal = canalOffres(session?.user);
  const MENU_WIDTH = 220;
  const MENU_HEIGHT = 120;
  const MENU_GAP = 8;
  const MENU_PAD = 12;

  const [rows, setRows] = useState<AlertRow[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [createdHint, setCreatedHint] = useState(false);
  const [showForm, setShowForm] = useState<boolean | null>(null);
  // Métier et pays déjà connus : une seule touche suffit pour activer l'alerte.
  const [knownAlert, setKnownAlert] = useState(false);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [toDelete, setToDelete] = useState<AlertRow | null>(null);

  const [name, setName] = useState("");
  const [keywordsText, setKeywordsText] = useState("");
  const [keywordsDirty, setKeywordsDirty] = useState(false);
  const [skillsKeywordsText, setSkillsKeywordsText] = useState("");
  const [skillsKeywordsConfigured, setSkillsKeywordsConfigured] = useState(false);
  const [excludedKeywordsText, setExcludedKeywordsText] = useState("");
  const [excludedKeywordsConfigured, setExcludedKeywordsConfigured] = useState(false);
  const [lastSuggestedFor, setLastSuggestedFor] = useState("");
  const [lastSuggestedText, setLastSuggestedText] = useState("");

  // OK nouveau: Tous pays + multi-pays
  const [allCountries, setAllCountries] = useState(false);
  const [countries, setCountries] = useState<string[]>(["CI"]);

  const [frequency, setFrequency] = useState<"instant" | "daily" | "weekly">("daily");
  const [chEmail, setChEmail] = useState(true);

  const [busy, setBusy] = useState(false);
  const [openCardMenuId, setOpenCardMenuId] = useState<string | null>(null);
  const menuAnchorRef = useRef<HTMLElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [deleteBusy, setDeleteBusy] = useState(false);

  const countActive = useMemo(() => rows.filter((r) => r.is_active).length, [rows]);
  const formOpen = showForm ?? (!listLoading && rows.length === 0);
  const freeAlertLimitReached = !allowPremium && countActive >= FREE_ACTIVE_ALERT_LIMIT;
  const activeAlert = useMemo(() => rows.find((r) => r.is_active) ?? null, [rows]);
  const activeAlertFeedUrl = useMemo(() => buildAlertFeedUrl(activeAlert), [activeAlert]);
  const referentiel = useMetierReferentiel(name);
  const suggestedKeywords = useMemo(
    () => mergeReferentielKeywords(name, referentiel.keywords),
    [name, referentiel.keywords],
  );
  const suggestedExcludedKeywords = useMemo(() => suggestExcludedKeywordsFromTitle(name), [name]);
  const selectedKeywordSet = useMemo(
    () => new Set(splitKeywordsText(keywordsText).map((keyword) => normalizeSuggestionText(keyword))),
    [keywordsText],
  );
  const selectedExcludedKeywordSet = useMemo(
    () => new Set(splitKeywordsText(excludedKeywordsText).map((keyword) => normalizeSuggestionText(keyword))),
    [excludedKeywordsText],
  );
  const showKeywordSuggestions = name.trim().length >= 2 && suggestedKeywords.length > 0;
  const showExcludedKeywordSuggestions = name.trim().length >= 2 && suggestedExcludedKeywords.length > 0;

  const { pushToast } = useToast();

  useEffect(() => {
    if (!loading && !session) navigate("/auth", { replace: true });
  }, [loading, session, navigate]);

  useEffect(() => {
    function onDocDown(e: MouseEvent) {
      const target = e.target as HTMLElement | null;
      if (menuRef.current && menuRef.current.contains(target)) return;
      if (menuAnchorRef.current && menuAnchorRef.current.contains(target)) return;
      setOpenCardMenuId(null);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpenCardMenuId(null);
        if (!deleteBusy) {
          setConfirmOpen(false);
          setToDelete(null);
        }
      }
    }
    document.addEventListener("mousedown", onDocDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [deleteBusy]);

  useEffect(() => {
    if (!openCardMenuId) return;
    const onScroll = () => setOpenCardMenuId(null);
    const onResize = () => setOpenCardMenuId(null);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [openCardMenuId]);

  useEffect(() => {
    if (!openCardMenuId) {
      menuAnchorRef.current = null;
    }
  }, [openCardMenuId]);

  async function fetchAlerts() {
    if (!userId) return;

    setErrorMsg(null);
    setListLoading(true);

    const { data, error } = await supabase
      .from("alerts")
      .select("id, user_id, name, keywords, country, countries, search_query, employment_types, work_modes, skills_keywords, excluded_keywords, frequency, channels, is_active, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (error) {
      setErrorMsg(GENERIC_SERVER_ERROR);
      pushToast({ kind: "error", title: "Tes alertes ne s'affichent pas", message: GENERIC_SERVER_ERROR });
      setRows([]);
      setListLoading(false);
      return;
    }

    setRows((data ?? []) as AlertRow[]);
    setListLoading(false);
  }

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!loading && session && userId && !isLoadingPass) {
        await fetchAlerts();
        if (!alive) return;
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, session, userId, allowPremium, isLoadingPass]);

  const prefillNomAppliedRef = useRef(false);
  useEffect(() => {
    if (!prefillNom || prefillNomAppliedRef.current) return;
    prefillNomAppliedRef.current = true;
    setName(prefillNom);
  }, [prefillNom]);

  const prefillAppliedRef = useRef(false);
  useEffect(() => {
    // Sans aucune alerte, les réponses déjà données (métier, pays) sont reprises : rien à retaper, d'où que vienne la personne.
    if (prefillAppliedRef.current || onboarding.loading || listLoading || prefillNom) return;
    if (!prefillOnboarding && rows.length > 0) return;
    const answers = onboarding.onboarding.profile;
    const role = answers?.desiredRole?.trim();
    const saved = onboarding.onboarding.preferences?.alertDrafts?.[0];
    const draft = saved ?? (role ? { name: role, keywords: [] as string[], countries: answers?.countryCodes, frequency: "daily" as const } : null);
    if (!draft) return;

    prefillAppliedRef.current = true;
    setName(draft.name || "");
    if (draft.keywords?.length) {
      setKeywordsText(draft.keywords.join(", "));
      setKeywordsDirty(true);
    }
    if (draft.frequency) setFrequency(draft.frequency);
    if (draft.countries && draft.countries.length) {
      setAllCountries(false);
      setCountries(draft.countries);
    }
    setKnownAlert(Boolean(draft.name && draft.countries?.length));
  }, [prefillOnboarding, prefillNom, listLoading, rows.length, onboarding.loading, onboarding.onboarding.profile, onboarding.onboarding.preferences?.alertDrafts]);

  useEffect(() => {
    const n = name.trim();

    if (!n) {
      if (!keywordsDirty) {
        setKeywordsText("");
        setLastSuggestedFor("");
        setLastSuggestedText("");
      }
      return;
    }

    const suggestedList = suggestedKeywords.length ? suggestedKeywords : suggestKeywordsFromTitle(n);
    if (!suggestedList.length) return;

    const suggested = suggestedList.join(", ");

    const keywordsIsStillAuto =
      !keywordsDirty ||
      (lastSuggestedFor &&
        normalizeSuggestionText(lastSuggestedFor) === normalizeSuggestionText(name) &&
        normalizeSuggestionText(lastSuggestedText) === normalizeSuggestionText(keywordsText)) ||
      (lastSuggestedText && normalizeSuggestionText(lastSuggestedText) === normalizeSuggestionText(keywordsText));

    if (keywordsIsStillAuto) {
      setKeywordsText(suggested);
      setLastSuggestedFor(name);
      setLastSuggestedText(suggested);
      setKeywordsDirty(false);
    }
  }, [name, suggestedKeywords, keywordsDirty, keywordsText, lastSuggestedFor, lastSuggestedText]);

  function applyKeywordSuggestions() {
    const suggested = suggestedKeywords.join(", ");
    setKeywordsText(suggested);
    setLastSuggestedFor(name);
    setLastSuggestedText(suggested);
    setKeywordsDirty(false);
  }

  function clearKeywordSuggestions() {
    setKeywordsText("");
    setKeywordsDirty(true);
  }

  function toggleSuggestedKeyword(keyword: string) {
    const current = splitKeywordsText(keywordsText);
    const normalizedKeyword = normalizeSuggestionText(keyword);
    const exists = current.some((item) => normalizeSuggestionText(item) === normalizedKeyword);
    const next = exists
      ? current.filter((item) => normalizeSuggestionText(item) !== normalizedKeyword)
      : mergeKeywordLists(current, [keyword]);
    const nextText = next.join(", ");

    setKeywordsText(nextText);
    setKeywordsDirty(true);
  }

  function toggleSuggestedExcludedKeyword(keyword: string) {
    const current = splitKeywordsText(excludedKeywordsText);
    const normalizedKeyword = normalizeSuggestionText(keyword);
    const exists = current.some((item) => normalizeSuggestionText(item) === normalizedKeyword);
    const next = exists
      ? current.filter((item) => normalizeSuggestionText(item) !== normalizedKeyword)
      : mergeKeywordLists(current, [keyword], 4);

    setExcludedKeywordsText(next.join(", "));
    setExcludedKeywordsConfigured(true);
  }

  async function createAlert() {
    if (!userId || busy) return;

    const n = name.trim();
    const kw = splitKeywordsText(keywordsText);
    const skillsKeywords = splitKeywordsText(skillsKeywordsText);
    const excludedKeywords = splitKeywordsText(excludedKeywordsText);
    const channels = uniqClean([chEmail || parNumero ? "email" : ""]).filter(Boolean);

    // OK countries: null = Tous pays, sinon array
    const selectedCountries = uniqClean((countries ?? []).map((c) => c.trim()).filter(Boolean));
    const countriesToSave = allCountries ? null : selectedCountries;

    // OK legacy country (pour compat)
    const legacyCountry = countriesToSave && countriesToSave.length ? countriesToSave[0] : null;

    if (!n) {
      const msg = "Donne un nom à ton alerte, par exemple « Comptable ».";
      setErrorMsg(msg);
      pushToast({ kind: "error", title: "Il manque un nom", message: msg });
      return;
    }
    if (kw.length === 0) {
      const msg = "Écris au moins un mot, par exemple comptable.";
      setErrorMsg(msg);
      pushToast({ kind: "error", title: "Il manque ton métier", message: msg });
      return;
    }
    if (!allCountries && selectedCountries.length === 0) {
      const msg = "Choisis un pays, ou touche « Tous les pays ».";
      setErrorMsg(msg);
      pushToast({ kind: "error", title: "Il manque le pays", message: msg });
      return;
    }
    if (channels.length === 0) {
      const msg = "Coche l'e-mail pour recevoir tes offres.";
      setErrorMsg(msg);
      pushToast({ kind: "error", title: "Il manque l'e-mail", message: msg });
      return;
    }

    setBusy(true);
    setErrorMsg(null);

    if (!allowPremium) {
      const { count, error: countErr } = await supabase
        .from("alerts")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("is_active", true);

      if (countErr) {
        setBusy(false);
        setErrorMsg(GENERIC_SERVER_ERROR);
        pushToast({ kind: "error", title: "Ton alerte n'est pas créée", message: GENERIC_SERVER_ERROR });
        return;
      }

      if ((count ?? countActive) >= FREE_ACTIVE_ALERT_LIMIT) {
        setBusy(false);
        pushToast({ kind: "info", title: "Limite gratuite atteinte", message: FREE_ALERT_LIMIT_MESSAGE });
        return;
      }
    }

    const { error } = await supabase.from("alerts").insert({
      user_id: userId,
      name: n,
      keywords: kw,
      skills_keywords: skillsKeywordsConfigured ? skillsKeywords : null,
      excluded_keywords: excludedKeywordsConfigured ? excludedKeywords : null,

      // OK nouveau champ
      countries: countriesToSave,

      // OK legacy (compat)
      country: legacyCountry,

      frequency,
      channels,
      is_active: true,
    });

    setBusy(false);

    if (error) {
      setErrorMsg(GENERIC_SERVER_ERROR);
      pushToast({ kind: "error", title: "Ton alerte n'est pas créée", message: GENERIC_SERVER_ERROR });
      return;
    }

    pushToast({
      kind: "success",
      title: "Alerte créée",
      message: parNumero ? "Ama t'envoie les nouvelles offres sur WhatsApp." : "Les nouvelles offres t'arrivent par e-mail, chaque matin.",
    });
    setCreatedHint(true);
    setShowForm(false);
    trackAlertCreated({
      hasCountryFilter: !allCountries,
      frequency,
      channel: channels[0],
    });

    if (onboardingFlow) {
      void onboarding.markOnboardingComplete();
    }

    setName("");
    setKeywordsText("");
    setKeywordsDirty(false);
    setSkillsKeywordsText("");
    setSkillsKeywordsConfigured(false);
    setExcludedKeywordsText("");
    setExcludedKeywordsConfigured(false);
    setLastSuggestedFor("");
    setLastSuggestedText("");

    setAllCountries(false);
    setCountries(["CI"]);

    setFrequency("daily");
    setChEmail(true);

    fetchAlerts();
  }

  async function toggleActive(a: AlertRow) {
    if (!userId) return;
    if (!allowPremium && !a.is_active && countActive >= FREE_ACTIVE_ALERT_LIMIT) {
      pushToast({ kind: "info", title: "Limite gratuite atteinte", message: FREE_ALERT_LIMIT_MESSAGE });
      return;
    }

    if (!allowPremium && !a.is_active) {
      const { count, error: countErr } = await supabase
        .from("alerts")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("is_active", true);

      if (countErr) {
        setErrorMsg(GENERIC_SERVER_ERROR);
        pushToast({ kind: "error", title: "Le changement n'est pas enregistré", message: GENERIC_SERVER_ERROR });
        return;
      }

      if ((count ?? countActive) >= FREE_ACTIVE_ALERT_LIMIT) {
        pushToast({ kind: "info", title: "Limite gratuite atteinte", message: FREE_ALERT_LIMIT_MESSAGE });
        return;
      }
    }

    const { error } = await supabase
      .from("alerts")
      .update({ is_active: !a.is_active })
      .eq("id", a.id)
      .eq("user_id", userId);

    if (error) {
      setErrorMsg(GENERIC_SERVER_ERROR);
      pushToast({ kind: "error", title: "Le changement n'est pas enregistré", message: GENERIC_SERVER_ERROR });
      return;
    }

    setRows((prev) => prev.map((x) => (x.id === a.id ? { ...x, is_active: !x.is_active } : x)));
    pushToast({
      kind: "success",
      title: a.is_active ? "Alerte mise en pause" : "Alerte réactivée",
      message: a.is_active ? "Tu peux la réactiver quand tu veux." : "Les offres reviennent dès demain matin.",
    });
  }

  function removeAlert(a: AlertRow) {
    setToDelete(a);
    setConfirmOpen(true);
  }

  function openMenu(e: ReactMouseEvent<HTMLButtonElement>, alert: AlertRow) {
    e.preventDefault();
    e.stopPropagation();

    if (openCardMenuId === alert.id) {
      setOpenCardMenuId(null);
      return;
    }

    const target = e.currentTarget as HTMLElement;
    menuAnchorRef.current = target;
    const rect = target.getBoundingClientRect();
    const preferRight = rect.right + MENU_GAP + MENU_WIDTH <= window.innerWidth - MENU_PAD;
    let left = preferRight ? rect.right + MENU_GAP : rect.left - MENU_GAP - MENU_WIDTH;
    left = Math.max(MENU_PAD, Math.min(left, window.innerWidth - MENU_WIDTH - MENU_PAD));

    let top = rect.top;
    const maxTop = window.innerHeight - MENU_HEIGHT - MENU_PAD;
    if (top > maxTop) top = Math.max(MENU_PAD, maxTop);

    setMenuPos({ top, left });
    setOpenCardMenuId(alert.id);
  }

  async function confirmDelete() {
    if (!toDelete || !userId || deleteBusy) return;

    setDeleteBusy(true);
    setOpenCardMenuId(null);

    let deleted = false;
    let lastError: string | null = null;

    try {
      const { error: directErr } = await supabase
        .from("alerts")
        .delete()
        .eq("id", toDelete.id)
        .eq("user_id", userId);

      if (directErr) {
        lastError = directErr.message;
      } else {
        deleted = true;
      }
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
    }

    if (!deleted) {
      const msg = "Ton alerte n'est pas supprimée. Réessaie dans une minute.";
      setErrorMsg(msg);
      pushToast({ kind: "error", title: "Ton alerte est toujours là", message: msg });
      console.error("[alerts] delete failed", lastError);
      setDeleteBusy(false);
      return;
    }

    setRows((prev) => prev.filter((x) => x.id !== toDelete.id));
    pushToast({
      kind: "success",
      title: "Alerte supprimée",
      message: "Tu peux en créer une nouvelle quand tu veux.",
    });
    setConfirmOpen(false);
    setToDelete(null);
    setDeleteBusy(false);
  }

  const openAlert = openCardMenuId ? rows.find((r) => r.id === openCardMenuId) ?? null : null;

  return (
    <div className="alerts-shell">
      {onboardingFlow && (
        <div style={{ marginBottom: 18 }}>
          <OnboardingStepper
            currentStep="alerts"
            completedSteps={["profile", "preferences", "preview", "unlock", "complete-profile", "cv"]}
            compact
          />
        </div>
      )}

      <section className="alerts-hero">
        <div className="alerts-heroTop">
          <div>
            <h1>Mes alertes</h1>
            <p>
              Dis-moi ton métier et tes pays. Je t'envoie les nouvelles offres {canal}, gratuitement.
              {!listLoading && rows.length > 0 && (
                <span className="pill">
                  {countActive} active{countActive > 1 ? "s" : ""}
                </span>
              )}
            </p>
          </div>

          <div className="alerts-heroActions">
            {!formOpen && (
              <button className="btn btnPrimary" type="button" onClick={() => setShowForm(true)}>
                Nouvelle alerte
              </button>
            )}
            <button
              className="btn btnGhost"
              type="button"
              onClick={() => navigate(onboardingFlow ? "/jobradar/onboarding?step=alerts" : "/jobradar/feed")}
            >
              {onboardingFlow ? "Revenir à mes étapes" : "Voir mes offres"}
            </button>
          </div>
        </div>
      </section>

      {errorMsg && <div className="alerts-error" role="alert">{errorMsg}</div>}

      <>
        {knownAlert && !listLoading && rows.length === 0 && name.trim() && splitKeywordsText(keywordsText).length > 0 && (
          <section className="alerts-freeActiveCard" data-testid="alerte-prete">
            <div className="alerts-freeActiveBody">
              <div className="alerts-freeActiveTitle">Ton alerte est prête</div>
              <p>
                {name.trim()}, {allCountries ? "tous pays" : countries.length <= 3 ? countries.map(countryLabel).join(", ") : countriesLabel(countries, null)}. Active-la et reçois les
                nouvelles offres {canal}{parNumero ? "" : `, ${freqLabel(frequency).toLowerCase()}`}. C'est gratuit.
              </p>
              <div className="alerts-freeActiveActions">
                <button className="btn btnPrimary" type="button" disabled={busy} onClick={() => void createAlert()}>
                  {busy ? "Activation…" : "Activer mon alerte"}
                </button>
              </div>
              <div className="alerts-freeActiveNote">Tu peux changer le métier ou les pays juste en dessous.</div>
            </div>
          </section>
        )}
        {!formOpen ? null : freeAlertLimitReached ? (
          <section className="alerts-freeActiveCard">
            <div className="alerts-freeActiveIcon" aria-hidden="true">
              ✓
            </div>
            <div className="alerts-freeActiveBody">
              <div className="alerts-freeActiveTitle">C'est fait, ton alerte est active</div>
              <p>
                {parNumero ? "Ama t'envoie les nouvelles offres sur WhatsApp, une fois par jour au plus." : "Les matins où de nouvelles offres sortent pour toi, tu les reçois par e-mail."}
              </p>
              <p className="alerts-freeActiveSecondary">
                Les offres restent gratuites. Avec un pass, Ama écrit aussi 30 candidatures pour toi.
              </p>
              <div className="alerts-freeActiveActions">
                <button className="btn btnPrimary" type="button" onClick={() => navigate(activeAlertFeedUrl)}>
                  Voir les offres de mon alerte
                </button>
                <button className="btn alerts-freeActivePassBtn" type="button" onClick={() => navigate("/pass")}>
                  Voir le pass
                </button>
              </div>
              <div className="alerts-freeActiveNote">
                Tu cherches aussi un autre métier ? Modifie cette alerte ou crées-en une autre.
              </div>
            </div>
          </section>
        ) : (
          <section className="alerts-card">
        <div className="alerts-cardHeader">
          <div>
            <h2 className="title">{rows.length > 0 ? "Nouvelle alerte" : "Crée ta première alerte"}</h2>
            <div className="sub">Écris ton métier et choisis tes pays. Le reste est facultatif.</div>
          </div>
          {rows.length > 0 && (
            <button className="btn btnGhost btnSm" type="button" onClick={() => setShowForm(false)}>
              Fermer
            </button>
          )}
        </div>

        <div className="alerts-form">
          <label className="label">
            Quel poste cherches-tu ?
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex. : comptable, chauffeur, infirmière"
              list="jr-metiers-alerte"
              autoComplete="off"
            />
            <datalist id="jr-metiers-alerte">
              {referentiel.suggestions.map((metier) => (
                <option key={metier} value={metier} />
              ))}
            </datalist>
          </label>

          {showKeywordSuggestions ? (
            <div className="keywordSuggestions" aria-label="Suggestions de mots-clés">
              <div className="keywordSuggestionsTop">
                <div>
                  <div className="keywordSuggestionsTitle">Mots proposés</div>
                  <div className="keywordSuggestionsText">Des mots proches de “{name.trim()}”.</div>
                </div>
                <button className="keywordSuggestionsApply" type="button" onClick={applyKeywordSuggestions}>
                  Tout ajouter
                </button>
              </div>

              <div className="keywordSuggestionChips">
                {suggestedKeywords.map((keyword) => {
                  const selected = selectedKeywordSet.has(normalizeSuggestionText(keyword));
                  return (
                    <button
                      key={keyword}
                      type="button"
                      className={selected ? "keywordSuggestionChip selected" : "keywordSuggestionChip"}
                      aria-pressed={selected}
                      onClick={() => toggleSuggestedKeyword(keyword)}
                    >
                      {keyword}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <label className="label">
            Mots de ta recherche, séparés par des virgules
            <input
              className="input"
              value={keywordsText}
              onChange={(e) => {
                setKeywordsDirty(true);
                setKeywordsText(e.target.value);
              }}
              placeholder="Ex. : comptable, comptabilité, audit"
            />
          </label>

          {keywordsText.trim() ? (
            <button className="keywordClearBtn" type="button" onClick={clearKeywordSuggestions}>
              Effacer les mots
            </button>
          ) : null}

          <button
            className="alerts-moreBtn"
            type="button"
            aria-expanded={showAdvanced}
            onClick={() => setShowAdvanced((v) => !v)}
          >
            {showAdvanced ? "Masquer les options" : "Plus d'options : compétences, mots à exclure"}
          </button>

          {showAdvanced && (
            <div className="row2 advancedFields">
              <label className="label">
                Ce que tu sais faire
                <input
                  className="input"
                  value={skillsKeywordsText}
                  onChange={(e) => {
                    setSkillsKeywordsConfigured(true);
                    setSkillsKeywordsText(e.target.value);
                  }}
                  placeholder="Ex. : Excel, paie, permis B, anglais"
                />
              </label>

              <label className="label">
                Mots que tu ne veux pas
                <input
                  className="input"
                  value={excludedKeywordsText}
                  onChange={(e) => {
                    setExcludedKeywordsConfigured(true);
                    setExcludedKeywordsText(e.target.value);
                  }}
                  placeholder="Ex. : stage, nuit, commercial"
                />
                <span className="fieldHint">Les offres qui contiennent ces mots ne te seront pas envoyées.</span>
                {showExcludedKeywordSuggestions ? (
                  <div className="keywordMiniSuggestions" aria-label="Suggestions de mots à exclure">
                    {suggestedExcludedKeywords.map((keyword) => {
                      const selected = selectedExcludedKeywordSet.has(normalizeSuggestionText(keyword));
                      return (
                        <button
                          key={keyword}
                          type="button"
                          className={selected ? "keywordMiniChip selected" : "keywordMiniChip"}
                          aria-pressed={selected}
                          onClick={() => toggleSuggestedExcludedKeyword(keyword)}
                        >
                          {keyword}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </label>
            </div>
          )}

          <div className="alerts-stack">
            <fieldset className="alerts-countries">
              <legend className="label">Pays</legend>
              <div className="alerts-countryChips">
                <button
                  type="button"
                  className={allCountries ? "alerts-countryChip selected" : "alerts-countryChip"}
                  aria-pressed={allCountries}
                  onClick={() => setAllCountries((v) => !v)}
                >
                  Tous les pays
                </button>
                {COUNTRY_OPTIONS_SORTED.map((c) => {
                  const selected = !allCountries && countries.includes(c.code);
                  return (
                    <button
                      key={c.code}
                      type="button"
                      className={selected ? "alerts-countryChip selected" : "alerts-countryChip"}
                      aria-pressed={selected}
                      onClick={() => {
                        if (allCountries) {
                          setAllCountries(false);
                          setCountries([c.code]);
                          return;
                        }
                        setCountries((prev) =>
                          prev.includes(c.code) ? prev.filter((x) => x !== c.code) : [...prev, c.code],
                        );
                      }}
                    >
                      {c.label.replace(/\s*\(.+\)$/, "")}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <label className="label">
              Fréquence
              <select
                className="input"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as "instant" | "daily" | "weekly")}
              >
                
                <option value="daily">Chaque matin</option>
                <option value="weekly">Chaque semaine</option>
              </select>
            </label>
          </div>

          <div className="channels">
            <div className="channelsTitle">Recevoir par</div>

            {!parNumero && (
              <label className="check">
                <input type="checkbox" checked={chEmail} onChange={(e) => setChEmail(e.target.checked)} /> E-mail
              </label>
            )}
            <WhatsAppAlertsOptIn userId={userId} compact />
          </div>

          <button className="btn btnPrimary btnAlertCta" type="button" disabled={busy} onClick={createAlert}>
            {busy ? (
              <span className="btnInline">
                <span className="spinner" aria-hidden="true" />
                Création…
              </span>
            ) : (
              "Recevoir les offres"
            )}
          </button>
        </div>
      </section>
        )}

      {createdHint && (
        <div style={{ margin: "18px 0" }}>
          <NextStepCard
            title={onboardingFlow ? "Ton alerte est prête" : "Et maintenant ?"}
            message={
              onboardingFlow
                ? "Ton profil, ton CV et ton alerte sont prêts. Tes offres t'attendent."
                : "Regarde déjà les offres ouvertes, ou change les mots de ton alerte."
            }
            primaryAction={
              onboardingFlow
                ? { label: "Ouvrir mes offres", to: "/jobradar/feed" }
                : { label: "Voir les offres de mon alerte", to: activeAlertFeedUrl }
            }
            secondaryAction={
              onboardingFlow
                ? { label: "Voir les offres de mon alerte", to: activeAlertFeedUrl }
                : freeAlertLimitReached
                ? undefined
                : undefined
            }
            tone={onboardingFlow ? "success" : "info"}
          />
          <WhatsAppAlertsOptIn userId={userId} />
        </div>
      )}

      <section className="alerts-list">
        {rows.length > 0 && <h2 className="alerts-listTitle">Tes alertes ({rows.length})</h2>}

        {listLoading ? (
          <div className="skeletonGrid">
            {Array.from({ length: 3 }).map((_, i) => (
              <div className="skeletonCard" key={i} />
            ))}
          </div>
        ) : rows.length === 0 ? null : (
          <div className="listGrid">
            {rows.map((a) => {
              const visibleChannels = (a.channels ?? []).filter((ch) => ch === "email");
              const line = [
                countriesLabel(a.countries, a.country),
                freqLabel(a.frequency),
                parNumero ? "WhatsApp" : visibleChannels.map(channelLabel).join(", "),
              ]
                .filter(Boolean)
                .join(" · ");

              return (
                <div className="item itemPremium" key={a.id}>
                  <div className="itemTop">
                    <div className="itemName">{a.name}</div>

                    <div className="itemRight">
                      <div className={a.is_active ? "status on" : "status off"}>{a.is_active ? "Active" : "Pause"}</div>
                      <button className="iconBtn" aria-label="Actions" type="button" onClick={(e) => openMenu(e, a)}>
                        <IconDots />
                      </button>
                    </div>
                  </div>

                  <div className="metaLine">{line}</div>

                  <div className="itemMeta">
                    <div className="keywordsLine">
                      <span className="k">Mots-clés</span>
                      <span className="kw">{(a.keywords ?? []).join(", ")}</span>
                    </div>
                    {a.skills_keywords !== null && a.skills_keywords !== undefined ? (
                      <div className="keywordsLine">
                        <span className="k">Compétences</span>
                        <span className="kw">{a.skills_keywords.length ? a.skills_keywords.join(", ") : "Aucun mot"}</span>
                      </div>
                    ) : null}
                    {a.excluded_keywords !== null && a.excluded_keywords !== undefined ? (
                      <div className="keywordsLine">
                        <span className="k">Mots que tu ne veux pas</span>
                        <span className="kw">{a.excluded_keywords.length ? a.excluded_keywords.join(", ") : "Aucun mot"}</span>
                      </div>
                    ) : null}

                  </div>

                  {a.is_active ? (
                    <div className="alertCardActions">
                      <button
                        className="btn btnGhost alertCardFeedBtn"
                        type="button"
                        onClick={() => navigate(buildAlertFeedUrl(a))}
                      >
                        Voir les offres de cette alerte
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <PwaInstallCard />

      {openAlert && typeof document !== "undefined"
        ? createPortal(
            <div
              className="alerts-menu-popover"
              role="menu"
              ref={menuRef}
              style={{ top: menuPos.top, left: menuPos.left }}
            >
              <button
                type="button"
                className="alerts-menuItem"
                onClick={() => {
                  setOpenCardMenuId(null);
                  toggleActive(openAlert);
                }}
              >
                <span className="menuIcon">{openAlert.is_active ? <IconPause /> : <IconPlay />}</span>
                {openAlert.is_active ? "Mettre en pause" : "Réactiver"}
              </button>
              <button
                type="button"
                className="alerts-menuItem danger"
                onClick={() => {
                  setOpenCardMenuId(null);
                  removeAlert(openAlert);
                }}
              >
                <span className="menuIcon">
                  <IconTrash />
                </span>
                Supprimer
              </button>
            </div>,
            document.body,
          )
        : null}

      {confirmOpen && (
        <div
          className="modalOverlay"
          onClick={() => {
            if (deleteBusy) return;
            setConfirmOpen(false);
            setToDelete(null);
          }}
        >
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modalTitle">Supprimer cette alerte ?</div>
            <div className="modalText">Tu ne recevras plus ses offres, et on ne peut pas la récupérer.</div>

            <div className="modalActions">
              <button
                className="btn btnGhost"
                disabled={deleteBusy}
                onClick={() => {
                  setConfirmOpen(false);
                  setToDelete(null);
                }}
              >
                Annuler
              </button>
              <button className="btn btnDanger" onClick={confirmDelete} disabled={deleteBusy}>
                {deleteBusy ? "Suppression..." : "Supprimer"}
              </button>
            </div>
          </div>
        </div>
      )}
      </>
    </div>
  );
}
