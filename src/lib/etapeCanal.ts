// « Où veux-tu recevoir tes offres ? » : l'écran entier revient à la visite suivante, pas à chaque page.
const CLE = "jr_etape_canal";
const VISITE_MS = 4 * 60 * 60 * 1000;

export function etapeCanalVue(): boolean {
  try {
    return Date.now() - Number(localStorage.getItem(CLE) ?? 0) < VISITE_MS;
  } catch {
    // stockage indisponible : l'encadré en haut de page suffit, l'écran reviendrait à chaque page
    return true;
  }
}

export function noterEtapeCanal() {
  try {
    localStorage.setItem(CLE, String(Date.now()));
  } catch {
    // stockage indisponible
  }
}
