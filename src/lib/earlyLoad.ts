// Vitesse (19/12/2026) : sur un telephone avec une connexion lente, chaque
// aller-retour vers le serveur coute 0,3 a 0,5 s. Sans ce fichier, le site
// attendait d'avoir demarre React (et, pour un compte connecte, d'avoir verifie
// le compte, le pass et le profil) avant de demander le code de la page, puis
// attendait ce code avant de demander les offres. Ici, des le demarrage, on
// demande en meme temps le code de la page ouverte et, pour les pages
// publiques, ses premieres offres. La page reprend ensuite ces reponses.
import {
  prefetchPublicJobFull,
  prefetchPublicJobsInCountry,
  PUBLIC_JOBS_PAGE_SIZE,
  PUBLIC_SEARCH_MAX_PAGE,
} from "./publicJobsPreview";
import { findCountry, getSavedCountry } from "./publicCountries";

const CITY_SLUGS = new Set([
  "cote-divoire",
  "abidjan",
  "bouake",
  "yamoussoukro",
  "france",
  "paris",
  "lyon",
  "toulouse",
  "nantes",
  "lille",
  "bordeaux",
  "marseille",
]);

function hasStoredSession(): boolean {
  try {
    return Boolean(localStorage.getItem("go4job.auth"));
  } catch {
    return false;
  }
}

function clampPage(raw: string | null): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(Math.floor(n), PUBLIC_SEARCH_MAX_PAGE);
}

function ignore(p: Promise<unknown>) {
  p.catch(() => undefined);
}

export function startEarlyLoad(): void {
  try {
    const path = window.location.pathname.replace(/\/+$/, "") || "/";
    const loggedIn = hasStoredSession();

    if (path === "/") {
      ignore(loggedIn ? import("../HomePage") : import("../LandingPage"));
      return;
    }

    if (path === "/offres") {
      ignore(import("../PublicOffersPreviewPage"));
      const params = new URLSearchParams(window.location.search);
      const q = (params.get("q") ?? "").trim();
      const country = findCountry(params.get("pays")) ?? getSavedCountry();
      prefetchPublicJobsInCountry(q, clampPage(params.get("page")), country, PUBLIC_JOBS_PAGE_SIZE);
      return;
    }

    const offre = path.match(/^\/offres\/([^/]+)$/);
    if (offre) {
      if (CITY_SLUGS.has(offre[1])) {
        ignore(import("../PublicLocationPage"));
        return;
      }
      ignore(import("../PublicJobDetailPage"));
      // Un compte connecte voit une autre version de la fiche : rien a precharger.
      if (!loggedIn) prefetchPublicJobFull(decodeURIComponent(offre[1]));
      return;
    }

    const pages: Record<string, () => Promise<unknown>> = {
      "/auth": () => import("../AuthPage"),
      "/pass": () => import("../PassPage"),
      "/recruteurs": () => import("../RecruiterSpacePage"),
      "/jobradar/feed": () => import("../JobRadarFeedPage"),
      "/jobradar/alerts": () => import("../AlertsPage"),
      "/alerts": () => import("../AlertsPage"),
      "/jobradar/digests": () => import("../JobRadarDigestsPage"),
      "/jobradar/onboarding": () => import("../JobRadarOnboardingPage"),
      "/profile": () => import("../ProfilePage"),
      "/me/cv": () => import("../MyCvPage"),
      "/applications": () => import("../ApplicationsPage"),
      "/jobradar/applications": () => import("../ApplicationsPage"),
    };
    const load = pages[path];
    if (load) ignore(load());
  } catch {
    // Le prechargement n'est qu'un gain de temps : la page se charge normalement sans lui.
  }
}
