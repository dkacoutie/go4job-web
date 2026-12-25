// Copie d'essai sur *.pages.dev : elle montre le site avec les vraies offres,
// sans pouvoir agir. Le navigateur n'a le droit d'appeler que les lectures
// publiques ci-dessous : ni compte, ni e-mail, ni paiement, ni comptage de
// visites. Google ne l'indexe pas. Sur le vrai domaine, rien de ceci ne
// s'applique.

const PUBLIC_READS = [
  "jobradar_metiers_mots_cles",
  "jobradar_metiers_suggerer",
  "jobradar_offres_a_la_une",
  "jobradar_public_job_detail",
  "jobradar_public_job_full",
  "jobradar_public_jobs_by_location",
  "jobradar_public_jobs_by_location_count",
  "jobradar_public_jobs_count",
  "jobradar_public_jobs_preview",
  "jobradar_public_jobs_search",
  "jobradar_public_jobs_search_pays",
  "jobradar_public_observatoire",
  "jobradar_public_testimonials",
  "jobradar_public_testimonials_stats",
  "jobradar_recruteurs_verifies",
];

export function isTrialHost(hostname: string): boolean {
  return hostname === "pages.dev" || hostname.endsWith(".pages.dev");
}

export function trialHeaders(supabaseUrl: string): Record<string, string> {
  const api = supabaseUrl.trim().replace(/\/+$/, "");
  const reads = api ? PUBLIC_READS.map((name) => `${api}/rest/v1/rpc/${name}`) : [];
  return {
    "X-Robots-Tag": "noindex, nofollow",
    "Content-Security-Policy": [
      `connect-src 'self' ${reads.join(" ")}`.trim(),
      "script-src 'self' 'unsafe-inline'",
      "worker-src 'self' blob:",
      "form-action 'self'",
    ].join("; "),
  };
}
