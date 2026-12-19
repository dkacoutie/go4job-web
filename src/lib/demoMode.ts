// MODE DÉMO DES APERÇUS (outil de contrôle visuel, jamais en production).
// Actif seulement sur une adresse deploy-preview-N--… de Netlify, après ?demo=1.
// Il simule un compte connecté avec des données fictives, pour vérifier les pages
// de l'espace candidat sans créer de vrai compte. Les offres publiques sont lues
// en lecture seule; tout le reste (écritures, mesures, fonctions) est simulé.

const DEMO_FLAG = "jobradar.demo";
const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL ?? "").trim().replace(/\/$/, "");
const ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? "").trim();

function isPreviewHost() {
  return /^deploy-preview-\d+--/.test(window.location.hostname);
}

function readVariant(): string | null {
  if (!isPreviewHost()) return null;
  const params = new URLSearchParams(window.location.search);
  const asked = params.get("demo");
  if (asked === "0") {
    sessionStorage.removeItem(DEMO_FLAG);
    localStorage.removeItem("go4job.auth");
    return null;
  }
  if (asked) sessionStorage.setItem(DEMO_FLAG, asked);
  return sessionStorage.getItem(DEMO_FLAG);
}

const USER_ID = "00000000-0000-4000-8000-00000000d3e0";
const now = Date.now();
const iso = (offsetDays: number) => new Date(now + offsetDays * 86400000).toISOString();

function b64url(obj: unknown) {
  return btoa(JSON.stringify(obj)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}

const expSec = Math.floor(now / 1000) + 60 * 60 * 24 * 30;
const user = {
  id: USER_ID,
  aud: "authenticated",
  role: "authenticated",
  email: "awa.demo@example.com",
  email_confirmed_at: iso(-20),
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: { full_name: "Awa Koné" },
  created_at: iso(-20),
  updated_at: iso(-1),
};
const accessToken = `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url({
  sub: USER_ID,
  role: "authenticated",
  aud: "authenticated",
  email: user.email,
  exp: expSec,
  iat: Math.floor(now / 1000),
})}.demo`;
const session = {
  access_token: accessToken,
  token_type: "bearer",
  expires_in: 60 * 60 * 24 * 30,
  expires_at: expSec,
  refresh_token: "demo-refresh",
  user,
};

// Six vraies offres publiques (19 déc. 2026), pour remplir le fil de démo.
const DEMO_JOBS = [
{
"id": "7cc72b07-ab49-48ce-8969-c457e94516e5",
"title": "Stagiaire Assistant Commercial (H/F) — Groupe Innovation Technologique — Abidjan (Cocody)",
"company_name": null,
"location": "Abidjan",
"country": "CI",
"remote_type": null,
"contract_type": "Stage",
"job_family": null,
"apply_url": "https://projobivoire.com/",
"source_url": "https://projobivoire.com/",
"published_at": iso(-1),
"posted_at": iso(-1),
"scraped_at": iso(-1),
"created_at": iso(-1),
"updated_at": iso(-1),
"tags": [
"Commerce / Ventes"
],
"job_skills": null,
"required_skills": null,
"optional_skills": null,
"experience_years_min": null,
"experience_years_max": null,
"description": "Offre de démonstration reprise d'une annonce publique. Le texte complet est sur l'annonce d'origine.",
"description_text": "Offre de démonstration reprise d'une annonce publique. Le texte complet est sur l'annonce d'origine."
},
{
"id": "29216827-4f44-46b5-a487-06b2ca2adb0a",
"title": "Assistant(e) Vente (H/F) — Excellence Business Corporation — Abidjan (Cocody)",
"company_name": null,
"location": "Abidjan",
"country": "CI",
"remote_type": null,
"contract_type": "Stage",
"job_family": null,
"apply_url": "https://projobivoire.com/",
"source_url": "https://projobivoire.com/",
"published_at": iso(-1),
"posted_at": iso(-1),
"scraped_at": iso(-1),
"created_at": iso(-1),
"updated_at": iso(-1),
"tags": [
"Commerce / Ventes"
],
"job_skills": null,
"required_skills": null,
"optional_skills": null,
"experience_years_min": null,
"experience_years_max": null,
"description": "Offre de démonstration reprise d'une annonce publique. Le texte complet est sur l'annonce d'origine.",
"description_text": "Offre de démonstration reprise d'une annonce publique. Le texte complet est sur l'annonce d'origine."
},
{
"id": "792e0161-0393-44b9-95a9-52943707620f",
"title": "Assistant(e) de Direction (H/F) — SANIA (Groupe SIFCA) — Abidjan",
"company_name": "Groupe SIFCA",
"location": "Abidjan",
"country": "CI",
"remote_type": null,
"contract_type": "CDI,Emploi",
"job_family": null,
"apply_url": "https://projobivoire.com/",
"source_url": "https://projobivoire.com/",
"published_at": iso(-1),
"posted_at": iso(-1),
"scraped_at": iso(-1),
"created_at": iso(-1),
"updated_at": iso(-1),
"tags": [
"Assistanat / Secrétariat"
],
"job_skills": null,
"required_skills": null,
"optional_skills": null,
"experience_years_min": null,
"experience_years_max": null,
"description": "Offre de démonstration reprise d'une annonce publique. Le texte complet est sur l'annonce d'origine.",
"description_text": "Offre de démonstration reprise d'une annonce publique. Le texte complet est sur l'annonce d'origine."
},
{
"id": "06e902e2-3f75-4765-8bcf-8abc7f034fa1",
"title": "Assistant(e) de Direction (H/F) — FIDRA Côte d’Ivoire — Abidjan",
"company_name": null,
"location": "Abidjan",
"country": "CI",
"remote_type": null,
"contract_type": "CDD,Emploi",
"job_family": null,
"apply_url": "https://projobivoire.com/",
"source_url": "https://projobivoire.com/",
"published_at": iso(-1),
"posted_at": iso(-1),
"scraped_at": iso(-1),
"created_at": iso(-1),
"updated_at": iso(-1),
"tags": [
"Assistanat / Secrétariat"
],
"job_skills": null,
"required_skills": null,
"optional_skills": null,
"experience_years_min": null,
"experience_years_max": null,
"description": "Offre de démonstration reprise d'une annonce publique. Le texte complet est sur l'annonce d'origine.",
"description_text": "Offre de démonstration reprise d'une annonce publique. Le texte complet est sur l'annonce d'origine."
},
{
"id": "842dcb34-b42a-4ad5-aaa4-7f347a963d58",
"title": "Responsable Commercial (H/F) — Seen Hotel Abidjan Plateau — Abidjan (Plateau)",
"company_name": null,
"location": "Abidjan",
"country": "CI",
"remote_type": null,
"contract_type": "CDI,Emploi",
"job_family": null,
"apply_url": "https://projobivoire.com/",
"source_url": "https://projobivoire.com/",
"published_at": iso(-2),
"posted_at": iso(-2),
"scraped_at": iso(-2),
"created_at": iso(-2),
"updated_at": iso(-2),
"tags": [
"Commerce / Ventes"
],
"job_skills": null,
"required_skills": null,
"optional_skills": null,
"experience_years_min": null,
"experience_years_max": null,
"description": "Offre de démonstration reprise d'une annonce publique. Le texte complet est sur l'annonce d'origine.",
"description_text": "Offre de démonstration reprise d'une annonce publique. Le texte complet est sur l'annonce d'origine."
},
{
"id": "a2ba36fc-abe5-447c-8c1a-5ae118047d2d",
"title": "Assistant Administratif (H/F) — EticWood Africa — Agboville",
"company_name": "EticWood Africa",
"location": "Agboville",
"country": "CI",
"remote_type": null,
"contract_type": "CDD,Emploi",
"job_family": null,
"apply_url": "https://projobivoire.com/",
"source_url": "https://projobivoire.com/",
"published_at": iso(-2),
"posted_at": iso(-2),
"scraped_at": iso(-2),
"created_at": iso(-2),
"updated_at": iso(-2),
"tags": [
"Administration / Gestion / Archives"
],
"job_skills": null,
"required_skills": null,
"optional_skills": null,
"experience_years_min": null,
"experience_years_max": null,
"description": "Offre de démonstration reprise d'une annonce publique. Le texte complet est sur l'annonce d'origine.",
"description_text": "Offre de démonstration reprise d'une annonce publique. Le texte complet est sur l'annonce d'origine."
}
];

function fixtures(variant: string): Record<string, unknown[]> {
  const fresh = variant === "nouveau";
  const onboarding = fresh
    ? null
    : {
        version: 1,
        currentStep: "done",
        profile: { desiredRole: "Comptable", countryCodes: ["CI", "FR"], experienceLevel: "junior", employmentTypes: ["cdi"], completedAt: iso(-19) },
        preferences: { keywords: ["comptable", "comptabilité"], completedAt: iso(-19) },
        previewSeenAt: iso(-19),
        unlockSeenAt: iso(-19),
        completedAt: iso(-19),
      };
  return {
    profiles: [
      {
        user_id: USER_ID,
        full_name: fresh ? null : "Awa Koné",
        phone: fresh ? null : "+225 07 00 00 00 00",
        location: fresh ? null : "Abidjan",
        headline: fresh ? null : "Comptable junior, 2 ans d'expérience",
        experience_years: fresh ? null : 2,
        desired_role: fresh ? null : "Comptable",
        skills: fresh ? [] : ["Sage", "Excel", "Fiscalité"],
        cv_file_path: null,
        cv_filename: null,
        cv_updated_at: null,
        jobradar_onboarding: onboarding,
        jobradar_onboarding_completed_at: fresh ? null : iso(-19),
        created_at: iso(-20),
      },
    ],
    alerts: fresh
      ? []
      : [
          { id: "a1", user_id: USER_ID, name: "Comptable à Abidjan", keywords: ["comptable"], location: "Abidjan", countries: ["CI"], frequency: "daily", is_active: true, created_at: iso(-19), last_sent_at: iso(-1) },
          { id: "a2", user_id: USER_ID, name: "Assistant comptable en France", keywords: ["assistant comptable"], location: null, countries: ["FR"], frequency: "weekly", is_active: true, created_at: iso(-10), last_sent_at: iso(-3) },
        ],
    jobs: DEMO_JOBS,
    applications: [],
    cvs: [],
    user_notifications: [],
    jobradar_digest_runs: [],
    jobradar_digest_items: [],
    current_user_pass: [],
    billing_payments: [],
    billing_subscriptions: [],
    jobradar_ready_applications: [],
    jobradar_whatsapp_links: [],
    notification_prefs: [],
    job_feedback: [],
  };
}

// Lectures publiques, sans rien écrire ni compter : servies par la vraie base.
const PASSTHROUGH_RPC = /^(jobradar_public_|jobradar_offres_a_la_une$|jobradar_recruteurs_verifies$|jobradar_metiers_)/;
const PASSTHROUGH_TABLES = new Set(["billing_plans", "billing_settings"]);

function json(body: unknown, status = 200, extra: Record<string, string> = {}) {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Content-Range": "0-0/*", ...extra },
  });
}

function installDemoMode() {
  const variant = readVariant();
  if (!variant || !SUPABASE_URL) return false;

  const visitor = variant === "visiteur";
  try {
    if (visitor) localStorage.removeItem("go4job.auth");
    else localStorage.setItem("go4job.auth", JSON.stringify(session));
  } catch {
    // ignore
  }
  const data = fixtures(variant);
  const realFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!url.startsWith(SUPABASE_URL)) return realFetch(input, init);

    const u = new URL(url);
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const path = u.pathname;
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    const wantsObject = (headers.get("Accept") ?? "").includes("vnd.pgrst.object");

    const passthrough = () => {
      headers.set("Authorization", `Bearer ${ANON_KEY}`);
      headers.set("apikey", ANON_KEY);
      return realFetch(url, { ...init, method, headers });
    };

    if (path.startsWith("/auth/v1/user")) return visitor ? json({ message: "no session" }, 401) : json(user);
    if (path.startsWith("/auth/v1/token")) return visitor ? json({ error: "invalid_grant" }, 400) : json(session);
    if (path.startsWith("/auth/v1/logout")) {
      sessionStorage.removeItem(DEMO_FLAG);
      return new Response(null, { status: 204 });
    }
    if (path.startsWith("/auth/v1/")) return json({});
    if (path.startsWith("/functions/v1/jobradar_pour_toi")) {
      return json({ ok: true, metier_defini: !visitor, offres: DEMO_JOBS.map((j, i) => ({ id: j.id, score: 90 - i * 6 })) });
    }
    if (path.startsWith("/functions/v1/")) return json({ ok: true, demo: true });
    if (path.startsWith("/storage/v1/")) return json({ signedURL: null, Key: "demo" });

    const rpc = path.match(/^\/rest\/v1\/rpc\/([a-z0-9_]+)/);
    if (rpc) {
      if (PASSTHROUGH_RPC.test(rpc[1])) return passthrough();
      if (rpc[1] === "search_active_jobs") return json(DEMO_JOBS);
      return json(null);
    }

    const table = path.match(/^\/rest\/v1\/([a-z0-9_]+)/)?.[1];
    if (table) {
      if (method === "GET" && PASSTHROUGH_TABLES.has(table)) return passthrough();
      if (method === "HEAD") {
        const n = (data[table] ?? []).length;
        return new Response(null, { status: 200, headers: { "Content-Range": `0-${Math.max(n - 1, 0)}/${n}` } });
      }
      if (method !== "GET") {
        let body: unknown = [];
        try {
          body = init?.body ? JSON.parse(String(init.body)) : [];
        } catch {
          body = [];
        }
        const rows = Array.isArray(body) ? body : [{ ...(data[table]?.[0] as object), ...(body as object) }];
        return json(wantsObject ? rows[0] ?? {} : rows, method === "POST" ? 201 : 200);
      }
      const rows = data[table] ?? [];
      if (wantsObject) {
        return rows.length ? json(rows[0]) : json({ code: "PGRST116", message: "0 rows" }, 406);
      }
      return json(rows, 200, { "Content-Range": `0-${Math.max(rows.length - 1, 0)}/${rows.length}` });
    }

    return json(null);
  };
  return true;
}

// Installé au chargement du module, avant la création du client Supabase.
installDemoMode();
