// Visiteur venu du bouton « Commencer gratuitement » de la page du Pass : il veut
// qu'Ama écrive sa candidature. On le lui rappelle sur la liste puis sur l'offre.
const KEY = "jr_veut_candidature";

export function markWantsApplication() {
  try {
    sessionStorage.setItem(KEY, "1");
  } catch {
    // stockage indisponible : le bouton reste plus bas sur l'offre
  }
}

export function wantsApplication(): boolean {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
