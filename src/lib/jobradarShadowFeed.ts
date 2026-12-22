export type JobRadarShadowProfileMode = "rich" | "alerts_only" | "cv_only" | "cold_start";
export type JobRadarShadowPrimarySurfaceStrategy =
  | "ranking_primary"
  | "alerts_guided_discovery"
  | "skills_family_guided_matching"
  | "recent_quality_discovery";

export type JobRadarShadowMeta = {
  profile_mode: JobRadarShadowProfileMode;
  primary_surface_strategy: JobRadarShadowPrimarySurfaceStrategy;
  fallback_reason: string | null;
};

export type JobRadarShadowBucketName = "top_match" | "for_you" | "explore";

export type JobRadarShadowRoleRelation = "match" | "adjacent" | "mismatch" | "unknown";

export type JobRadarShadowJob = {
  id: string;
  title?: string | null;
  company_name?: string | null;
  location?: string | null;
  country?: string | null;
  remote_type?: string | null;
  contract_type?: string | null;
  seniority?: string | null;
  published_at?: string | null;
  posted_at?: string | null;
  scraped_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  description_text?: string | null;
  official_desc?: string | null;
  tags?: string[] | string | null;
  job_skills?: string[] | null;
  required_skills?: string[] | null;
  optional_skills?: string[] | null;
  job_family?: string | null;
  experience_years_min?: number | null;
  experience_years_max?: number | null;
  quality_status?: string | null;
};

export type JobRadarShadowBreakdown = {
  total?: number;
  title_role?: number;
  title_fallback?: number;
  meta?: number;
  alert?: number;
  skills?: number;
  geo?: number;
  experience?: number;
  role_family?: number;
  seniority_balance?: number;
  quality?: number;
  freshness?: number;
  evidence_count?: number;
  data_quality?: number;
  matched_role_terms?: string[];
  matched_alert_keywords?: string[];
  matched_required_skills?: string[];
  matched_optional_skills?: string[];
  candidate_paths?: string[];
  profile_family?: string | null;
  job_family_detected?: string | null;
  role_relation?: JobRadarShadowRoleRelation;
  penalties?: string[];
  caps?: string[];
  flags?: {
    job_non_enriched?: boolean;
    strong_underqualified?: boolean;
    overqualified_operational?: boolean;
    role_family_mismatch?: boolean;
    explicit_geo_mismatch?: boolean;
  };
};

export type JobRadarShadowExplanation = {
  summary?: string;
  reasons?: string[];
  warnings?: string[];
  breakdown?: JobRadarShadowBreakdown;
};

export type JobRadarShadowScoredCandidate = {
  job: JobRadarShadowJob;
  score: number;
  candidate_paths?: string[];
  explanation?: JobRadarShadowExplanation;
  breakdown?: JobRadarShadowBreakdown;
};

export type JobRadarShadowInvokeResponse = {
  ok?: boolean;
  profile_mode?: JobRadarShadowProfileMode;
  primary_surface_strategy?: JobRadarShadowPrimarySurfaceStrategy;
  fallback_reason?: string | null;
  top_match?: JobRadarShadowScoredCandidate[];
  for_you?: JobRadarShadowScoredCandidate[];
  explore?: JobRadarShadowScoredCandidate[];
  debug?: {
    profile_mode?: JobRadarShadowProfileMode;
    primary_surface_strategy?: JobRadarShadowPrimarySurfaceStrategy;
    candidate_pool_count?: number;
    candidate_path_counts?: Record<string, number>;
    candidate_budgets?: Record<string, number>;
    fallback_applied?: boolean;
    scored_count?: number;
    applied_excluded_count?: number;
    dismissed_excluded_count?: number;
    top_match_count?: number;
    for_you_count?: number;
    explore_count?: number;
  };
};

export type JobRadarShadowUiConfig = {
  profileMode: JobRadarShadowProfileMode | null;
  heroTitle: string;
  heroDescription: string;
  showStrictTab: boolean;
  showOnlyVeryRelevantToggle: boolean;
  largeTabLabel: string;
  preferredMode: "strict" | "large";
  suppressNoAlertsEmptyState: boolean;
  guidanceCard: {
    title: string;
    message: string;
    primaryActionLabel: string;
    primaryActionTo: string;
  } | null;
};

function humanizeFallbackReason(reason: string | null | undefined): string {
  switch (reason) {
    case "alert_signals_are_directional_but_not_strong_enough_for_high_confidence_top_match":
      return "Tes alertes donnent déjà une bonne direction. Indique aussi le poste que tu cherches pour des offres encore plus justes.";
    case "cv_skills_help_detect_domain_fit_but_role_intent_is_still_implicit":
      return "Tes compétences permettent déjà de repérer un domaine pertinent. Indique le poste recherché pour préciser la sélection.";
    case "not_enough_personalization_signals_yet_for_strong_ranking":
      return "Il n’y a pas encore assez d’indices pour te proposer des recommandations très personnalisées.";
    default:
      return "";
  }
}

export function buildJobRadarShadowUi(meta: JobRadarShadowMeta | null, topCount: number): JobRadarShadowUiConfig {
  if (!meta) {
    return {
      profileMode: null,
      heroTitle: "Tes offres du jour",
      heroDescription: "Les offres récentes, triées selon ton métier et tes alertes. Plus ton profil est précis, plus le tri est juste.",
      showStrictTab: false,
      showOnlyVeryRelevantToggle: false,
      largeTabLabel: "Explorer",
      preferredMode: "large",
      suppressNoAlertsEmptyState: false,
      guidanceCard: null,
    };
  }

  const preferredMode =
    meta.primary_surface_strategy === "alerts_guided_discovery" ||
      meta.primary_surface_strategy === "recent_quality_discovery"
      ? "large"
      : "strict";

  if (meta.profile_mode === "alerts_only") {
    return {
      profileMode: meta.profile_mode,
      heroTitle: "Tes offres, d'après tes alertes",
      heroDescription:
        humanizeFallbackReason(meta.fallback_reason) ||
        "JobRadar met en avant les offres qui répondent à tes alertes.",
      showStrictTab: false,
      showOnlyVeryRelevantToggle: false,
      largeTabLabel: "Basé sur tes alertes",
      preferredMode,
      suppressNoAlertsEmptyState: true,
      guidanceCard: {
        title: "Basé sur tes alertes",
        message:
          humanizeFallbackReason(meta.fallback_reason) ||
          "Indique le poste que tu cherches : les offres proposées seront plus justes.",
        primaryActionLabel: "Indiquer le poste que je cherche",
        primaryActionTo: "/jobradar/profile",
      },
    };
  }

  if (meta.profile_mode === "cv_only") {
    return {
      profileMode: meta.profile_mode,
      heroTitle: "Des offres qui collent à ton CV",
      heroDescription:
        humanizeFallbackReason(meta.fallback_reason) ||
        "JobRadar montre d'abord les offres proches de ton CV, puis élargit pour que tu ne rates rien.",
      showStrictTab: true,
      showOnlyVeryRelevantToggle: topCount > 0,
      largeTabLabel: "Explorer",
      preferredMode,
      suppressNoAlertsEmptyState: true,
      guidanceCard: {
        title: "Préciser le poste recherché",
        message:
          humanizeFallbackReason(meta.fallback_reason) ||
          "Indique le poste que tu cherches pour des offres encore plus justes.",
        primaryActionLabel: "Indiquer le poste recherché",
        primaryActionTo: "/jobradar/profile",
      },
    };
  }

  if (meta.profile_mode === "cold_start") {
    return {
      profileMode: meta.profile_mode,
      heroTitle: "Les offres récentes pour démarrer",
      heroDescription:
        humanizeFallbackReason(meta.fallback_reason) ||
        "Complète ton profil : les offres proposées seront plus proches de ce que tu cherches.",
      showStrictTab: false,
      showOnlyVeryRelevantToggle: false,
      largeTabLabel: "Opportunités récentes",
      preferredMode,
      suppressNoAlertsEmptyState: true,
      guidanceCard: {
        title: "Complète ton profil",
        message:
          humanizeFallbackReason(meta.fallback_reason) ||
          "Ton métier, ta ville et ton CV suffisent pour mieux trier les offres.",
        primaryActionLabel: "Compléter mon profil",
        primaryActionTo: "/jobradar/profile",
      },
    };
  }

  return {
    profileMode: meta.profile_mode,
    heroTitle: "Tes meilleures offres du moment",
    heroDescription: "Les offres qui correspondent le mieux à ton profil passent en premier.",
    showStrictTab: true,
    showOnlyVeryRelevantToggle: true,
    largeTabLabel: "Explorer",
    preferredMode,
    suppressNoAlertsEmptyState: true,
    guidanceCard: null,
  };
}

export function getJobRadarShadowPillLabel(meta: JobRadarShadowMeta | null, forYouCount: number): string {
  if (!meta) {
    return "Tri en cours";
  }
  if (meta.profile_mode === "rich") {
    return `${forYouCount} offre${forYouCount > 1 ? "s" : ""} pour toi`;
  }
  if (meta.profile_mode === "alerts_only") return "Basé sur tes alertes";
  if (meta.profile_mode === "cv_only") return "Compétences détectées";
  return "Profil à compléter";
}

export function getJobRadarShadowSubline(
  meta: JobRadarShadowMeta | null,
  matchMode: "strict" | "large"
): string {
  if (!meta) {
    return "Les offres du moment, pendant que JobRadar apprend ce que tu cherches.";
  }
  if (meta.profile_mode === "rich") {
    return matchMode === "strict"
      ? "Pour toi : offres triées par pertinence."
      : "Vue large : plus d’offres, un peu moins proches de ton profil.";
  }
  if (meta.profile_mode === "alerts_only") {
    return matchMode === "large"
      ? "D’après tes alertes : les offres qui y répondent, puis d’autres proches."
      : "Pour toi : disponible quand ton profil devient plus précis.";
  }
  if (meta.profile_mode === "cv_only") {
    return matchMode === "strict"
      ? "Pour toi : offres triées d’après tes compétences et ton domaine probable."
      : "Vue large : d’autres offres proches de ta recherche.";
  }
  return matchMode === "large"
    ? "Opportunités récentes : une sélection de départ en attendant un profil plus complet."
    : "Pour toi : disponible quand ton profil est plus complet.";
}
