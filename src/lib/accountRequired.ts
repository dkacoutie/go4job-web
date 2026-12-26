// Sites d'offres qui ne laissent postuler qu'avec un compte chez eux.
// On le dit avant le clic : un candidat qui tombe sur « Se connecter pour
// postuler » croit que le lien est cassé (26/12/2026).
// N'ajouter un site qu'après avoir ouvert une de ses annonces sans être connecté.

export type AccountRequired = {
  /** Nom du site, tel qu'on l'affiche. */
  source: string;
  label: string;
  hint: string;
};

const SITES: Array<{ host: string; source: string; avec: string }> = [
  // « Se connecter pour postuler », vérifié le 26/12/2026.
  { host: "agenceemploijeunes.ci", source: "Agence Emploi Jeunes", avec: "avec ton e-mail ou ton numéro" },
  // « Apply now » ouvre l'inscription, vérifié le 26/12/2026.
  { host: "himalayas.app", source: "Himalayas", avec: "avec ton e-mail ou Google" },
];

export function getAccountRequired(applyUrl: string | null | undefined): AccountRequired | null {
  if (!applyUrl) return null;
  let host = "";
  try {
    host = new URL(applyUrl).hostname.toLowerCase();
  } catch {
    return null;
  }
  const site = SITES.find((s) => host === s.host || host.endsWith(`.${s.host}`));
  if (!site) return null;
  return {
    source: site.source,
    label: `Postuler sur ${site.source}`,
    hint: `Pour postuler, il faut un compte gratuit sur ${site.source}. Crée-le ${site.avec}, puis reviens ici pour rouvrir l'offre.`,
  };
}
