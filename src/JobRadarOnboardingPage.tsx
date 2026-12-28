import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMetierReferentiel } from "./lib/metiersReferentiel";
import { useNavigate, useSearchParams } from "react-router-dom";
import JobRadarAdvisor from "./components/JobRadarAdvisor";
import OnboardingStepper from "./components/OnboardingStepper";
import { useToast } from "./components/useToast";
import { getJobRadarAdvisorCopy } from "./components/jobRadarAdvisorContent";
import { canonicalizeText } from "./lib/taxonomy";
import { buildGeoPreferences, computeJobMatchScore, type MatchScoreResult } from "./lib/jobMatching";
import { supabase } from "./lib/supabaseClient";
import { canalOffres } from "./lib/compteNumero";
import { useSession } from "./lib/useSession";
import {
  trackTutorialBegin,
  trackTutorialComplete,
  trackAlertCreated,
  trackPreferencesValidated,
  trackAlertConsentGiven,
  trackPreviewShown,
  trackPreviewNoExactMatch,
  trackUpgradeScreenShown,
  trackContinuedFree,
} from "./lib/analytics";
import { useJobRadarOnboarding } from "./lib/useJobRadarOnboarding";
import { activateOnboardingAlert } from "./lib/onboardingAlert";
import {
  ALL_COUNTRIES_CODE,
  buildCountrySelectionLabel,
  buildOnboardingSuggestions,
  getWorkModeLabel,
  isAllCountriesSelection,
} from "./lib/jobradarPersonalization";
import {
  EMPLOYMENT_TYPE_OPTIONS,
  EXPERIENCE_LEVEL_OPTIONS,
  JOBRADAR_FLOW_STEPS,
  ONBOARDING_COUNTRY_OPTIONS,
  SECTOR_OPTIONS,
  WORK_MODE_OPTIONS,
  buildJobRadarOnboardingHref,
  getCountryLabel,
  isAfterPurchaseStep,
  splitKeywords,
  type ExperienceLevel,
  type EmploymentType,
  type JobRadarOnboardingStep,
  type OnboardingAlertDraft,
  type WorkMode,
} from "./lib/jobradarOnboarding";
import "./JobRadarOnboardingPage.css";

type PreviewJob = {
  id: string;
  title: string | null;
  company_name: string | null;
  location: string | null;
  country: string | null;
  remote_type: string | null;
  job_family?: string | null;
  experience_years_min?: number | null;
  experience_years_max?: number | null;
  published_at: string | null;
  posted_at: string | null;
  scraped_at: string | null;
  updated_at: string | null;
  quality_status?: string | null;
  description: string | null;
  tags: string[] | string | null;
  job_skills: string[] | null;
  required_skills: string[] | null;
  optional_skills: string[] | null;
  created_at: string | null;
};

type PreviewCardKind = "match" | "nearby";
type PreviewCard = { job: PreviewJob; score: number; reasons: string[]; kind: PreviewCardKind };
type PreviewAnalyzedCard = {
  job: PreviewJob;
  scored: MatchScoreResult;
  freshness: number;
  gated: boolean;
};
type CvSaveResponse = { ok: boolean; data?: any; error?: string; message?: string };

const PREVIEW_MIN_CARDS = 2;
const PREVIEW_MAX_CARDS = 4;
const PREVIEW_FETCH_LIMIT = 48;
const PREVIEW_TRUE_MATCH_MIN_SCORE = 36;
const PREVIEW_TRUE_MATCH_HIGH_CONFIDENCE_SCORE = 48;
const PREVIEW_NEARBY_MIN_SCORE = 18;

const BEFORE_PURCHASE_STEPS: Array<Exclude<JobRadarOnboardingStep, "done" | "complete-profile" | "cv" | "alerts">> = [
  "profile",
  "preferences",
  "preview",
  "unlock",
];

const STEP_HELPER_TEXT: Record<Exclude<JobRadarOnboardingStep, "done">, string> = {
  profile: "Tu pourras changer d'avis plus tard.",
  preferences: "J'ai préparé ta recherche. Change ce que tu veux.",
  preview: "Voici de premières offres pour toi.",
  unlock: "Facultatif : tu peux continuer gratuitement.",
  "complete-profile": "Encore quelques lignes et on y est.",
  cv: "Avec ton CV, je choisis mieux tes offres.",
  alerts: "Tes offres viennent à toi.",
};

function normalizeText(input: string) {
  return (input ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function buildOnboardingFeedHref(desiredRole: string | null | undefined) {
  const role = String(desiredRole ?? "").replace(/\s+/g, " ").trim();
  if (!role) return "/jobradar/feed";
  const params = new URLSearchParams({ q: role, source: "onboarding" });
  return `/jobradar/feed?${params.toString()}`;
}

function normKeyword(input: string) {
  return canonicalizeText(input ?? "").toLowerCase().trim();
}

function normalizeTagList(value: PreviewJob["tags"]) {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value !== "string") return [];

  return value
    .replace(/^\{|\}$/g, "")
    .split(/[,;|\n]/)
    .map((item) => item.trim().replace(/^"+|"+$/g, ""))
    .filter(Boolean);
}

function getPreviewFreshness(job: PreviewJob) {
  const raw = job.published_at ?? job.posted_at ?? job.scraped_at ?? job.updated_at ?? job.created_at ?? "";
  const parsed = Date.parse(raw);
  return Number.isNaN(parsed) ? 0 : parsed;
}

async function fetchPreviewCandidates() {
  const selectFields = `
    id,
    title,
    company_name,
    location,
    country,
    remote_type,
    job_family,
    experience_years_min,
    experience_years_max,
    published_at,
    posted_at,
    scraped_at,
    created_at,
    updated_at,
    quality_status,
    tags,
    job_skills,
    required_skills,
    optional_skills,
    description:description_text
  `;

  const { data: primaryData, error: primaryError } = await supabase
    .from("jobs")
    .select(selectFields)
    .eq("is_active", true)
    .eq("is_expired", false)
    .in("job_status", ["active", "stale"])
    .or("quality_status.eq.ok,quality_status.is.null")
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("scraped_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false, nullsFirst: false })
    .limit(PREVIEW_FETCH_LIMIT);

  if (primaryError) throw primaryError;

  const primaryRows = ((primaryData ?? []) as PreviewJob[]).filter((job) => Boolean(job.id && job.title));
  if (primaryRows.length >= PREVIEW_MIN_CARDS) return primaryRows;

  const { data: reserveData, error: reserveError } = await supabase
    .from("jobs")
    .select(selectFields)
    .eq("is_active", true)
    .eq("is_expired", false)
    .in("job_status", ["active", "stale"])
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("scraped_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false, nullsFirst: false })
    .limit(PREVIEW_FETCH_LIMIT);

  if (reserveError) {
    if (primaryRows.length > 0) return primaryRows;
    throw reserveError;
  }

  const deduped = new Map<string, PreviewJob>();
  for (const job of [...primaryRows, ...((reserveData ?? []) as PreviewJob[])]) {
    if (!job.id || !job.title || deduped.has(job.id)) continue;
    deduped.set(job.id, job);
  }
  return Array.from(deduped.values());
}

function buildPreviewInfo(job: PreviewJob, params: { role: string; keywords: string[]; sectors: string[]; workModes: string[]; countries: string[] }) {
  const hay = normalizeText(
    [
      job.title,
      job.company_name,
      job.location,
      job.country,
      job.remote_type,
      job.description,
      ...normalizeTagList(job.tags),
      ...(job.job_skills ?? []),
      ...(job.required_skills ?? []),
      ...(job.optional_skills ?? []),
    ]
      .filter(Boolean)
      .join(" ")
  );
  let score = 0;
  const reasons: string[] = [];
  if (params.role && hay.includes(normalizeText(params.role))) {
    score += 5;
    reasons.push(`Le rôle ressemble à « ${params.role} ».`);
  }
  const keyword = params.keywords.find((item) => hay.includes(normalizeText(item)));
  if (keyword) {
    score += 2;
    reasons.push(`Le mot-clé « ${keyword} » ressort dans l'offre.`);
  }
  const mode = params.workModes.find((item) => hay.includes(normalizeText(item === "onsite" ? "site" : item)));
  if (mode) {
    score += 1;
    reasons.push(`Le mode ${mode === "remote" ? "télétravail" : mode === "onsite" ? "sur site" : "hybride"} correspond à ta préférence.`);
  }
  if (!isAllCountriesSelection(params.countries)) {
    const country = params.countries.find((code) => hay.includes(normalizeText(getCountryLabel(code))));
    if (country) {
      score += 1;
      reasons.push(`Elle est dans le pays que tu as choisi : ${getCountryLabel(country)}.`);
    }
  }
  const sector = params.sectors.find((item) => hay.includes(normalizeText(item.split("&")[0] ?? item)));
  if (sector) {
    score += 1;
    reasons.push(`Elle est dans ton secteur : ${sector}.`);
  }
  if (!reasons.length) reasons.push("Cette offre ressemble aux postes que tu cherches.");
  return { score, reasons: reasons.slice(0, 2) };
}
void buildPreviewInfo;

async function fetchPreviewCvContext() {
  try {
    const { data, error } = await supabase.functions.invoke<CvSaveResponse>("cv_save", {
      body: { action: "get_active" },
    });

    if (error) throw error;
    if (!data?.ok) return { skills: [] as string[] };

    return {
      skills: Array.isArray(data?.data?.skills)
        ? data.data.skills.map((skill: unknown) => String(skill ?? "").trim()).filter((skill: string) => Boolean(skill))
        : ([] as string[]),
    };
  } catch {
    return { skills: [] as string[] };
  }
}

function buildPreviewGeoPrefs(params: { desiredRole: string; keywords: string[]; workModes: string[]; countries: string[] }) {
  return buildGeoPreferences([
    {
      name: [params.desiredRole, ...params.workModes].filter(Boolean).join(" "),
      keywords: params.keywords,
      countries: isAllCountriesSelection(params.countries) ? [] : params.countries,
    },
  ]);
}

function previewTitleHasAny(job: PreviewJob, terms: string[]) {
  const title = normalizeText(job.title ?? "");
  return terms.some((term) => title.includes(normalizeText(term)));
}

function collapsePreviewText(input: string | null | undefined) {
  return String(input ?? "").replace(/\s+/g, " ").trim();
}

function cleanPreviewSignal(value: string) {
  return collapsePreviewText(value.replace(/\s*\((titre|desc|title|description)\)\s*$/i, ""));
}

function buildPreviewHay(job: PreviewJob) {
  return normalizeText(
    [
      job.title,
      job.company_name,
      job.location,
      job.country,
      job.remote_type,
      job.description,
      ...normalizeTagList(job.tags),
      ...(job.job_skills ?? []),
      ...(job.required_skills ?? []),
      ...(job.optional_skills ?? []),
    ]
      .filter(Boolean)
      .join(" ")
  );
}

function buildPreviewLocationReason(job: PreviewJob, kind: PreviewCardKind) {
  const remote = normalizeText(job.remote_type ?? "");
  const location = collapsePreviewText(job.location ?? job.country);

  if (remote.includes("remote")) {
    return kind === "match"
      ? "C'est du télétravail, comme tu le voulais."
      : "Tu peux y travailler à distance.";
  }

  if (remote.includes("hybrid") || remote.includes("hybride")) {
    return kind === "match"
      ? "La façon de travailler est celle que tu cherches."
      : "La façon de travailler peut te convenir.";
  }

  if (location) {
    return kind === "match"
      ? "Elle est là où tu cherches."
      : "Elle est dans un pays que tu acceptes.";
  }

  return null;
}

function buildPreviewEmploymentReason(job: PreviewJob, employmentTypes: EmploymentType[]) {
  if (!employmentTypes.length) return null;

  const hay = buildPreviewHay(job);
  const matchers: Array<{ type: EmploymentType; tests: string[]; reason: string }> = [
    {
      type: "cdi",
      tests: [" cdi ", "permanent", "long term", "full time"],
      reason: "C'est le type de contrat que tu cherches.",
    },
    {
      type: "contract",
      tests: [" cdd ", "contract", "mission", "fixed term", "consultant"],
      reason: "C'est une mission, tu as dit que ça t'allait.",
    },
    {
      type: "internship",
      tests: ["stage", "internship", "intern ", "alternance", "trainee"],
      reason: "Ce type de contrat peut te convenir.",
    },
    {
      type: "freelance",
      tests: ["freelance", "contractor", "consultant independant"],
      reason: "C'est du freelance, comme tu le voulais.",
    },
    {
      type: "part-time",
      tests: ["part time", "part-time", "temps partiel"],
      reason: "L'horaire peut te convenir.",
    },
  ];

  for (const matcher of matchers) {
    if (!employmentTypes.includes(matcher.type)) continue;
    if (matcher.tests.some((test) => hay.includes(normalizeText(test)))) return matcher.reason;
  }

  return null;
}

function buildPreviewQualityLabel(kind: PreviewCardKind, score: number) {
  if (kind === "match") {
    return score >= PREVIEW_TRUE_MATCH_HIGH_CONFIDENCE_SCORE ? "Pour toi" : "À regarder";
  }

  return score >= PREVIEW_NEARBY_MIN_SCORE + 8 ? "À regarder" : "Peut-être";
}

function buildPreviewExperienceReason(job: PreviewJob, experienceLevel: ExperienceLevel, kind: PreviewCardKind) {
  const min = job.experience_years_min ?? null;
  const max = job.experience_years_max ?? null;

  if (experienceLevel === "senior" || experienceLevel === "executive") {
    if ((min != null && min >= 5) || previewTitleHasAny(job, ["senior", "lead", "head", "director", "principal"])) {
      return "Le niveau demandé ressemble au tien.";
    }
  }

  if (experienceLevel === "intermediate") {
    if ((min != null && min <= 5 && (max == null || max >= 3)) || !previewTitleHasAny(job, ["intern", "junior", "head", "director"])) {
      return kind === "match"
        ? "Le niveau demandé ressemble au tien."
        : "Les responsabilités ressemblent à celles que tu as eues.";
    }
  }

  if (experienceLevel === "junior" || experienceLevel === "starter") {
    if ((max != null && max <= 3) || previewTitleHasAny(job, ["junior", "intern", "stage", "trainee", "assistant"])) {
      return "Ton expérience peut suffire pour ce poste.";
    }
  }

  return null;
}

function buildPreviewReasons(
  scored: MatchScoreResult,
  params: {
    desiredRole: string;
    experienceLevel: ExperienceLevel;
    employmentTypes: EmploymentType[];
    kind: PreviewCardKind;
    job: PreviewJob;
    hasCv: boolean;
  }
) {
  const reasons: string[] = [];
  const add = (reason: string | null) => {
    if (!reason || reasons.includes(reason) || reasons.length >= 2) return;
    reasons.push(reason);
  };

  const roleFamily = scored.why.details.breakdown.role_family;
  const matchedAlertKeyword = scored.why.details.breakdown.alert.matched_keywords
    .map((keyword) => cleanPreviewSignal(keyword))
    .find(Boolean);
  const matchedCvSignal = [
    ...(scored.skillsQuality.matched_required_skills ?? []),
    ...(scored.skillsQuality.matched_optional_skills ?? []),
    ...(scored.why.cv ?? []),
  ]
    .map((signal) => cleanPreviewSignal(signal))
    .find(Boolean);

  if (roleFamily.relation === "match") {
    add(
      params.desiredRole
        ? params.kind === "match"
          ? "Le poste ressemble à celui que tu cherches."
          : "Le poste ressemble à celui que tu cherches."
        : params.kind === "match"
        ? "Le poste ressemble à celui que tu cherches."
        : "Le poste est proche de ton métier."
    );
  }

  if (matchedAlertKeyword) {
    add(
      params.kind === "match"
        ? "Le titre et les missions ressemblent à ta recherche."
        : "Le sujet est proche de ta recherche."
    );
  }

  if (scored.geoRemote.considered && scored.geoRemote.points_awarded > 0) {
    add(buildPreviewLocationReason(params.job, params.kind));
  }

  add(buildPreviewExperienceReason(params.job, params.experienceLevel, params.kind));
  add(buildPreviewEmploymentReason(params.job, params.employmentTypes));

  if (matchedCvSignal && params.hasCv) {
    add(
      params.kind === "match"
        ? "Elle va bien avec ton profil."
        : "Elle va assez bien avec ton profil."
    );
  }

  if (!params.hasCv && (scored.why.cv.length > 0 || scored.skillsQuality.points_awarded > 0)) {
    add(
      params.kind === "match"
        ? "Complète ton profil pour savoir si elle te va."
        : "Elle est proche. Complète ton profil pour en être sûr."
    );
  }

  if (params.kind === "match" && params.desiredRole && reasons.length < 2) {
    add("Le poste ressemble à celui que tu cherches.");
  }

  if (!reasons.length) {
    add(
      params.kind === "match"
        ? "Cette offre ressemble à ta recherche."
        : "Elle peut valoir un coup d'œil."
    );
  }

  return reasons.slice(0, 2);
}

function pickPreviewCards(cards: PreviewAnalyzedCard[]) {
  const ungated = cards.filter((card) => !card.gated);

  const trueMatches = ungated.filter((card) => {
    const relation = card.scored.roleFamily.relation;
    return (
      card.scored.score >= PREVIEW_TRUE_MATCH_MIN_SCORE &&
      (relation === "match" || card.scored.score >= PREVIEW_TRUE_MATCH_HIGH_CONFIDENCE_SCORE)
    );
  });

  if (trueMatches.length >= PREVIEW_MIN_CARDS) {
    return {
      mode: "match" as const,
      cards: trueMatches
        .sort((a, b) => b.scored.score - a.scored.score || b.freshness - a.freshness)
        .slice(0, PREVIEW_MAX_CARDS),
    };
  }

  const nearbyBase = ungated.filter((card) => card.scored.score >= PREVIEW_NEARBY_MIN_SCORE);
  const nearbyPool =
    nearbyBase.length >= PREVIEW_MIN_CARDS
      ? nearbyBase
      : ungated.sort((a, b) => b.scored.score - a.scored.score || b.freshness - a.freshness).slice(0, PREVIEW_MAX_CARDS);

  return {
    mode: "nearby" as const,
    cards: nearbyPool
      .sort((a, b) => b.scored.score - a.scored.score || b.freshness - a.freshness)
      .slice(0, PREVIEW_MAX_CARDS),
  };
}

function Panel({ children }: { children: ReactNode }) {
  return <div className="jrOnbPanel">{children}</div>;
}

export default function JobRadarOnboardingPage() {
  const { session } = useSession();
  const canal = canalOffres(session?.user);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { pushToast } = useToast();
  const onboarding = useJobRadarOnboarding();
  const stepParam = (searchParams.get("step") || "") as JobRadarOnboardingStep;
  const currentStep = useMemo<Exclude<JobRadarOnboardingStep, "done">>(() => {
    const keys = JOBRADAR_FLOW_STEPS.map((item) => item.key);
    if (keys.includes(stepParam as Exclude<JobRadarOnboardingStep, "done">)) {
      return stepParam as Exclude<JobRadarOnboardingStep, "done">;
    }
    return onboarding.nextStep === "done" ? "alerts" : (onboarding.nextStep as Exclude<JobRadarOnboardingStep, "done">);
  }, [stepParam, onboarding.nextStep]);

  useEffect(() => {
    // Ne compte comme un vrai "début" que si l'utilisateur arrive sur la
    // toute première étape — pas à chaque fois qu'il revient sur un
    // onboarding déjà en cours, pour ne pas gonfler artificiellement le
    // nombre de tutorial_begin.
    if (currentStep === "profile") trackTutorialBegin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const upgradeScreenTrackedRef = useRef(false);
  useEffect(() => {
    if (currentStep !== "unlock") {
      upgradeScreenTrackedRef.current = false;
      return;
    }
    if (upgradeScreenTrackedRef.current) return;
    upgradeScreenTrackedRef.current = true;
    trackUpgradeScreenShown();
  }, [currentStep]);

  const [desiredRole, setDesiredRole] = useState("");
  const metierSuggestions = useMetierReferentiel(desiredRole);
  const [countryCodes, setCountryCodes] = useState<string[]>([]);
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>("");
  const [employmentTypes, setEmploymentTypes] = useState<EmploymentType[]>([]);
  const [keywordInput, setKeywordInput] = useState("");
  const [keywords, setKeywords] = useState<string[]>([]);
  const [workModes, setWorkModes] = useState<WorkMode[]>([]);
  const [sectors, setSectors] = useState<string[]>([]);
  const [alertDrafts, setAlertDrafts] = useState<OnboardingAlertDraft[]>([]);
  const [previewCards, setPreviewCards] = useState<PreviewCard[]>([]);
  const [previewMode, setPreviewMode] = useState<PreviewCardKind>("nearby");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewReloadKey, setPreviewReloadKey] = useState(0);
  const [showAllSectors, setShowAllSectors] = useState(false);
  const deferredKeywords = useDeferredValue(keywords);

  const suggestionBundle = useMemo(
    () =>
      desiredRole.trim() && countryCodes.length && experienceLevel && employmentTypes.length
        ? buildOnboardingSuggestions({
            desiredRole,
            experienceLevel,
            countryCodes,
            employmentTypes,
            workModes,
            existingKeywords: keywords,
            existingSectors: sectors,
          })
        : null,
    [desiredRole, countryCodes, experienceLevel, employmentTypes, workModes, keywords, sectors]
  );

  const suggestedSectors = useMemo(() => suggestionBundle?.sectors ?? [], [suggestionBundle]);
  const additionalSectors = useMemo(
    () => SECTOR_OPTIONS.filter((sector) => !suggestedSectors.includes(sector)),
    [suggestedSectors]
  );
  const experienceLabel =
    EXPERIENCE_LEVEL_OPTIONS.find((option) => option.value === experienceLevel)?.label ?? "Niveau à préciser";
  const geographyLabel = buildCountrySelectionLabel(countryCodes);

  useEffect(() => {
    queueMicrotask(() => {
      const profile = onboarding.onboarding.profile ?? {};
      const preferences = onboarding.onboarding.preferences ?? {};
      setDesiredRole(profile.desiredRole ?? "");
      setCountryCodes(profile.countryCodes ?? []);
      setExperienceLevel(profile.experienceLevel ?? "");
      setEmploymentTypes((profile.employmentTypes ?? []) as EmploymentType[]);
      setKeywords(preferences.keywords ?? []);
      setWorkModes((preferences.workModes ?? []) as WorkMode[]);
      setSectors(preferences.sectors ?? []);
      setAlertDrafts(preferences.alertDrafts ?? []);
    });
  }, [onboarding.onboarding]);

  useEffect(() => {
    if (onboarding.loading) return;
    if (onboarding.isOnboarded) {
      navigate(buildOnboardingFeedHref(desiredRole || onboarding.onboarding.profile?.desiredRole), { replace: true });
      return;
    }
    if (!onboarding.isOnboarded) {
      if (!onboarding.hasActivePass && isAfterPurchaseStep(currentStep)) {
        navigate(buildJobRadarOnboardingHref(onboarding.nextStep), { replace: true });
      }
      if (onboarding.hasActivePass && BEFORE_PURCHASE_STEPS.includes(currentStep as (typeof BEFORE_PURCHASE_STEPS)[number])) {
        return;
      }
    }
  }, [
    onboarding.loading,
    onboarding.isOnboarded,
    onboarding.hasActivePass,
    onboarding.nextStep,
    onboarding.onboarding.profile?.desiredRole,
    desiredRole,
    currentStep,
    navigate,
  ]);

  useEffect(() => {
    if (currentStep !== "preview") return;
    let active = true;
    const loadPreview = async () => {
      setPreviewLoading(true);
      setPreviewError(null);
      try {
        const [rows, cvContext] = await Promise.all([fetchPreviewCandidates(), fetchPreviewCvContext()]);
        if (!active) return;

        const alertKeywords: string[] = Array.from(
          new Set([desiredRole, ...deferredKeywords].map(normKeyword).filter((keyword): keyword is string => Boolean(keyword)))
        );
        const cvKeywords: string[] = Array.from(
          new Set(
            (cvContext.skills ?? [])
              .map((skill: string) => skill.trim())
              .filter((skill: string): skill is string => Boolean(skill))
          )
        );
        const geoPrefs = buildPreviewGeoPrefs({
          desiredRole,
          keywords: deferredKeywords,
          workModes,
          countries: countryCodes,
        });

        const analyzedCards: PreviewAnalyzedCard[] = rows
          .map((job) => {
            const scored = computeJobMatchScore({
              job: {
                ...job,
                tags: normalizeTagList(job.tags),
              },
              alertKeywords,
              cvKeywords,
              cvExp: null,
              geoPrefs,
              desiredRole,
            });
            return {
              job,
              scored,
              freshness: getPreviewFreshness(job),
              gated: scored.roleFamily.gated,
            } satisfies PreviewAnalyzedCard;
          });

        const picked = pickPreviewCards(analyzedCards);
        const ranked = picked.cards.map((card) => ({
          job: card.job,
          score: card.scored.score,
          reasons: buildPreviewReasons(card.scored, {
            desiredRole,
            experienceLevel,
            employmentTypes,
            kind: picked.mode,
            job: card.job,
            hasCv: cvContext.skills.length > 0,
          }),
          kind: picked.mode,
        }));

        setPreviewMode(picked.mode);
        setPreviewCards(ranked);
        trackPreviewShown({ exactMatch: picked.mode === "match", resultsCount: ranked.length });
        if (picked.mode !== "match") {
          trackPreviewNoExactMatch({ resultsCount: ranked.length });
        }
      } catch (error) {
        if (!active) return;
        console.error("Failed to load JobRadar preview teasers", error);
        setPreviewMode("nearby");
        setPreviewCards([]);
        setPreviewError("Tes premières offres ne s'affichent pas. Réessaie dans une minute.");
      } finally {
        if (active) setPreviewLoading(false);
      }
    };
    void loadPreview();
    return () => {
      active = false;
    };
  }, [currentStep, desiredRole, deferredKeywords, workModes, countryCodes, experienceLevel, employmentTypes, previewReloadKey]);

  const previewContent = useMemo(() => {
    if (previewMode === "match") {
      return {
        eyebrow: "Tes premières offres",
        title: "Ces offres ressemblent à ce que tu cherches.",
        body:
          "Elles correspondent à ton métier et à tes pays. Continue, et j'en trouverai d'autres.",
        chips: ["Ton métier", "Tes pays et ton niveau", "Lecture gratuite, en entier"],
        emptyTitle: "Je n'ai pas encore trouvé assez d'offres pour toi.",
        emptyBody:
          "Il y en a peu pour ce métier en ce moment. Garde ton alerte : je t'écris quand une offre sort.",
      };
    }

    return {
      eyebrow: "Offres proches",
      title: "Voici des offres proches pour commencer.",
      body:
        "Pour en voir de plus proches, ajoute ton CV ou change les mots de ta recherche.",
      chips: ["Ajoute ton CV", "Active tes alertes", "Change ta recherche"],
      emptyTitle: "Je n'ai pas encore grand-chose pour toi.",
      emptyBody:
        "Ajoute ton CV et précise ton métier : je pourrai mieux chercher.",
    };
  }, [previewMode]);
  const preferencesAdvisor = useMemo(() => getJobRadarAdvisorCopy({ key: "onboarding-preferences" }), []);
  const previewAdvisor = useMemo(
    () => getJobRadarAdvisorCopy({ key: "onboarding-preview", mode: previewMode, hasCv: onboarding.hasCv }),
    [previewMode, onboarding.hasCv]
  );

  const completedSteps = useMemo(() => {
    const done: Array<Exclude<JobRadarOnboardingStep, "done">> = [];
    if (desiredRole && countryCodes.length && experienceLevel && employmentTypes.length) done.push("profile");
    if ((keywords.length || workModes.length || sectors.length || alertDrafts.length) || onboarding.onboarding.preferences?.skipped) done.push("preferences");
    if (onboarding.onboarding.previewSeenAt) done.push("preview");
    if (onboarding.hasActivePass) done.push("unlock");
    if (onboarding.profileCompletionReady) done.push("complete-profile");
    if (onboarding.hasCv) done.push("cv");
    if (onboarding.alertsCount > 0) done.push("alerts");
    return done;
  }, [
    desiredRole,
    countryCodes.length,
    experienceLevel,
    employmentTypes.length,
    keywords.length,
    workModes.length,
    sectors.length,
    alertDrafts.length,
    onboarding.onboarding.preferences?.skipped,
    onboarding.onboarding.previewSeenAt,
    onboarding.hasActivePass,
    onboarding.profileCompletionReady,
    onboarding.hasCv,
    onboarding.alertsCount,
  ]);

  function removeAlertDraft(id: string) {
    setAlertDrafts((prev) => prev.filter((draft) => draft.id !== id));
  }

  function updateAlertDraft(id: string, patch: Partial<OnboardingAlertDraft>) {
    setAlertDrafts((prev) => prev.map((draft) => (draft.id === id ? { ...draft, ...patch } : draft)));
  }

  async function saveProfile() {
    if (!desiredRole.trim() || !countryCodes.length || !experienceLevel || !employmentTypes.length) {
      pushToast({ kind: "error", title: "Profil incomplet", message: "Il reste des cases vides. Remplis les quatre pour continuer." });
      return;
    }

    const existingPreferences = onboarding.onboarding.preferences ?? {};
    const shouldSeedPreferences = !existingPreferences.completedAt;
    const generated = buildOnboardingSuggestions({
      desiredRole: desiredRole.trim(),
      experienceLevel,
      countryCodes,
      employmentTypes,
      workModes: existingPreferences.workModes ?? [],
      existingKeywords: shouldSeedPreferences ? [] : existingPreferences.keywords ?? [],
      existingSectors: shouldSeedPreferences ? [] : existingPreferences.sectors ?? [],
    });

    await onboarding.saveOnboarding({
      currentStep: "preferences",
      profile: {
        desiredRole: desiredRole.trim(),
        countryCodes,
        experienceLevel,
        employmentTypes,
        completedAt: new Date().toISOString(),
      },
      preferences: shouldSeedPreferences
        ? {
            keywords: generated.keywords,
            workModes: existingPreferences.workModes ?? [],
            sectors: generated.sectors,
            alertDrafts: generated.alertDrafts,
            suggestionSignature: generated.suggestionSignature,
            skipped: false,
            completedAt: null,
          }
        : {
            ...existingPreferences,
            suggestionSignature: generated.suggestionSignature,
          },
    });
    setSearchParams({ step: "preferences" });
  }

  async function savePreferences(skipped = false) {
    trackPreferencesValidated({ skipped });
    // Le clic qui mène ici est celui qui disclose la création de l'alerte
    // gratuite (Ajustement 1) : c'est donc bien le moment du consentement,
    // que la création réussisse ou non ensuite.
    trackAlertConsentGiven();
    await onboarding.saveOnboarding({
      currentStep: "preview",
      preferences: {
        keywords,
        workModes,
        sectors,
        alertDrafts,
        suggestionSignature: suggestionBundle?.suggestionSignature ?? onboarding.onboarding.preferences?.suggestionSignature ?? null,
        skipped,
        completedAt: new Date().toISOString(),
      },
    });

    // Ajustement 1 (consentement explicite) : le clic sur le bouton qui
    // amene ici — quel que soit le libelle exact — a ete accompagne du
    // texte disclosant qu'une premiere alerte gratuite serait activee.
    // La creation elle-meme est idempotente cote base (voir migration
    // 20260724100000 et jobradar_upsert_onboarding_alert) : ce n'est donc
    // jamais cet appel qui pourrait dupliquer une alerte, meme rappele
    // plusieurs fois (double clic, retour en arriere puis renvoi).
    const created = await activateOnboardingAlert({
      desiredRole,
      countryCodes,
      alertDrafts,
    });
    if (created) {
      trackAlertCreated({
        hasCountryFilter: Boolean(created.countries && created.countries.length > 0),
        frequency: created.frequency,
        channel: "email",
        source: "onboarding",
      });
      await onboarding.refresh();
    }

    setSearchParams({ step: "preview" });
  }

  async function savePreviewSeen() {
    await onboarding.saveOnboarding({ currentStep: "unlock", previewSeenAt: new Date().toISOString() });
    setSearchParams({ step: "unlock" });
  }

  function openPreviewJob(jobId: string) {
    // Les offres sont gratuites pour tous depuis le 11 déc. 2026 (migration
    // 20261211170000_jobradar_gratuit_sans_pass) : la fiche s'ouvre directement.
    navigate(`/jobradar/jobs/${jobId}`);
  }

  const stepMeta = JOBRADAR_FLOW_STEPS.find((item) => item.key === currentStep)!;
  const currentStepNumber = JOBRADAR_FLOW_STEPS.findIndex((item) => item.key === currentStep) + 1;
  const phaseLabel = stepMeta.phase === "before_purchase" ? "Personnalisation de tes offres" : "Finalisation";
  const profileStep = (
    <Panel>
      <div className="jrOnbFormGrid">
        <label className="jrOnbField">
          Quel poste cherches-tu ?
          <input className="jrOnbInput" value={desiredRole} onChange={(e) => setDesiredRole(e.target.value)} placeholder="Ex. assistant comptable, menuisier, pilote de ligne, géologue…" list="jr-metiers-onboarding" autoComplete="off" />
          <datalist id="jr-metiers-onboarding">
            {metierSuggestions.suggestions.map((metier) => (
              <option key={metier} value={metier} />
            ))}
          </datalist>
          <small className="jrOnbFieldHint">Écris-le comme tu le dirais à un ami.</small>
        </label>
        <label className="jrOnbField">
          Dans quel pays veux-tu travailler ?
          <select className="jrOnbInput" value={countryCodes[0] ?? ""} onChange={(e) => setCountryCodes(e.target.value ? [e.target.value] : [])}>
            <option value="">Choisis un pays</option>
            {ONBOARDING_COUNTRY_OPTIONS.map((option) => (
              <option key={option.code} value={option.code}>
                {option.label}
              </option>
            ))}
          </select>
          <small className="jrOnbFieldHint">Tu peux aussi choisir tous les pays, ou le travail à distance.</small>
        </label>
        <div className="jrOnbField">
          Combien d'expérience as-tu ?
          <small className="jrOnbFieldHint">Comme ça, je ne t'envoie pas de postes trop débutants ou trop élevés.</small>
          <div className="jrOnbChoices">
            {EXPERIENCE_LEVEL_OPTIONS.map((option) => (
              <button key={option.value} type="button" className={`jrOnbChoice ${experienceLevel === option.value ? "is-active" : ""}`} onClick={() => setExperienceLevel(option.value)}>
                <span>{option.label}</span>
                <small>{option.hint}</small>
              </button>
            ))}
          </div>
        </div>
        <div className="jrOnbField">
          Quel contrat cherches-tu ?
          <small className="jrOnbFieldHint">Tu peux en choisir plusieurs.</small>
          <div className="jrOnbPills">
            {EMPLOYMENT_TYPE_OPTIONS.map((option) => {
              const active = employmentTypes.includes(option.value);
              return (
                <button
                  key={option.value}
                  type="button"
                  className={`jrOnbPill ${active ? "is-active" : ""}`}
                  onClick={() =>
                    setEmploymentTypes((prev) =>
                      prev.includes(option.value) ? prev.filter((item) => item !== option.value) : [...prev, option.value]
                    )
                  }
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <div className="jrOnbActions">
        <button className="btn btnPrimary" type="button" onClick={() => void saveProfile()} disabled={onboarding.saving}>
          Continuer
        </button>
      </div>
    </Panel>
  );

  const preferencesStep = (
    <Panel>
      <JobRadarAdvisor
        {...preferencesAdvisor}
        cta={{
          label: "Voir et recevoir mes offres",
          onClick: () => void savePreferences(false),
        }}
      />

      <div className="jrOnbSignalRow">
        <span className="jrOnbSignalChip">Poste : {desiredRole || "À préciser"}</span>
        <span className="jrOnbSignalChip">Pays : {geographyLabel}</span>
        <span className="jrOnbSignalChip">Niveau : {experienceLabel}</span>
        {workModes.length > 0 ? <span className="jrOnbSignalChip">Façon de travailler : {workModes.map(getWorkModeLabel).join(" · ")}</span> : null}
      </div>

      <div className="jrOnbPersonalBlock">
        <div className="jrOnbPersonalBlock__header">
          <div>
            <div className="jrOnbDrafts__eyebrow">Mots de ta recherche</div>
            <h2>Déjà remplis pour toi</h2>
          </div>
          <p>Retire ceux qui ne vont pas, ajoute les tiens.</p>
        </div>

        <div className="jrOnbPills">
          {keywords.map((keyword) => (
            <button key={keyword} type="button" className="jrOnbPill is-active" onClick={() => setKeywords((prev) => prev.filter((item) => item !== keyword))}>
              {keyword} ×
            </button>
          ))}
        </div>

        <div className="jrOnbKeywordComposer">
          <label className="jrOnbField jrOnbField--compact">
            Ajouter un mot
            <div className="jrOnbKeywordRow">
              <input
                className="jrOnbInput"
                value={keywordInput}
                onChange={(e) => setKeywordInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    const next = splitKeywords(keywordInput);
                    if (!next.length) return;
                    setKeywords((prev) => Array.from(new Set([...prev, ...next])));
                    setKeywordInput("");
                  }
                }}
                placeholder="Ex : Power BI, ONG, paie"
              />
              <button
                className="btn btnGhost"
                type="button"
                onClick={() => {
                  const next = splitKeywords(keywordInput);
                  if (!next.length) return;
                  setKeywords((prev) => Array.from(new Set([...prev, ...next])));
                  setKeywordInput("");
                }}
              >
                Ajouter
              </button>
            </div>
          </label>
        </div>
      </div>

      <div className="jrOnbFormGrid jrOnbFormGrid--balanced">
        <div className="jrOnbField">
          Façon de travailler
          <div className="jrOnbPills">
            {WORK_MODE_OPTIONS.map((option) => {
              const active = workModes.includes(option.value);
              return (
                <button
                  key={option.value}
                  type="button"
                  className={`jrOnbPill ${active ? "is-active" : ""}`}
                  onClick={() =>
                    setWorkModes((prev) => (prev.includes(option.value) ? prev.filter((item) => item !== option.value) : [...prev, option.value]))
                  }
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="jrOnbField">
          Secteurs
          <div className="jrOnbPills jrOnbPills--suggested">
            {suggestedSectors.map((sector) => {
              const active = sectors.includes(sector);
              return (
                <button
                  key={sector}
                  type="button"
                  className={`jrOnbPill jrOnbPill--suggested ${active ? "is-active" : ""}`}
                  onClick={() => setSectors((prev) => (prev.includes(sector) ? prev.filter((item) => item !== sector) : [...prev, sector]))}
                >
                  {sector}
                </button>
              );
            })}
          </div>

          {additionalSectors.length > 0 && (
            <div className="jrOnbSecondaryOptions">
              <button className="btn btnGhost jrOnbSecondaryOptions__toggle" type="button" onClick={() => setShowAllSectors((prev) => !prev)}>
                {showAllSectors ? "Masquer les autres secteurs" : "Voir d'autres secteurs"}
              </button>
              {showAllSectors && (
                <div className="jrOnbPills jrOnbPills--secondary">
                  {additionalSectors.map((sector) => {
                    const active = sectors.includes(sector);
                    return (
                      <button
                        key={sector}
                        type="button"
                        className={`jrOnbPill jrOnbPill--secondary ${active ? "is-active" : ""}`}
                        onClick={() => setSectors((prev) => (prev.includes(sector) ? prev.filter((item) => item !== sector) : [...prev, sector]))}
                      >
                        {sector}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Panel>
  );
  const alertDraftsBlock = (
    <div className="jrOnbDrafts">
      <div className="jrOnbDrafts__header">
        <div>
          <div className="jrOnbDrafts__eyebrow">Tes alertes</div>
          <h2>J'ai préparé deux alertes pour toi</h2>
        </div>
        <p>Garde les deux, ou retire celle qui ne t'intéresse pas.</p>
      </div>

      <div className="jrOnbAlertGrid">
        {alertDrafts.map((draft) => (
          <article key={draft.id} className="jrOnbAlertCard">
            <div className="jrOnbAlertCard__top">
              <div>
                <div className="jrOnbAlertCard__title">{draft.name}</div>
                {draft.rationale ? <p className="jrOnbAlertCard__why">{draft.rationale}</p> : null}
              </div>
              <button className="btn btnGhost" type="button" onClick={() => removeAlertDraft(draft.id)}>
                Retirer
              </button>
            </div>
            <div className="jrOnbAlertCard__meta">
              <span>Pays : {draft.countries == null || draft.countries.includes(ALL_COUNTRIES_CODE) ? "Tous pays" : buildCountrySelectionLabel(draft.countries)}</span>
              <span>Fréquence : {draft.frequency === "weekly" ? "Chaque semaine" : "Chaque matin"}</span>
            </div>
            <div className="jrOnbPills jrOnbPills--dense">
              {draft.keywords.map((keyword) => (
                <span key={`${draft.id}-${keyword}`} className="jrOnbPill is-active jrOnbPill--static">
                  {keyword}
                </span>
              ))}
            </div>
            <label className="jrOnbField jrOnbField--compact">
              Fréquence
              <select className="jrOnbInput" value={draft.frequency} onChange={(e) => updateAlertDraft(draft.id, { frequency: e.target.value as OnboardingAlertDraft["frequency"] })}>
                <option value="daily">Chaque matin</option>
                <option value="weekly">Chaque semaine</option>
                
              </select>
            </label>
          </article>
        ))}
      </div>
    </div>
  );

  const previewStep = (
    <Panel>
      {previewLoading ? (
        <div className="jrOnbState">Je cherche tes premières offres…</div>
      ) : !previewLoading && previewError ? (
        <div className="jrOnbValuePanel jrOnbValuePanel--soft">
          <h2>Tes offres ne s'affichent pas.</h2>
          <p>{previewError}</p>
          <div className="jrOnbActions">
            <button className="btn btnGhost" type="button" onClick={() => setPreviewReloadKey((prev) => prev + 1)}>
              Réessayer
            </button>
          </div>
        </div>
      ) : (
        <div className="jrOnbPreviewSection">
          {onboarding.alertsCount > 0 && (
            <div className="jrOnbValuePanel jrOnbValuePanel--soft">
              <h2>Ton alerte est active.</h2>
              <p>Les nouvelles offres t'arrivent {canal}, gratuitement.</p>
            </div>
          )}
          <JobRadarAdvisor
            {...previewAdvisor}
            variant="compact"
            cta={
              previewMode === "match"
                ? {
                    label: previewAdvisor.ctaLabel ?? "Continuer",
                    onClick: () => void savePreviewSeen(),
                  }
                : onboarding.hasCv
                ? {
                    label: previewAdvisor.ctaLabel ?? "Changer ma recherche",
                    onClick: () => setSearchParams({ step: "preferences" }),
                  }
                : {
                    label: previewAdvisor.ctaLabel ?? "Ajouter mon CV",
                    to: "/me/cv?flow=onboarding",
                  }
            }
          />
        <div className="jrOnbPreviewGrid">
          {previewCards.map((card) => (
            <article
              key={card.job.id}
              className={`jrOnbJobCard jrOnbJobCard--interactive ${card.kind === "nearby" ? "jrOnbJobCard--nearby" : "jrOnbJobCard--match"}`}
              role="button"
              tabIndex={0}
              onClick={() => openPreviewJob(card.job.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  openPreviewJob(card.job.id);
                }
              }}
            >
              <div className="jrOnbJobCard__top">
                <div>
                  <h3>{card.job.title ?? "Offre JobRadar"}</h3>
                  <p>{[card.job.company_name, card.job.location ?? card.job.country].filter(Boolean).join(" • ") || "Nouvelle offre"}</p>
                </div>
                <div className="jrOnbJobCard__meta">
                  <span className={`jrOnbJobCard__badge ${card.kind === "nearby" ? "is-nearby" : "is-match"}`}>
                    {card.kind === "match" ? "Pour toi" : "Offre proche"}
                  </span>
                  <span className="jrOnbJobCard__score">{buildPreviewQualityLabel(card.kind, card.score)}</span>
                </div>
              </div>
              <div className="jrOnbJobCard__why">
                <div className="jrOnbJobCard__whyTitle">Pourquoi je te la montre</div>
                <ul>{card.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
              </div>
              <div className="jrOnbJobCard__actions">
                <button
                  className="jrOnbJobCard__cta"
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openPreviewJob(card.job.id);
                  }}
                >
                  Voir l'offre
                </button>
              </div>
            </article>
          ))}
          {!previewCards.length && (
            <div className="jrOnbValuePanel jrOnbValuePanel--soft">
              <h2>{previewContent.emptyTitle}</h2>
              <p>{previewContent.emptyBody}</p>
              <div className="jrOnbValuePanel__chips">
                <span>Offres encore ouvertes</span>
                <span>Choisies pour ton métier</span>
                <span>Alerte prête</span>
              </div>
            </div>
          )}
        </div>
        </div>
      )}
      <div className="jrOnbActions">
        <button className="btn btnPrimary" type="button" onClick={() => void savePreviewSeen()} disabled={onboarding.saving}>
          Voir les pass JobRadar
        </button>
        <button className="btn btnGhost" type="button" onClick={() => setSearchParams({ step: "preferences" })}>
          Changer ma recherche
        </button>
      </div>
    </Panel>
  );
  const unlockStep = (
    <Panel>
      {onboarding.alertsCount > 0 && (
        <div className="jrOnbValuePanel jrOnbValuePanel--soft">
          <h2>Ton alerte gratuite est déjà active.</h2>
          <p>Tes offres t'arrivent {canal}. Ce qui suit est facultatif.</p>
        </div>
      )}
      <div className="jrOnbBenefitGrid">
        <div className="jrOnbBenefitCard">
          <strong>Toutes les offres, gratuitement</strong>
          <span>Tu lis chaque offre en entier et tu postules sur le site qui l'a publiée, sans payer.</span>
        </div>
        <div className="jrOnbBenefitCard">
          <strong>Tes alertes, gratuitement</strong>
          <span>Les nouvelles offres de ton métier arrivent {canal}, sans pass.</span>
        </div>
        <div className="jrOnbBenefitCard">
          <strong>Le pass, si tu veux aller plus vite</strong>
          <span>Ama écrit ta candidature. Une par semaine est gratuite, 30 avec le pass de 30 jours. Tu paies une seule fois.</span>
        </div>
      </div>
      <div className="jrOnbValuePanel">
        <h2>Le pass est facultatif.</h2>
        <p>
          Tu peux continuer gratuitement dès maintenant. Si tu veux qu'Ama écrive plus de candidatures, les pass et leurs prix sont sur la page du pass.
        </p>
        <div className="jrOnbActions">
          <button className="btn btnPrimary" type="button" onClick={() => navigate("/pass")}>
            Voir le pass
          </button>
          <button
            className="btn btnGhost"
            type="button"
            onClick={() => {
              trackContinuedFree();
              navigate(buildOnboardingFeedHref(desiredRole || onboarding.onboarding.profile?.desiredRole));
            }}
          >
            Continuer gratuitement
          </button>
        </div>
      </div>
    </Panel>
  );

  const completeProfileStep = (
    <Panel>
      <div className="jrOnbChecklist">
        <div className={`jrOnbChecklist__item ${onboarding.profile?.full_name ? "is-done" : ""}`}>Nom complet</div>
        <div className={`jrOnbChecklist__item ${onboarding.profile?.location ? "is-done" : ""}`}>Ville</div>
        <div className={`jrOnbChecklist__item ${onboarding.profile?.headline ? "is-done" : ""}`}>Ce que tu sais faire</div>
        <div className={`jrOnbChecklist__item ${onboarding.profileCompletionReady ? "is-done" : ""}`}>Expérience ou CV</div>
      </div>
      <div className="jrOnbActions">
        <button className="btn btnPrimary" type="button" onClick={() => navigate("/profile?flow=onboarding")}>
          Compléter mon profil
        </button>
        {onboarding.profileCompletionReady && (
          <button className="btn btnGhost" type="button" onClick={() => setSearchParams({ step: "cv" })}>
            Continuer vers le CV
          </button>
        )}
      </div>
    </Panel>
  );

  const cvStep = (
    <Panel>
      <div className="jrOnbValueCard">
        <strong>{onboarding.hasCv ? "CV déjà présent" : "Pas encore de CV"}</strong>
        <span>
          {onboarding.hasCv
            ? "Ton CV est là. Il reste ton alerte."
            : "Ajoute-le une fois : je m'en sers pour choisir tes offres et préparer tes candidatures."}
        </span>
      </div>
      <div className="jrOnbActions">
        <button className="btn btnPrimary" type="button" onClick={() => navigate("/me/cv?flow=onboarding")}>
          {onboarding.hasCv ? "Vérifier mon CV" : "Ajouter mon CV"}
        </button>
        {onboarding.hasCv && (
          <button className="btn btnGhost" type="button" onClick={() => setSearchParams({ step: "alerts" })}>
            Continuer vers les alertes
          </button>
        )}
      </div>
    </Panel>
  );

  const alertsStep = (
    <Panel>
      <div className="jrOnbValueCard">
        <strong>
          {onboarding.alertsCount > 0
            ? `${onboarding.alertsCount} alerte${onboarding.alertsCount > 1 ? "s" : ""} active${onboarding.alertsCount > 1 ? "s" : ""}`
            : "Aucune alerte active pour l'instant"}
        </strong>
        <span>
          {onboarding.alertsCount > 0
            ? "C'est prêt. Tes offres arrivent chaque matin."
            : "Active une alerte pour recevoir tes offres le matin."}
        </span>
      </div>
      <div className="jrOnbActions">
        <button className="btn btnPrimary" type="button" onClick={() => navigate("/jobradar/alerts?flow=onboarding&prefill=onboarding")}>
          {onboarding.alertsCount > 0 ? "Gérer mes alertes" : "Activer mes alertes"}
        </button>
        {onboarding.alertsCount > 0 && (
          <button className="btn btnGhost" type="button" onClick={() => { trackTutorialComplete(); void onboarding.markOnboardingComplete().then(() => navigate(buildOnboardingFeedHref(desiredRole || onboarding.onboarding.profile?.desiredRole))); }}>
            Ouvrir mes offres
          </button>
        )}
      </div>
    </Panel>
  );

  return (
    <div className="jrOnbShell">
      <section className="jrOnbHero">
        <div className="jrOnbHero__meta">
          <span className="jrOnbHero__badge">Étape {currentStepNumber} sur {JOBRADAR_FLOW_STEPS.length}</span>
          <span className="jrOnbHero__phase">{phaseLabel}</span>
        </div>
        <div className="jrOnbHero__copy">
          <h1>{stepMeta.label}</h1>
          <p>{stepMeta.description}</p>
          <div className="jrOnbHero__helper">{STEP_HELPER_TEXT[currentStep]}</div>
        </div>
        <OnboardingStepper currentStep={currentStep} completedSteps={completedSteps} showSummary={false} />
      </section>

      <section className="jrOnbContent">
        {currentStep === "profile" && profileStep}
        {currentStep === "preferences" && (
          <>
            {preferencesStep}
            {alertDraftsBlock}
            <p className="jrOnbConsentNote">
              En continuant, tu actives une alerte gratuite : les nouvelles offres t'arrivent {canal}. Tu la modifies ou tu l'arrêtes quand tu veux, dans Mes alertes.
            </p>
            <div className="jrOnbActions jrOnbActions--standalone">
              <button className="btn btnPrimary" type="button" onClick={() => void savePreferences(false)} disabled={onboarding.saving}>
                Voir et recevoir mes offres
              </button>
              <button className="btn btnGhost" type="button" onClick={() => void savePreferences(true)} disabled={onboarding.saving}>
                Passer pour l'instant
              </button>
            </div>
          </>
        )}
        {currentStep === "preview" && previewStep}
        {currentStep === "unlock" && unlockStep}
        {currentStep === "complete-profile" && completeProfileStep}
        {currentStep === "cv" && cvStep}
        {currentStep === "alerts" && alertsStep}
      </section>
    </div>
  );
}
