export type JobRadarAdvisorTone = "neutral" | "focus" | "success";

export type JobRadarAdvisorCopy = {
  eyebrow?: string;
  title: string;
  description?: string;
  ctaLabel?: string;
  tone?: JobRadarAdvisorTone;
};

type JobRadarAdvisorPreset =
  | { key: "onboarding-preferences" }
  | { key: "onboarding-preview"; mode: "match" | "nearby"; hasCv: boolean }
  | { key: "cv"; status: "empty" | "ready_to_analyze" | "analyzed" }
  | { key: "alerts"; mode: "onboarding" | "default" | "checkout" }
  | { key: "feed"; mode: "needs_cv" | "needs_alerts" | "needs_profile" };

const DEFAULT_EYEBROW = "Ama";

export function getJobRadarAdvisorCopy(preset: JobRadarAdvisorPreset): JobRadarAdvisorCopy {
  switch (preset.key) {
    case "onboarding-preferences":
      return {
        eyebrow: DEFAULT_EYEBROW,
        title: "Bon début, je vois ce que tu cherches.",
        description: "J'ai préparé ta recherche avec tes réponses. Regarde si elle te va, et change ce que tu veux.",
        ctaLabel: "Voir mes offres",
        tone: "focus",
      };

    case "onboarding-preview":
      if (preset.mode === "match") {
        return {
          eyebrow: DEFAULT_EYEBROW,
          title: "Ces offres ressemblent à ce que tu cherches.",
          description: "Continue, et je t'envoie les nouvelles par e-mail.",
          ctaLabel: "Voir toutes les offres",
          tone: "success",
        };
      }

      return {
        eyebrow: DEFAULT_EYEBROW,
        title: "Ces offres se rapprochent de ce que tu cherches.",
        description: preset.hasCv
          ? "Change deux ou trois mots de ta recherche, et j'en trouve de plus proches."
          : "Ajoute ton CV, et j'en trouve de plus proches.",
        ctaLabel: preset.hasCv ? "Changer ma recherche" : "Ajouter mon CV",
        tone: "focus",
      };

    case "cv":
      if (preset.status === "analyzed") {
        return {
          eyebrow: DEFAULT_EYEBROW,
          title: "Ton CV est prêt. Il reste ton alerte.",
          description: "Active-la, et tes offres arrivent chaque matin par e-mail.",
          ctaLabel: "Recevoir mes offres",
          tone: "success",
        };
      }

      if (preset.status === "ready_to_analyze") {
        return {
          eyebrow: DEFAULT_EYEBROW,
          title: "Ton CV est bien reçu.",
          description: "Je peux le lire maintenant, pour mieux choisir tes offres.",
          ctaLabel: "Lire mon CV",
          tone: "focus",
        };
      }

      return {
        eyebrow: DEFAULT_EYEBROW,
        title: "Ajoute ton CV une fois, il sert partout.",
        description: "Je m'en sers pour choisir tes offres et préparer tes candidatures.",
        ctaLabel: "Ajouter mon CV",
        tone: "focus",
      };

    case "alerts":
      if (preset.mode === "checkout") {
        return {
          eyebrow: DEFAULT_EYEBROW,
        title: "Tes alertes sont prêtes.",
          description: "Active-les, et tes offres arrivent chaque matin. C'est gratuit.",
          ctaLabel: "Recevoir mes offres",
          tone: "neutral",
        };
      }

      if (preset.mode === "onboarding") {
        return {
          eyebrow: DEFAULT_EYEBROW,
        title: "Active tes alertes, je cherche pour toi.",
        description: "Les nouvelles offres t'arrivent chaque matin par e-mail.",
          ctaLabel: "Voir mes alertes prêtes",
          tone: "focus",
        };
      }

      return {
        eyebrow: DEFAULT_EYEBROW,
        title: "Je cherche déjà pour toi.",
        description: "Plus ton alerte est précise, plus les offres te ressemblent.",
        ctaLabel: "Créer une alerte",
        tone: "neutral",
      };

    case "feed":
      if (preset.mode === "needs_cv") {
        return {
          eyebrow: DEFAULT_EYEBROW,
          title: "Il me manque ton CV.",
          description: "Avec lui, je choisis mieux tes offres.",
          ctaLabel: "Ajouter mon CV",
          tone: "focus",
        };
      }

      if (preset.mode === "needs_alerts") {
        return {
          eyebrow: DEFAULT_EYEBROW,
          title: "Ces offres sont proches de ta recherche.",
          description: "Précise ton alerte, et j'en trouve de plus proches.",
          ctaLabel: "Changer mes alertes",
          tone: "neutral",
        };
      }

      return {
        eyebrow: DEFAULT_EYEBROW,
        title: "Tes offres se rapprochent. On peut faire mieux.",
        description: "Complète ton profil, et je trie mieux.",
        ctaLabel: "Compléter mon profil",
        tone: "neutral",
      };
  }
}
